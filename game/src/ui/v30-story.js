/**
 * 烬誓之旅 · v3.0 剧情引擎与支线/结局档案（UMD，无构建 / 无外链）
 * - 独立存储 cb.story.act3.v1：幕间、登陆、钟楼、篝火、四条支线选择、四个结局与隐藏结局标记。
 * - 不改 cb.story.v1 序章记录；仅读取 prologue.done / choices 用于角色解锁与隐藏结局条件。
 * - 浏览器挂 window.V30Story；Node 可 require 用于白盒测试（无 DOM 时只导出纯函数）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.V30Story = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var KEY = 'cb.story.act3.v1';
  var VERSION = 1;
  var PROLOGUE_KEY = 'cb.story.v1';
  var SIDE_IDS = ['vera', 'knight', 'morn', 'wanderer'];
  var ENDING_IDS = ['ending_rekindle', 'ending_break', 'ending_crown', 'ending_shore'];
  var CHOICE_TO_ENDING = { rekindle: 'ending_rekindle', break: 'ending_break', crown: 'ending_crown', shore: 'ending_shore' };
  var ENDING_TO_CHOICE = { ending_rekindle: 'rekindle', ending_break: 'break', ending_crown: 'crown', ending_shore: 'shore' };

  function emptyArchive() {
    return {
      version: VERSION,
      seen: { interlude: false, landing: false, belltower: false, campfire: false },
      side: { vera: null, knight: null, morn: null, wanderer: null },
      endings: { seen: {}, last: '', trueUnlocked: false }
    };
  }
  function normalizeArchive(raw) {
    var cur = emptyArchive();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return cur;
    var s = (raw.seen && typeof raw.seen === 'object' && !Array.isArray(raw.seen)) ? raw.seen : {};
    Object.keys(cur.seen).forEach(function (k) { cur.seen[k] = s[k] === true; });
    var side = (raw.side && typeof raw.side === 'object' && !Array.isArray(raw.side)) ? raw.side : {};
    var valid = { vera: ['remember', 'release'], knight: ['reforge', 'bury'], morn: ['name', 'blank'], wanderer: ['accept', 'refuse'] };
    SIDE_IDS.forEach(function (k) { cur.side[k] = valid[k].indexOf(side[k]) >= 0 ? side[k] : null; });
    var ed = (raw.endings && typeof raw.endings === 'object' && !Array.isArray(raw.endings)) ? raw.endings : {};
    var es = (ed.seen && typeof ed.seen === 'object' && !Array.isArray(ed.seen)) ? ed.seen : {};
    ENDING_IDS.forEach(function (id) {
      if (es[id]) cur.endings.seen[id] = (typeof es[id] === 'number' && es[id] > 0) ? Math.floor(es[id]) : true;
    });
    cur.endings.last = ENDING_IDS.indexOf(ed.last) >= 0 ? ed.last : '';
    cur.endings.trueUnlocked = ed.trueUnlocked === true || !!cur.endings.seen.ending_shore;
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
    if (!Object.prototype.hasOwnProperty.call(emptyArchive().seen, name)) return loadArchive();
    var cur = loadArchive();
    if (!cur.seen[name]) { cur.seen[name] = true; saveArchive(cur); }
    return cur;
  }
  function recordSide(sideId, choiceId) {
    if (SIDE_IDS.indexOf(sideId) < 0) return loadArchive();
    var cur = loadArchive();
    cur.side[sideId] = choiceId;
    return saveArchive(cur);
  }
  function recordEnding(endingId) {
    if (ENDING_IDS.indexOf(endingId) < 0) return loadArchive();
    var cur = loadArchive();
    if (!cur.endings.seen[endingId]) cur.endings.seen[endingId] = Date.now();
    cur.endings.last = endingId;
    if (endingId === 'ending_shore') cur.endings.trueUnlocked = true;
    return saveArchive(cur);
  }
  function endingCount(arch) {
    var a = normalizeArchive(arch == null ? loadArchive() : arch);
    return ENDING_IDS.filter(function (id) { return !!a.endings.seen[id]; }).length;
  }
  function isSeen(name, arch) {
    var a = normalizeArchive(arch == null ? loadArchive() : arch);
    return a.seen[name] === true;
  }
  function isTrueUnlocked(arch) { return normalizeArchive(arch == null ? loadArchive() : arch).endings.trueUnlocked === true; }
  function readPrologue() {
    var st = storage();
    if (!st) return { done: false, choices: [] };
    try { var s = JSON.parse(st.getItem(PROLOGUE_KEY) || 'null'); var p = s && s.prologue ? s.prologue : null; return { done: !!(p && p.done), choices: (p && Array.isArray(p.choices)) ? p.choices : [] }; } catch (e) { return { done: false, choices: [] }; }
  }
  function prologueRemember() {
    var p = readPrologue();
    if (p.choices.indexOf('remember') >= 0 || !!(p && p.ending === 'remember')) return true;
    // v3.1：第一幕引子的「记住这份约定」与幕间共用同一标记
    try { return !!(root.V31Story && root.V31Story.hasRemember && root.V31Story.hasRemember()); } catch (e) { return false; }
  }
  /** v3.1 重排：ST-03 提前到第 4 层入口（row 3），ST-04 仍在第 6 层入口（row 5） */
  function sideAtRow(row) { return ({ 1: 'vera', 2: 'knight', 3: 'morn', 5: 'wanderer' })[row | 0] || null; }

  /* =========================================================
     剧情文本（中文为主，英文用于 lang-en）
     ========================================================= */
  var NARRATION = {
    interlude: {
      key: 'interlude', title: '幕间 · 归潮', titleEn: 'Interlude · The Returning Tide', art: 'assets/story/act3_interlude.webp',
      lines: [
        { zh: '永夜王庭的冠冕落地时，没有碎裂声，只有潮声从王座下涌上来。', en: 'When the crown fell in the Evernight Court, it made no sound — only the tide rose beneath the throne.' },
        { zh: '阿撒兹的灰烬被潮水一寸寸带走，露出阶梯尽头一道向下的门。', en: 'The tide carried Azaz\'s ashes away inch by inch, revealing a stairway descending past the throne.' },
        { zh: '薇拉俯身触碰门上的水痕，指尖立刻结出黑色的盐霜。', en: 'Vera touched the waterline on the gate; black salt frost bloomed on her fingertips.' },
        { zh: '「这不是王庭的地窖。这是烬海——所有被烧掉的名字，都沉在下面。」', en: '"This is no cellar. This is the Ember Sea — every burned name sinks below."' },
        { zh: '伊瑟兰握紧断剑。莫恩把白骨手指插进台阶缝里，像是在数还有多少人没被记住。', en: 'Iseran gripped her broken blade. Morn dug bone fingers into the stair seams, counting the names not yet remembered.' },
        { zh: '一个披着余烬斗篷的人站在潮线中央，胸口的火不是红色，而是被水浸过的青蓝。', en: 'A figure in an ember cloak stood where the tide met the stair, a blue-green fire burning where a heart should be.',
          pov: { ash_wanderer: { zh: '你站在潮线中央，胸口的火不是红色，而是被水浸过的青蓝。', en: 'You stood where the tide met the stair, a blue-green fire burning where a heart should be.' } } },
        { zh: '「你们终于来了。」灰烬行者说，「潮下有一位王，他烧掉了自己的名字，只为让黑夜永远不亮。」', en: '"You came at last," said the Ash Wanderer. "Below sleeps a king who burned his own name so night would never end."',
          pov: { ash_wanderer: { zh: '「你们终于来了。」你说，「潮下有一位王，他烧掉了自己的名字，只为让黑夜永远不亮。」', en: '"You came at last," you said. "Below sleeps a king who burned his own name so night would never end."' } } },
        { zh: '潮水漫过台阶。第三幕·烬海彼岸，自此开始。', en: 'The tide climbed the stairs. Act III · The Ember Shore begins.' }
      ]
    },
    landing: {
      key: 'landing', title: '第三幕 · 登陆烬滩', titleEn: 'Act III · Landing on the Ash Shore', art: 'assets/story/act3_landing.webp',
      lines: [
        { zh: '退潮后的烬滩一望无际，沙粒全是烧尽又浸湿的纸灰。', en: 'The ebb left an endless shore of paper ash, burned and soaked by turns.' },
        { zh: '每走一步，脚下都会浮起半个字，又立刻被潮水舔去。', en: 'Each step raised half a character from the sand, licked away at once by the tide.' },
        { zh: '灰潮溺者从浅水里站起，它们不是活人，而是沉名凝结的空壳。', en: 'Tide Husks rose from the shallows — not living men, but hollow shells of sunken names.' },
        { zh: '你必须在潮水再次涨起前穿过七层海岸，抵达无昼之王的王座。', en: 'Before the tide returns, cross seven layers of shore to the Sunless King\'s throne.' }
      ]
    },
    belltower: {
      key: 'belltower', title: '钟楼崩解 · 无昼之名', titleEn: 'The Belltower Falls · The Sunless Name', art: 'assets/story/act3_belltower.webp',
      lines: [
        { zh: '第 4 层尽头的钟楼轰然倾斜，钟舌上刻满了被涂改的王名。', en: 'The belltower at the end of the fourth layer tilted and fell; its clapper was carved with erased royal names.' },
        { zh: '薇拉在最高一层钟壁里认出最后一行小字：奥瑞克——无昼之王曾经的名字。', en: 'High on the bell wall Vera found the last small line: Aureck — the Sunless King\'s name when he was still a man.' },
        { zh: '「他不是生来就恨光。」薇拉低声说，「是他亲手把自己的名字烧给了潮。」', en: '"He was not born hating the light," Vera whispered. "He fed his own name to the tide."',
          pov: { pyromancer: { zh: '「他不是生来就恨光。」你低声说，「是他亲手把自己的名字烧给了潮。」', en: '"He was not born hating the light," you whispered. "He fed his own name to the tide."' } } },
        { zh: '钟声没有响。只有更深的潮声从地底回应，像有什么东西翻了个身。', en: 'The bell did not ring. Only deeper tide answered from below, as if something had turned in its sleep.' }
      ]
    },
    campfire: {
      key: 'campfire', title: '篝火余谈 · 最后的岸', titleEn: 'By the Last Fire · The Final Shore', art: 'assets/story/act3_campfire.webp',
      lines: [
        { zh: '第 5 层的背风处燃着一堆青色的火，四条支线留下的选择在火里一一显影。', en: 'In the lee of the fifth layer burned a pale blue fire; every choice you made along the four side paths surfaced in it.' },
        { zh: '伊瑟兰把断剑横在膝上：「明天之后，无论谁坐上那张椅子，我都不会再向它下跪。」', en: 'Iseran laid her broken sword across her knees: "After tomorrow, whoever takes that seat, I will kneel to it no more."' },
        { zh: '莫恩把刻好的名字一块块摆好，最后空出四个位置——那是留给还活着的人。', en: 'Morn set out the carved name-tablets, leaving four places empty — for those still alive.' },
        { zh: '薇拉问你：「如果王座只能用名字才能封住，你愿意留下谁的名字？」', en: 'Vera asked you: "If the throne can only be sealed with a name, whose name will you leave behind?"',
          pov: { pyromancer: { zh: '你问同伴：「如果王座只能用名字才能封住，你们愿意留下谁的名字？」', en: 'You asked your companions: "If the throne can only be sealed with a name, whose name will you leave behind?"' } } },
        { zh: '灰烬行者没有回答。他望向潮线尽头，那里已经能看见王座的黑影。', en: 'The Ash Wanderer did not answer. He looked to the far tide-line, where the black shape of the throne was already visible.',
          pov: { ash_wanderer: { zh: '你没有回答。你望向潮线尽头，那里已经能看见王座的黑影。', en: 'You did not answer. You looked to the far tide-line, where the black shape of the throne was already visible.' } } }
      ]
    }
  };

  var SIDE_DEFS = {
    vera: {
      id: 'vera', title: '支线 ST-01 · 焚名书库', titleEn: 'Side Story ST-01 · The Nameburn Library', art: 'assets/story/side_vera.webp', char: '薇拉',
      intro: [
        { zh: '第 2 层入口，一座被潮水半淹的书库立在礁石后。书架上没有书，只有被焚去一半的姓名册。', en: 'At the entrance to the second layer, a half-drowned library leaned behind the reef. No books — only registers of names burned halfway through.' },
        { zh: '薇拉从灰水里抽出一册残卷，指尖停在最后一次「焚名」的落款上：抄名官薇拉。', en: 'Vera drew a broken volume from the grey water; her finger stopped at the last Nameburn signature: Scribe Vera.',
          pov: { pyromancer: { zh: '你从灰水里抽出一册残卷，指尖停在最后一次「焚名」的落款上——那是你自己的签名。', en: 'You drew a broken volume from the grey water; your finger stopped at the last Nameburn signature — your own.' } } },
        { zh: '「我曾替无昼之王烧掉所有不肯屈服的名字，包括我自己的。」她说，「现在，我可以把你的名字从这本册子里抹去——或者，记住它。」', en: '"I burned every name that would not kneel for the Sunless King — my own included," she said. "Now I can blot out the names here — or remember them."',
          pov: { pyromancer: { zh: '「我曾替无昼之王烧掉所有不肯屈服的名字，包括我自己的。」你说，「现在，我可以把同伴的名字从这本册子里抹去——或者，记住它。」', en: '"I burned every name that would not kneel for the Sunless King — my own included," you said. "Now I can blot out my companions\' names here — or remember them."' } } }
      ],
      choice: {
        prompt: '薇拉的残卷只剩一页空白。你决定——', promptEn: 'Vera\'s broken register has one blank page left. You decide —', promptPov: { pyromancer: { zh: '你的残卷只剩一页空白。你决定——', en: 'Your register has one blank page left. You decide —' } },
        options: [
          { id: 'remember', zh: '记住他们：收下半页誓约', en: 'Remember them: keep the half-oath', desc: '获得卡牌「誓约回响」', descEn: 'Gain card Echo of Oaths' },
          { id: 'release', zh: '放过她：把残名投入余火', en: 'Release her: give the names to the embers', desc: '回复 15% 最大生命', descEn: 'Heal 15% of Max HP' }
        ]
      },
      resultEn: { remember: 'Vera hands you half a burned register: gain "Echo of Oaths".', release: 'Vera feeds the remnants to the embers: restores 15% of Max HP.' },
      povResult: {
        pyromancer: {
          remember: { zh: '你把半页焚名册递给同伴：获得卡牌「誓约回响」。', en: 'You hand half a burned register to your companions: gain "Echo of Oaths".' },
          release: { zh: '你把残名投入余火：回复 {hp} 点生命。', en: 'You feed the remnants to the embers: restore {hp} HP.' }
        }
      }
    },
    knight: {
      id: 'knight', title: '支线 ST-02 · 断剑之约', titleEn: 'Side Story ST-02 · The Broken Sword Oath', art: 'assets/story/side_knight.webp', char: '伊瑟兰',
      intro: [
        { zh: '第 3 层入口的石阶上插着一柄断剑，剑柄缠着永夜王庭近卫的灰缎。', en: 'A broken sword stood in the stone at the entrance to the third layer, its hilt bound in the grey silk of the Evernight Guard.' },
        { zh: '伊瑟兰单膝跪下。她曾向旧王立誓守护王座，哪怕旧王早已骸骨无存。', en: 'Iseran knelt on one knee. She had sworn to guard the throne for the old king, long after only bones remained.',
          pov: { knight: { zh: '你单膝跪下。你曾向旧王立誓守护王座，哪怕旧王早已骸骨无存。', en: 'You knelt on one knee. You had sworn to guard the throne for the old king, long after only bones remained.' } } },
        { zh: '「剑断了，誓还在。」她抬头看你，「你说，我是把它重新铸成一把向前的刃，还是把它埋在这里，让旧约入土？」', en: '"The sword broke. The oath did not," she looked up. "Should I reforge it into a blade that faces forward — or bury it here with the old oath?"',
          pov: { knight: { zh: '「剑断了，誓还在。」你抬起头，「你们说，我是把它重新铸成一把向前的刃，还是把它埋在这里，让旧约入土？」', en: '"The sword broke. The oath did not," you looked up. "Should I reforge it into a blade that faces forward — or bury it here with the old oath?"' } } }
      ],
      choice: {
        prompt: '伊瑟兰握住断剑。你决定——', promptEn: 'Iseran takes hold of the broken blade. You decide —', promptPov: { knight: { zh: '你握住断剑。你决定——', en: 'You take hold of the broken blade. You decide —' } },
        options: [
          { id: 'reforge', zh: '折剑重铸：为生者出鞘', en: 'Reforge: draw for the living', desc: '获得卡牌「破夜之刃」', descEn: 'Gain card Nightbreaker Blade' },
          { id: 'bury', zh: '葬剑立碑：让旧誓安眠', en: 'Bury the blade: let the old oath rest', desc: '获得 20 金币', descEn: 'Gain 20 gold' }
        ]
      },
      resultEn: { reforge: 'Iseran reforges the blade: gain "Nightbreaker Blade".', bury: 'Iseran leaves the blade at the grave: gain 20 gold.' },
      povResult: {
        knight: {
          reforge: { zh: '你折剑重铸：获得卡牌「破夜之刃」。', en: 'You reforge the blade: gain "Nightbreaker Blade".' },
          bury: { zh: '你把断剑留在墓碑前：获得 20 金币。', en: 'You leave the blade at the grave: gain 20 gold.' }
        }
      }
    },
    morn: {
      id: 'morn', title: '支线 ST-03 · 无名碑林', titleEn: 'Side Story ST-03 · The Nameless Stones', art: 'assets/story/side_morn.webp', char: '莫恩',
      intro: [
        { zh: '第 4 层入口立着一片墓碑林，每块碑上都有名字，唯独最中央那块空白无字。', en: 'At the entrance to the fourth layer stands a grove of gravestones, each carved with a name — except the blank stone in the center.' },
        { zh: '莫恩摩挲着那块空白：「我替所有人记名字，却不敢刻自己的。刻上去，就像承认自己也死在了潮下。」', en: 'Morn rubbed the blank stone: "I keep every name but my own. Carving it would mean admitting I died beneath the tide too."',
          pov: { bonewalker: { zh: '你摩挲着那块空白：「我替所有人记名字，却不敢刻自己的。刻上去，就像承认自己也死在了潮下。」', en: 'You rubbed the blank stone: "I keep every name but my own. Carving it would mean admitting I died beneath the tide too."' } } },
        { zh: '他把刻刀递向你：「替我选吧。刻上真名，还是留一块无名碑？」', en: 'He offered you the chisel: "Choose for me — carve my true name, or leave it nameless?"',
          pov: { bonewalker: { zh: '你把刻刀递向同伴：「替我选吧。刻上真名，还是留一块无名碑？」', en: 'You offered your companions the chisel: "Choose for me — carve my true name, or leave it nameless?"' } } }
      ],
      choice: {
        prompt: '你接过刻刀。你决定——', promptEn: 'You take the carving knife. You decide —',
        options: [
          { id: 'name', zh: '刻下真名：莫恩还活着', en: 'Carve his true name: Morn still lives', desc: '最大生命 +5 并回复 5 点生命', descEn: 'Max HP +5 and heal 5' },
          { id: 'blank', zh: '留白：把名字留给未来', en: 'Leave it blank: keep the name for the future', desc: '获得「潮息药剂」', descEn: 'Gain Tide Brew' }
        ]
      },
      resultEn: { name: 'Morn carves his true name: Max HP +5 and heal 5.', blank: 'Morn leaves the stone nameless: gain "Tide Brew".' },
      povResult: {
        bonewalker: {
          name: { zh: '你在碑上刻下自己的真名：最大生命 +5，并回复 5 点生命。', en: 'You carve your own true name: Max HP +5 and heal 5.' },
          blank: { zh: '你留下无名之碑：获得「潮息药剂」。', en: 'You leave the stone nameless: gain "Tide Brew".' }
        }
      }
    },
    wanderer: {
      id: 'wanderer', title: '支线 ST-04 · 潮下遗誓', titleEn: 'Side Story ST-04 · The Oath Beneath the Tide', art: 'assets/story/side_wanderer.webp', char: '灰烬行者',
      intro: [
        { zh: '第 6 层入口，潮水退成一个环形，中央站着灰烬行者，脚下的沙面映出无数张王的脸。', en: 'At the entrance to the sixth layer the tide pulled into a ring. The Ash Wanderer stood at its center; countless royal faces looked back from the wet sand.',
          pov: { ash_wanderer: { zh: '第 6 层入口，潮水退成一个环形。你站在中央，脚下的沙面映出无数张王的脸。', en: 'At the entrance to the sixth layer the tide pulled into a ring. You stood at its center; countless royal faces looked back from the wet sand.' } } },
        { zh: '「我是历代无昼王焚烧誓约后剩下的余烬。」他说，「潮下那位在叫我回去——回去成为他的一部分。」', en: '"I am what remains after every Sunless King burned his oaths," he said. "The one below is calling me home — to become part of him."',
          pov: { ash_wanderer: { zh: '「我是历代无昼王焚烧誓约后剩下的余烬。」你说，「潮下那位在叫我回去——回去成为他的一部分。」', en: '"I am what remains after every Sunless King burned his oaths," you said. "The one below is calling me home — to become part of him."' } } },
        { zh: '他伸出手：「要么收下我的罗盘，记住回头的路；要么让我拒绝他，把最后一瓶药水留给你。」', en: 'He held out his hand: "Take my compass and remember the way back — or help me refuse him, and keep the last brew I have."',
          pov: { ash_wanderer: { zh: '你伸出手：「要么收下我的罗盘，记住回头的路；要么让我拒绝他，把最后一瓶药水留给你们。」', en: 'You held out your hand: "Take my compass and remember the way back — or help me refuse him, and keep the last brew I have."' } } }
      ],
      choice: {
        prompt: '灰烬行者等着你的回答。你决定——', promptEn: 'The Ash Wanderer waits for your answer. You decide —', promptPov: { ash_wanderer: { zh: '你等着同伴的回答。你决定——', en: 'You wait for your companions\' answer. You decide —' } },
        options: [
          { id: 'accept', zh: '接受罗盘：记住回头的路', en: 'Accept the compass: keep the way back', desc: '获得遗物「余烬罗盘」（已拥有则改赠 30 金币）', descEn: 'Gain relic Ember Compass (30 gold if owned)' },
          { id: 'refuse', zh: '拒绝回声：把余烬留给自己', en: 'Refuse the echo: keep the embers', desc: '获得 20 金币与 1 瓶随机药水', descEn: 'Gain 20 gold and 1 random potion' }
        ]
      },
      resultEn: { accept: 'The Ash Wanderer gives you the Ember Compass.', refuse: 'You refuse the echo: gain 20 gold and a potion.' },
      povResult: {
        ash_wanderer: {
          accept: { zh: '你把余烬罗盘交给同伴：获得遗物「余烬罗盘」。', en: 'You hand the Ember Compass to your companions: gain the Ember Compass.' },
          refuse: { zh: '你拒绝回声：获得 20 金币与 1 瓶随机药水。', en: 'You refuse the echo: gain 20 gold and a random potion.' }
        }
      }
    }
  };

  var ENDINGS = {
    ending_rekindle: {
      id: 'ending_rekindle', choice: 'rekindle', title: '重燃之誓', titleEn: 'The Rekindled Oath', tone: '苦乐参半', toneEn: 'Bittersweet', art: 'assets/story/end_rekindle.webp',
      req: '击败无昼之王后选择「重燃余烬」',
      lines: [
        { zh: '你把余烬护盾按进王座裂开的心口，青蓝色的火沿着裂缝一寸寸烧回赤金。', en: 'You pressed your Ember Shield into the cracked heart of the throne; the blue-green fire burned back to gold along every seam.' },
        { zh: '王座崩解，无昼之王最后看了你一眼。那一瞬间，你看见的不是王，而是一个烧掉自己名字的疲惫男人。', en: 'The throne gave way. The Sunless King looked at you once — and in that moment you saw not a king, but a tired man who had burned his own name.' },
        { zh: '潮水退了。第一缕晨光越过烬海，照在四个还活着的人身上。', en: 'The tide fell. The first dawn crossed the Ember Shore and rested on four living travelers.' },
        { zh: '余烬魔法重新流回大地，代价是你们必须记住每一个沉没的名字。薇拉把残卷合上，莫恩在碑林最外侧刻下第一行新字。', en: 'Ember magic flowed back into the world; the price was remembering every sunken name. Vera closed her register; Morn carved the first new line on the outer wall.' },
        { zh: '誓约重燃，不是因为王座需要主人，而是因为活着的人愿意继续作证。', en: 'The oath rekindled — not because the throne needed a master, but because the living chose to bear witness.' }
      ]
    },
    ending_break: {
      id: 'ending_break', choice: 'break', title: '断誓归潮', titleEn: 'Oaths Returned to the Tide', tone: '怅然若失', toneEn: 'Hollow yet free', art: 'assets/story/end_break.webp',
      req: '击败无昼之王后选择「击碎王座」',
      lines: [
        { zh: '你举刃击碎王座，将所有未履行的誓约推回潮水。', en: 'You shattered the throne and gave every unkept oath back to the tide.' },
        { zh: '无昼之王没有反抗。他的轮廓像被水洗开的墨，慢慢淡去，最后只剩潮声里一声很轻的「谢谢」。', en: 'The Sunless King did not resist. His outline thinned like ink in water, leaving only a faint "thank you" in the tide.' },
        { zh: '余烬魔法随潮水退去。伊瑟兰的断剑不再发光，薇拉的指间也不再结霜。', en: 'Ember magic ebbed with the tide. Iseran\'s blade no longer shone; no frost gathered on Vera\'s fingers.' },
        { zh: '你们失去了力量，也失去了被名字束缚的可能。潮水抹平了烬滩上所有字迹，从此无人为旧誓而战。', en: 'You lost your power, and with it the claim of names. The tide smoothed every mark from the shore; no one would fight for old oaths again.' },
        { zh: '断誓不是背叛。你们只是终于把选择还给了后来的人。', en: 'Breaking the oath was no betrayal. You simply returned the choice to those who come after.' }
      ]
    },
    ending_crown: {
      id: 'ending_crown', choice: 'crown', title: '无昼承冠', titleEn: 'Bearer of the Sunless Crown', tone: '孤高悲壮', toneEn: 'Solitary and solemn', art: 'assets/story/end_crown.webp',
      req: '击败无昼之王后选择「戴上残冕」',
      lines: [
        { zh: '你拾起无昼残冕，戴在自己头上。冰凉的重量压下来，灰潮在脚下瞬间止息。', en: 'You lifted the Sunless Crown and set it on your own brow. Its cold weight settled; the grey tide stilled at once.' },
        { zh: '残冕在你耳畔低语：守夜之王不能离开王座，不能被人记住名字，不能看见晨光。', en: 'The crown whispered: a watch-king may not leave the throne, may not be remembered by name, may not see the dawn.' },
        { zh: '你把同伴推向潮线之上。伊瑟兰回头，把断剑插在王座前的石阶上：「千年之后，我们来换你。」', en: 'You pushed your companions above the tide-line. Iseran looked back and drove her broken sword into the stair: "A thousand years — we will come back for you."',
          pov: { knight: { zh: '你把同伴推向潮线之上。你回过头，把断剑插在王座前的石阶上：「千年之后，你们来换我。」', en: 'You pushed your companions above the tide-line. You looked back and drove your broken sword into the stair: "A thousand years — come back for me."' } } },
        { zh: '灰潮止息了。第三幕的王座依然有人坐着，只是那双眼睛从今往后只望着黑夜。', en: 'The grey tide stopped. Someone still sits upon the throne of Act III; from now on those eyes watch only the night.' },
        { zh: '你成了无昼之王。你没有输，只是把黑夜留给了自己。', en: 'You became the Sunless King. You did not lose — you simply kept the night for yourself.' }
      ]
    },
    ending_shore: {
      id: 'ending_shore', choice: 'shore', title: '彼岸无王', titleEn: 'A Shore Without Kings', tone: '隐藏结局 · 清澄', toneEn: 'Hidden Ending · Clear', art: 'assets/story/end_shore.webp',
      req: '记住钟楼下的约定 + 完成四条支线 + 铭记值 ≥2',
      lines: [
        { zh: '你没有挥刃，也没有去碰残冕。你只是把序章里记住的那句话念了出来——奥瑞克还是凡人时，与挚友立下的约定。', en: 'You raised no blade and did not touch the crown. You simply spoke the line remembered from the prologue — the oath Aureck swore to a friend while still mortal.' },
        { zh: '潮水静止了。无昼之王抬起头，第一次不再以王的姿态看你。', en: 'The tide stood still. The Sunless King lifted his head, and for the first time looked at you not as a king.' },
        { zh: '「原来……还有人记得。」他笑了。残冕化成细沙，从你指间沉入烬海。', en: '"So someone... still remembers." He smiled. The crown dissolved into fine sand and slipped through your fingers into the sea.' },
        { zh: '你把「王」这个字也沉进潮底。没有王座，没有守夜者，也没有下一顶王冠。', en: 'You sank the word "king" beneath the tide as well. No throne, no watch-king, no next crown.' },
        { zh: '无昼之王作为一个人安然消散。四条支线的选择在岸上亮起四盏灯，照亮众人脚下的彼岸。', en: 'The Sunless King passed away as a man. The four side-path choices lit four lamps on the shore, lighting the far bank beneath your feet.' },
        { zh: '原来序章里的约定，从来不是让你成为王——而是让你记得他曾经是人。', en: 'The promise in the prologue was never that you would become king — only that you would remember he had once been human.' }
      ]
    }
  };

  /* =========================================================
     浏览器剧情播放器
     ========================================================= */
  function isEn() { return typeof document !== 'undefined' && document.body && document.body.classList.contains('lang-en'); }
  function tr(zh, en) { return isEn() ? (en || zh) : zh; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function speedMs() {
    var sp = (root.V30 && typeof root.V30.getSettings === 'function') ? root.V30.getSettings().textSpeed : 'normal';
    return sp === 'instant' ? 0 : sp === 'fast' ? 12 : 28;
  }
  function skipReadOn() {
    return !!(root.V30 && typeof root.V30.getSettings === 'function' && root.V30.getSettings().skipReadStory);
  }
  var active = null;

  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('v30StoryView')) return;
    var el = document.createElement('div');
    el.id = 'v30StoryView';
    el.className = 'v30-story-view';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '剧情');
    el.innerHTML =
      '<div class="v30-story-stage">' +
        '<div class="v30-story-art" aria-hidden="true"></div>' +
        '<div class="v30-story-vignette" aria-hidden="true"></div>' +
        '<div class="v30-story-box">' +
          '<div class="v30-story-head"><div><span class="v30-story-kicker" id="v30StoryKicker"></span><h3 id="v30StoryTitle"></h3></div>' +
          '<span class="v30-story-progress" id="v30StoryProg"></span></div>' +
          '<p class="v30-story-text" id="v30StoryText" aria-live="polite"></p>' +
          '<div class="v30-story-choice" id="v30StoryChoice" hidden></div>' +
          '<div class="v30-story-foot"><span class="v30-story-hint" id="v30StoryHint"></span>' +
          '<div class="v30-story-btns"><button type="button" class="v30-sbtn" id="v30StorySkip">跳过</button>' +
          '<button type="button" class="v30-sbtn primary" id="v30StoryNext" data-modal-autofocus>继续</button></div></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(el);
  }
  function closeView() {
    if (active && active.timers) active.timers.forEach(function (t) { clearTimeout(t); });
    var el = (typeof document !== 'undefined') ? document.getElementById('v30StoryView') : null;
    if (el) el.classList.remove('show');
    /* 关闭时清空残留正文 / 选项，避免打字机中途关闭后隐藏层保留半句中文 */
    var txtEl = (typeof document !== 'undefined') ? document.getElementById('v30StoryText') : null;
    if (txtEl) txtEl.textContent = '';
    var chEl = (typeof document !== 'undefined') ? document.getElementById('v30StoryChoice') : null;
    if (chEl) chEl.innerHTML = '';
    if (active && active.onKey && typeof document !== 'undefined') document.removeEventListener('keydown', active.onKey);
    active = null;
  }

  function runSequence(cfg) {
    ensureStyle();
    if (typeof document === 'undefined') { if (cfg.done) cfg.done({}); return false; }
    if (active && active.close) active.close(true);
    var view = document.getElementById('v30StoryView');
    view.setAttribute('aria-label', tr('剧情', 'Story'));
    var art = view.querySelector('.v30-story-art');
    var kicker = document.getElementById('v30StoryKicker');
    var titleEl = document.getElementById('v30StoryTitle');
    var prog = document.getElementById('v30StoryProg');
    var textEl = document.getElementById('v30StoryText');
    var choiceEl = document.getElementById('v30StoryChoice');
    var hintEl = document.getElementById('v30StoryHint');
    var nextBtn = document.getElementById('v30StoryNext');
    var skipBtn = document.getElementById('v30StorySkip');
    var lines = cfg.lines || [];
    var state = { idx: 0, typing: false, full: '', timer: null, result: null, timers: [], closed: false };
    active = { timers: state.timers, close: function (silent) { state.closed = true; closeView(); if (!silent && cfg.abort) cfg.abort(); } };
    art.style.backgroundImage = cfg.art ? 'url("' + cfg.art + '")' : '';
    kicker.textContent = tr(cfg.kicker || '烬海彼岸 · 第三幕', cfg.kickerEn || 'The Ember Shore · Act III');
    titleEl.textContent = tr(cfg.title, cfg.titleEn);
    view.classList.add('show');
    choiceEl.hidden = true; choiceEl.innerHTML = '';
    nextBtn.hidden = false; skipBtn.hidden = false;
    hintEl.textContent = tr('点击继续 / Enter 下一段', 'Click or press Enter');
    document.body.classList.add('v30-story-open');

    function clearType() { if (state.timer) { clearTimeout(state.timer); state.timer = null; } }
    function typeLine(str) {
      clearType();
      state.full = str;
      if (speedMs() <= 0) { textEl.textContent = str; state.typing = false; return; }
      state.typing = true; textEl.textContent = '';
      var i = 0, ms = speedMs();
      function step() {
        if (state.closed) return;
        if (!state.typing) return;
        i = Math.min(str.length, i + 1);
        textEl.textContent = str.slice(0, i);
        if (i < str.length) state.timer = setTimeout(step, ms);
        else state.typing = false;
      }
      step();
    }
    function showLine() {
      var ln = lines[state.idx] || { zh: '', en: '' };
      prog.textContent = (state.idx + 1) + ' / ' + Math.max(1, lines.length);
      typeLine(tr(ln.zh, ln.en));
      nextBtn.textContent = state.idx >= lines.length - 1 ? (cfg.choice ? tr('作出选择', 'Choose') : tr('继续', 'Continue')) : tr('下一段', 'Next');
    }
    function finish() {
      clearType();
      document.body.classList.remove('v30-story-open');
      closeView();
      if (cfg.onFinish) cfg.onFinish(state.result);
      if (cfg.done) cfg.done(state.result || {});
    }
    function showResultLine(res) {
      state.result = res || {};
      choiceEl.hidden = true; choiceEl.innerHTML = '';
      kicker.textContent = tr(cfg.title, cfg.titleEn);
      titleEl.textContent = tr('余烬落定', 'Ashes Settled');
      prog.textContent = '✓';
      lines = [{ zh: (res && res.zh) || '', en: (res && res.en) || '' }];
      state.idx = 0;
      hintEl.textContent = tr('点击继续返回', 'Click to return');
      nextBtn.hidden = false; skipBtn.hidden = true; nextBtn.textContent = tr('返回地图', 'Back to map');
      cfg = Object.assign({}, cfg, { choice: null, onFinish: cfg.onFinish });
      typeLine(tr(lines[0].zh, lines[0].en));
      state.resultMode = true;
      setTimeout(function () { if (!state.closed && nextBtn && !nextBtn.hidden) { try { nextBtn.focus(); } catch (e) { /* 忽略 */ } } }, 0);
    }
    function renderChoices() {
      var ch = cfg.choice;
      if (!ch) { finish(); return; }
      clearType();
      prog.textContent = tr('抉择', 'Choice');
      textEl.textContent = tr(ch.prompt, ch.promptEn || ch.prompt);
      hintEl.textContent = cfg.choiceHint ? tr(cfg.choiceHint, cfg.choiceHintEn || cfg.choiceHint) : tr('选择将写入第三幕档案，不可更改', 'This choice is permanent for this run');
      nextBtn.hidden = true; skipBtn.hidden = true;
      choiceEl.hidden = false;
      choiceEl.innerHTML = ch.options.map(function (o, i) {
        return '<button type="button" class="v30-choice-opt" data-v30-opt="' + esc(o.id) + '"><b>' + esc(tr(o.zh, o.en)) + '</b>' +
          '<span>' + esc(tr(o.desc || '', o.descEn || '')) + '</span><em>' + tr('快捷键 ', 'Key ') + (i + 1) + '</em></button>';
      }).join('');
      choiceEl.querySelectorAll('[data-v30-opt]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (btn.disabled) return;
          choiceEl.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
          var picked = btn.dataset.v30Opt;
          var opt = ch.options.filter(function (o) { return o.id === picked; })[0];
          var res = opt && opt.onPick ? opt.onPick(picked) : {};
          showResultLine(res || {});
        });
      });
      setTimeout(function () {
        if (state.closed) return;
        var first = choiceEl.querySelector('button:not([disabled])');
        if (first) { try { first.focus(); } catch (e) { /* 忽略 */ } }
      }, 0);
    }
    function advance() {
      if (state.resultMode) { finish(); return; }
      if (state.typing) { state.typing = false; clearType(); textEl.textContent = state.full; return; }
      if (cfg.choice && state.idx >= lines.length - 1) { renderChoices(); return; }
      if (state.idx < lines.length - 1) { state.idx++; showLine(); return; }
      finish();
    }
    function skipAll() {
      if (cfg.choice) {
        state.idx = lines.length - 1;
        renderChoices();
      } else if (state.resultMode) finish();
      else {
        state.idx = lines.length - 1;
        finish();
      }
    }
    view.onclick = function (ev) { if (ev.target.closest('button')) return; advance(); };
    nextBtn.onclick = function (ev) { ev.stopPropagation(); advance(); };
    skipBtn.onclick = function (ev) { ev.stopPropagation(); skipAll(); };
    state.onKey = function (ev) {
      if (state.closed) return;
      if (ev.key === 'Enter' || ev.key === ' ') { if (ev.target && ev.target.closest && ev.target.closest('button')) return; ev.preventDefault(); advance(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); skipAll(); }
      else if (cfg.choice && /^[1-4]$/.test(ev.key)) {
        var b = choiceEl.querySelectorAll('button')[Number(ev.key) - 1];
        if (b && !b.hidden && !b.disabled) b.click();
      }
    };
    document.addEventListener('keydown', state.onKey);
    active.onKey = state.onKey;
    // 已读且开启快进：纯旁白自动跳到结尾；带选项/给奖励的剧情仍显示
    if (cfg.autoSkipKey && skipReadOn() && isSeen(cfg.autoSkipKey) && !cfg.choice) {
      state.idx = lines.length - 1;
      finish();
      return true;
    }
    // v3.1：仅选项模式（无正文，直接进入抉择）
    if (cfg.choiceOnly && cfg.choice) { renderChoices(); return true; }
    showLine();
    return true;
  }

  /** v3.1 主角视角层：按 heroId 改写行文本（无 V31Story 时原样返回） */
  function povLines(lines, heroId) {
    var vs = root.V31Story;
    if (!vs || typeof vs.povLine !== 'function' || !heroId) return lines;
    return (lines || []).map(function (ln) { return vs.povLine(ln, heroId); });
  }
  function runHeroId(Run) { return (Run && Run.charId) || ''; }

  function playNarration(key, done, Run) {
    var def = NARRATION[key];
    if (!def) { if (done) done(); return false; }
    return runSequence({
      title: def.title, titleEn: def.titleEn, art: def.art, lines: povLines(def.lines, runHeroId(Run)), autoSkipKey: key,
      onFinish: function () { markSeen(key); },
      done: function () { if (done) done(); }
    });
  }
  function playInterlude(Run, done) { return playNarration('interlude', done, Run); }
  function playLanding(Run, done) { return playNarration('landing', done, Run); }
  function playCampfire(Run, done) { return playNarration('campfire', done, Run); }
  /**
   * v3.1 钟楼崩解：若引子/幕间未选择「记住这份约定」，追加 1 句提示并允许补选（避免永久锁死隐藏结局）
   */
  function playBelltower(Run, done) {
    var def = NARRATION.belltower;
    if (!def) { if (done) done(); return false; }
    var remembered = prologueRemember();
    var lines = povLines(def.lines, runHeroId(Run));
    if (!remembered) {
      lines = lines.concat([{ zh: '钟壁最底下还有一行更小的字，像是很久以前有人刻给朋友的：「钟响的时候，喊我一声。」', en: 'At the very bottom of the bell wall is a smaller line, cut long ago for a friend: "When the bell rings, call my name."' }]);
    }
    return runSequence({
      title: def.title, titleEn: def.titleEn, art: def.art, lines: lines, autoSkipKey: 'belltower',
      choice: remembered ? null : {
        prompt: '你当时没有回答。现在——', promptEn: 'You did not answer then. Now —',
        options: [
          { id: 'remember', zh: '记住这份约定', en: 'Keep this oath in memory', desc: '奥瑞克——你记住了这个名字', descEn: 'Aureck — you will remember the name',
            onPick: function () { if (root.V31Story && root.V31Story.setRemember) root.V31Story.setRemember(true); return { zh: '你把那句话补上了：钟楼下喊他一声。', en: 'You finish the sentence: call to him under the belltower.' }; } },
          { id: 'question', zh: '仍然不回答', en: 'Still no answer', desc: '隐藏结局将无法达成', descEn: 'The hidden ending will stay out of reach',
            onPick: function () { return { zh: '你转身离开钟壁。', en: 'You turn away from the bell wall.' }; } }
        ]
      },
      choiceHint: '补选只影响隐藏结局资格', choiceHintEn: 'This only affects hidden-ending eligibility',
      onFinish: function () { markSeen('belltower'); },
      done: function () { if (done) done(); }
    });
  }

  function openSide(sideId, Run, done) {
    var def = SIDE_DEFS[sideId];
    if (!def || !Run) return false;
    var arch = loadArchive();
    if (arch.side[sideId]) return false;
    var heroId = runHeroId(Run);
    var promptOv = def.choice.promptPov && def.choice.promptPov[heroId];
    var opts = def.choice.options.map(function (o) {
      return Object.assign({}, o, {
        onPick: function (choiceId) {
          var res = (root.BattleRules && root.BattleRules.applyAct3Side) ? root.BattleRules.applyAct3Side(Run, sideId, choiceId) : { ok: false };
          if (res.ok) {
            recordSide(sideId, choiceId);
            // 支线奖励即时存档，避免退出回滚
            if (root.CardSave && typeof root.CardSave.saveRun === 'function' && Run && !Run.trial) { try { root.CardSave.saveRun(); } catch (e) { /* 忽略 */ } }
            // v3.4.1 BUG-27：满血时清理“回复 0 点生命”文案
            if (sideId === 'vera' && choiceId === 'release' && res.hp <= 0) {
              return { zh: '你把残名投入余火，余火轻轻应了一声：你的生命已满。', en: 'You feed the remnants to the embers; they flicker softly: your HP is already full.' };
            }
            var tpl = def.povResult && def.povResult[heroId] && def.povResult[heroId][choiceId];
            if (tpl) {
              var fill = function (s) { return String(s).replace('{hp}', res.hp || 0).replace('{gold}', res.gold || 0); };
              return { zh: fill(tpl.zh), en: fill(tpl.en) };
            }
            return { zh: res.text, en: (def.resultEn && def.resultEn[choiceId]) || res.text };
          }
          return { zh: '选择未能生效。', en: 'Choice failed.' };
        }
      });
    });
    // v3.1：支线可「稍后再听」——不写入档案，后续节点再次询问，不影响通关
    opts.push({
      id: 'later', zh: '稍后再听', en: 'Hear it later',
      desc: '现在不决定；后续节点会再次询问', descEn: 'Not now; you will be asked again at a later node',
      onPick: function () {
        if (root.BattleRules && root.BattleRules.deferAct3Side) root.BattleRules.deferAct3Side(Run, sideId);
        if (root.CardSave && typeof root.CardSave.saveRun === 'function' && Run && !Run.trial) { try { root.CardSave.saveRun(); } catch (e) { /* 忽略 */ } }
        return { zh: '你记下了这件事，继续赶路。', en: 'You note it down and walk on.' };
      }
    });
    return runSequence({
      title: def.title, titleEn: def.titleEn, art: def.art, kicker: def.char + ' · 第三幕支线', kickerEn: ({ vera: 'Vera', knight: 'Iseran', morn: 'Morn', wanderer: 'Ash Wanderer' }[sideId] || def.char) + ' · Act III Side Story', lines: povLines(def.intro, heroId),
      choice: {
        prompt: promptOv ? promptOv.zh : def.choice.prompt,
        promptEn: promptOv ? promptOv.en : (def.choice.promptEn || def.choice.prompt),
        options: opts
      },
      choiceHint: '支线可选：稍后再听不影响通关', choiceHintEn: 'Side stories are optional: "later" does not block the run',
      onFinish: function () { if (root.V30 && root.V30.refreshTitleExtras) root.V30.refreshTitleExtras(); },
      done: function () { if (done) done(); }
    });
  }

  function chooseEnding(Run, done) {
    var opts = [];
    opts.push({ id: 'rekindle', zh: '重燃余烬 · 重燃之誓', en: 'Rekindle the embers · The Rekindled Oath', desc: '把余烬护盾按进王座的心口，让晨光照回烬海。苦乐参半：你们必须记住所有沉没的名字。', descEn: 'Press your shield into the throne and bring back dawn. Bittersweet: remember every sunken name.' });
    opts.push({ id: 'break', zh: '击碎王座 · 断誓归潮', en: 'Shatter the throne · Oaths Returned to the Tide', desc: '把所有未履行的誓约推回潮水。你们失去余烬之力，也失去被旧誓束缚的可能。', descEn: 'Return every unkept oath to the tide. You lose ember magic — and every claim of old oaths.' });
    opts.push({ id: 'crown', zh: '戴上残冕 · 无昼承冠', en: 'Wear the crown · Bearer of the Sunless Crown', desc: '以自身承担无尽黑夜，成为新的守夜之王。灰潮止息，但你不再离开王座。', descEn: 'Carry endless night yourself as the new watch-king. The tide stops; you never leave the throne.' });
    if (root.BattleRules && root.BattleRules.canChooseEnding && root.BattleRules.canChooseEnding(Run, 'shore', { prologueRemember: prologueRemember() })) {
      opts.push({ id: 'shore', zh: '沉冠入海 · 彼岸无王（隐藏）', en: 'Sink the crown · A Shore Without Kings (Hidden)', desc: '四条支线已了，序章之约仍在。让「王」这个字沉入潮底。', descEn: 'Four paths done, the prologue oath remembered. Sink the word "king" beneath the tide.' });
    }
    return runSequence({
      title: '终局抉择 · 无昼的王座', titleEn: 'Final Choice · The Sunless Throne', art: 'assets/story/end_crown.webp', kicker: '第三幕 · 终局', kickerEn: 'Act III · Finale',
      lines: [
        { zh: '无昼之王跪坐在碎裂的王座前，残冕滚落在灰水里，发出很轻的响声。', en: 'The Sunless King knelt before the broken throne; his crown rolled in the grey water with a faint sound.' },
        { zh: '潮水停在你们脚边，像是在等一个答案。', en: 'The tide stopped at your feet, as if waiting for an answer.' },
        { zh: '四条支线的灯、序章里记住的话、一路走来的名字——都在这一刻压在你手里。', en: 'The four side-path lamps, the words remembered from the prologue, every name along the road — all rest in your hands now.' }
      ],
      choice: {
        prompt: '你如何终结无昼？', promptEn: 'How will you end the Sunless King\'s reign?',
        options: opts.map(function (o) {
          return { id: o.id, zh: o.zh, en: o.en, desc: o.desc, descEn: o.descEn };
        })
      },
      onFinish: function (res) {
        var cid = (res && res.pick) || '';
        // onFinish 的 result 来自 showResultLine；改用选择回调记录
      },
      done: function () { if (done) done(); }
    }).valueOf();
  }

  // 由于终局抉择需要即时记录选择并继续到结算，这里重写为独立实现（不经过结果行）
  function openEndingChoice(Run, done) {
    if (typeof document === 'undefined') { if (done) done(''); return false; }
    var R = root.BattleRules;
    var prog = (R && R.hiddenEndingProgress) ? R.hiddenEndingProgress(Run, { prologueRemember: prologueRemember() }) : { remember: false, sideDone: 0, sideNeed: 4, memory: 0, memoryNeed: 2, ok: false };
    var baseOpts = [
      { id: 'rekindle', zh: '重燃余烬 · 重燃之誓', en: 'Rekindle the embers · The Rekindled Oath', desc: '把余烬护盾按进王座的心口，让晨光照回烬海。苦乐参半：必须记住所有沉没的名字。', descEn: 'Bring back dawn. Bittersweet: remember every sunken name.' },
      { id: 'break', zh: '击碎王座 · 断誓归潮', en: 'Shatter the throne · Oaths Returned to the Tide', desc: '把所有未履行的誓约推回潮水。失去余烬之力，也失去旧誓的束缚。', descEn: 'Return every unkept oath to the tide. Lose ember magic and old bonds.' },
      { id: 'crown', zh: '戴上残冕 · 无昼承冠', en: 'Wear the crown · Bearer of the Sunless Crown', desc: '成为新的守夜之王。灰潮止息，但你不再离开王座。', descEn: 'Become the watch-king. The tide stops; you never leave.' }
    ];
    if (prog.ok) {
      baseOpts.push({ id: 'shore', zh: '沉冠入海 · 彼岸无王（隐藏）', en: 'Sink the crown · A Shore Without Kings (Hidden)', desc: '四条支线已了，序章之约仍在。让「王」这个字沉入潮底。', descEn: 'Four paths done, the oath remembered. Sink the word "king".' });
    } else {
      // v3.1：未达成时显示条件进度，避免玩家不知道差什么
      baseOpts.push({
        id: 'shore_locked', disabled: true,
        zh: '？？？ · 隐藏结局（未达成）', en: '??? · Hidden ending (locked)',
        desc: '约定 ' + (prog.remember ? '已记住' : '未记住') + ' · 支线 ' + prog.sideDone + '/' + prog.sideNeed + ' · 铭记 ' + prog.memory + '/' + prog.memoryNeed,
        descEn: 'Oath ' + (prog.remember ? 'kept' : 'not kept') + ' · side paths ' + prog.sideDone + '/' + prog.sideNeed + ' · remembrance ' + prog.memory + '/' + prog.memoryNeed
      });
    }
    return runSequence({
      title: '终局抉择 · 无昼的王座', titleEn: 'Final Choice · The Sunless Throne', art: 'assets/story/end_crown.webp', kicker: '第三幕 · 终局', kickerEn: 'Act III · Finale',
      lines: [
        { zh: '无昼之王跪坐在碎裂的王座前，残冕滚落在灰水里，发出很轻的响声。', en: 'The Sunless King knelt before the broken throne; his crown rolled in the grey water with a faint sound.' },
        { zh: '潮水停在你们脚边，像是在等一个答案。', en: 'The tide stopped at your feet, as if waiting for an answer.' },
        { zh: '四条支线的灯、序章里记住的话、一路走来的名字——都在这一刻压在你手里。', en: 'The four side-path lamps, the words remembered from the prologue, every name along the road — all rest in your hands now.' }
      ],
      choice: {
        prompt: '你如何终结无昼？', promptEn: 'How will you end the Sunless King\'s reign?',
        options: baseOpts.map(function (o) {
          return { id: o.id, zh: o.zh, en: o.en, desc: o.desc, descEn: o.descEn, disabled: o.disabled === true, pickEnding: true };
        })
      },
      done: function (res) {
        var cid = (res && res.choice) || '';
        if (cid === 'shore_locked') cid = '';
        if (!cid) { if (done) done(''); return; }
        if (root.BattleRules && root.BattleRules.applyEndingChoice) root.BattleRules.applyEndingChoice(Run, cid, { prologueRemember: prologueRemember() });
        if (Run && Run.act3) Run.act3.endChoice = cid;
        var eid = CHOICE_TO_ENDING[cid] || '';
        if (eid) recordEnding(eid);
        if (done) done(eid);
      }
    });
  }

  // 修补 runSequence 选项：pickEnding 时直接返回选择 id 结束（不进“余烬落定”行）
  var _runSequence = runSequence;
  runSequence = function (cfg) {
    if (cfg && cfg.choice && cfg.choice.options && cfg.choice.options.length && cfg.choice.options[0].pickEnding) {
      // 用独立选择模式：克隆选项 onPick 改为返回特殊结果并立即结束
      var origDone = cfg.done;
      cfg.choice = {
        prompt: cfg.choice.prompt,
        promptEn: cfg.choice.promptEn,
        options: cfg.choice.options.map(function (o) {
          return { id: o.id, zh: o.zh, en: o.en, desc: o.desc, descEn: o.descEn, disabled: o.disabled === true, onPick: function (id) { return { __endingPick: id }; } };
        })
      };
      return playPickOnly(cfg, origDone);
    }
    return _runSequence(cfg);
  };
  function playPickOnly(cfg, done) {
    if (typeof document === 'undefined') { if (done) done({ choice: '' }); return false; }
    ensureStyle();
    if (active && active.close) active.close(true);
    var view = document.getElementById('v30StoryView');
    view.querySelector('.v30-story-art').style.backgroundImage = 'url("' + (cfg.art || '') + '")';
    document.getElementById('v30StoryKicker').textContent = tr('第三幕 · 终局', 'Act III · Finale');
    document.getElementById('v30StoryTitle').textContent = tr(cfg.title, cfg.titleEn);
    var choiceEl = document.getElementById('v30StoryChoice');
    var nextBtn = document.getElementById('v30StoryNext');
    var skipBtn = document.getElementById('v30StorySkip');
    var textEl = document.getElementById('v30StoryText');
    var prog = document.getElementById('v30StoryProg');
    var hintEl = document.getElementById('v30StoryHint');
    var lines = cfg.lines || [];
    var state = { idx: 0, typing: false, full: '', timer: null, timers: [], closed: false, phase: 'lines' };
    active = { timers: state.timers, close: function (silent) { state.closed = true; closeView(); } };
    view.setAttribute('aria-label', tr('剧情', 'Story'));
    view.classList.add('show'); choiceEl.hidden = true; choiceEl.innerHTML = ''; nextBtn.hidden = false; skipBtn.hidden = false;
    prog.textContent = '1 / ' + lines.length;
    hintEl.textContent = tr('点击继续 / Enter 下一段', 'Click or press Enter');
    document.body.classList.add('v30-story-open');
    function showLine() {
      clearTimeout(state.timer);
      var ln = lines[state.idx] || { zh: '', en: '' };
      state.full = tr(ln.zh, ln.en); textEl.textContent = '';
      prog.textContent = (state.idx + 1) + ' / ' + lines.length;
      nextBtn.textContent = state.idx >= lines.length - 1 ? tr('作出选择', 'Choose') : tr('下一段', 'Next');
      var str = state.full, i = 0, sp = speedMs();
      if (sp <= 0) { textEl.textContent = str; state.typing = false; return; }
      state.typing = true;
      (function step() {
        if (state.closed || !state.typing) return;
        i++; textEl.textContent = str.slice(0, i);
        if (i < str.length) state.timer = setTimeout(step, sp); else state.typing = false;
      })();
    }
    function renderChoice() {
      clearTimeout(state.timer);
      state.typing = false; state.phase = 'choice'; prog.textContent = tr('终局', 'Finale');
      textEl.textContent = tr(cfg.choice.prompt, cfg.choice.prompt);
      hintEl.textContent = tr('选择将写入结局档案', 'This ending is recorded permanently');
      nextBtn.hidden = true; skipBtn.hidden = true; choiceEl.hidden = false;
      choiceEl.innerHTML = cfg.choice.options.map(function (o, i) {
        return '<button type="button" class="v30-choice-opt' + (o.disabled ? ' is-locked' : '') + '" data-v30-opt="' + esc(o.id) + '"' + (o.disabled ? ' disabled aria-disabled="true"' : '') + '><b>' + esc(tr(o.zh, o.en)) + '</b><span>' + esc(tr(o.desc || '', o.descEn || '')) + '</span><em>' + (o.disabled ? esc(tr('未达成', 'locked')) : '快捷键 ' + (i + 1)) + '</em></button>';
      }).join('');
      choiceEl.querySelectorAll('[data-v30-opt]').forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation(); if (b.disabled) return;
          choiceEl.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
          var id = b.dataset.v30Opt;
          document.body.classList.remove('v30-story-open');
          closeView();
          if (done) done({ choice: id });
        };
      });
      setTimeout(function () {
        if (state.closed) return;
        var first = choiceEl.querySelector('button:not([disabled])');
        if (first) { try { first.focus(); } catch (e) { /* 忽略 */ } }
      }, 0);
    }
    function advance() {
      if (state.phase === 'choice') return;
      if (state.typing) { state.typing = false; clearTimeout(state.timer); textEl.textContent = state.full; return; }
      if (state.idx < lines.length - 1) { state.idx++; showLine(); } else renderChoice();
    }
    view.onclick = function (ev) { if (ev.target.closest('button')) return; advance(); };
    nextBtn.onclick = function (ev) { ev.stopPropagation(); advance(); };
    skipBtn.onclick = function (ev) { ev.stopPropagation(); state.idx = lines.length - 1; renderChoice(); };
    state.onKey = function (ev) {
      if (state.closed) return;
      if (ev.key === 'Enter' || ev.key === ' ') { if (ev.target && ev.target.closest && ev.target.closest('button')) return; ev.preventDefault(); advance(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); state.idx = lines.length - 1; renderChoice(); }
      else if (state.phase === 'choice' && /^[1-4]$/.test(ev.key)) { var b = choiceEl.querySelectorAll('button')[Number(ev.key) - 1]; if (b && !b.disabled) b.click(); }
    };
    document.addEventListener('keydown', state.onKey);
    active.onKey = state.onKey;
    showLine();
    return true;
  }
  // 覆盖 chooseEnding 使用 openEndingChoice
  chooseEnding = openEndingChoice;

  function playEnding(endingId, Run, done) {
    var def = ENDINGS[endingId];
    if (!def) { if (done) done(); return false; }
    var lines = povLines(def.lines, runHeroId(Run));
    lines.push({ zh: '结局档案已收录：' + def.title + '（' + def.tone + '）。', en: 'Ending recorded: ' + def.titleEn + ' (' + def.toneEn + ').' });
    return runSequence({
      title: def.title, titleEn: def.titleEn, art: def.art, kicker: tr('结局 · ' + def.tone, 'Ending · ' + def.toneEn),
      lines: lines,
      onFinish: function () { recordEnding(endingId); },
      done: function () { if (done) done(); }
    });
  }
  function playEndingChoice(Run, done) { return openEndingChoice(Run, function (res) { if (done) done((res && res.choice) || ''); }); }

  function isOpen() { return !!active; }
  function forceClose() { if (active && active.close) active.close(true); document.body.classList.remove('v30-story-open'); }

  /* v3.1 #17③：结局过场时长契约（入场 ≤0.28s；题字微光 ≤1.1s；总过场预算 ≤1.2s；点击 / 跳过按钮 / Esc 均可立即跳过） */
  var ENDING_TRANSITION_MS = 280;
  var ENDING_GLOW_MS = 1100;
  var ENDING_TRANSITION_BUDGET_MS = 1200;
  function getEndingTiming() { return { transitionMs: ENDING_TRANSITION_MS, glowMs: ENDING_GLOW_MS, budgetMs: ENDING_TRANSITION_BUDGET_MS }; }

  return {
    KEY: KEY, VERSION: VERSION, SIDE_IDS: SIDE_IDS, ENDING_IDS: ENDING_IDS, NARRATION: NARRATION, SIDE_DEFS: SIDE_DEFS, ENDINGS: ENDINGS,
    getEndingTiming: getEndingTiming,
    emptyArchive: emptyArchive, normalizeArchive: normalizeArchive, loadArchive: loadArchive, saveArchive: saveArchive,
    markSeen: markSeen, recordSide: recordSide, recordEnding: recordEnding, endingCount: endingCount, isSeen: isSeen,
    isTrueUnlocked: isTrueUnlocked, readPrologue: readPrologue, prologueRemember: prologueRemember, sideAtRow: sideAtRow,
    /** v3.1：主角视角层入口（委托 V31Story；未加载时返回 null） */
    getLine: function (key, heroId) {
      var vs = root.V31Story;
      return (vs && typeof vs.getLine === 'function') ? vs.getLine(key, heroId) : null;
    },
    /** v3.1：导出播放器供 V31Story 复用 */
    runSequence: function (cfg) { return runSequence(cfg); },
    povLines: povLines,
    hasSeen: function (name) { return isSeen(name); },
    playNarration: playNarration, playInterlude: playInterlude, playLanding: playLanding, playBelltower: playBelltower, playCampfire: playCampfire,
    openSide: openSide, chooseEnding: chooseEnding, playEndingChoice: playEndingChoice, playEnding: playEnding,
    isOpen: isOpen, forceClose: forceClose
  };
});
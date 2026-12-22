/**
 * 卡牌战斗 · 音频层（v1.7 R5：二阶段配乐变体 eclipse / shade）
 * ---------------------------------------------------------------
 * WebAudio 程序化合成，不依赖任何音频文件。
 * 经典脚本，浏览器挂 window.BattleAudio = { Sound, BGM_BARS }；
 * index.html 通过 <script src="src/audio/audio.js"></script> 引入。
 */
(function (root) {
  'use strict';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* BGM：8 小节循环，D 小调（和声小调，A 和弦带 C#），哥特氛围 */
  const BGM_BARS = [
    { bass: 38, arp: [50, 53, 57, 62], pad: [50, 53, 57] },   // Dm
    { bass: 46, arp: [50, 53, 58, 62], pad: [50, 53, 58] },   // Bb/D
    { bass: 43, arp: [50, 55, 58, 62], pad: [50, 55, 58] },   // Gm/D
    { bass: 45, arp: [49, 52, 57, 61], pad: [49, 52, 57] },   // A
    { bass: 38, arp: [50, 53, 57, 62], pad: [50, 53, 57] },   // Dm
    { bass: 41, arp: [48, 53, 57, 60], pad: [48, 53, 57] },   // F
    { bass: 46, arp: [50, 53, 58, 62], pad: [50, 53, 58] },   // Bb/D
    { bass: 45, arp: [49, 52, 57, 61], pad: [49, 52, 57] }    // A
  ];

  const Sound = {
    ctx: null,
    muted: false,
    // 分轨音量（v0.8 OPT-09）：音效 / BGM / 环境底噪三条独立总线
    sfxVol: 0.9,
    bgmMaster: 0.8,
    ambVol: 0.55,
    // BGM 状态
    bgmBpm: 76,
    tension: false,          // 低血量紧张层（心跳）
    phase2: false,           // v0.8 OPT-08：敌人半血后叠合唱层 + 远钟
    bgmStyle: 'default',     // v1.7 R5：二阶段配乐变体——default（原版）/ eclipse（蚀日魔君）/ shade（噬魂幽影）
    ducked: false,           // v0.8 OPT-08：敌方回合低通 + 压低
    _bgmGain: null,
    _bgmLP: null,
    _sfxGain: null,
    _ambGain: null,
    _ambTimer: null,
    _bgmTimer: null,
    _bgmNext: 0,
    _bgmBar: 0,
    // v2.6 场景音景（独立于 BGM 与环境底噪；受 muted / ambVol 控制）
    sceneName: '',
    _sceneGain: null,
    _sceneNodes: [],
    _sceneTimer: null,

    init(autoBgm = true) {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (autoBgm && !this.muted) this.startBgm();
    },

    /* ---------- 音量总线（v0.8 OPT-09） ---------- */
    _sfxBus() {
      const c = this.ctx;
      if (!this._sfxGain) {
        this._sfxGain = c.createGain();
        this._sfxGain.gain.value = this.sfxVol;
        this._sfxGain.connect(c.destination);
      }
      return this._sfxGain;
    },
    _fadeNode(node, target, dur) {
      const c = this.ctx, g = node.gain, now = c.currentTime;
      const cur = g.value;
      g.cancelScheduledValues(now);
      g.setValueAtTime(cur, now);
      g.linearRampToValueAtTime(target, now + dur);
    },
    _fadeMaster(target, dur) { this._fadeNode(this._bgmGain, target, dur); },
    _bgmTarget() { return this.bgmMaster * (this.ducked ? 0.55 : 1); },
    setSfxVol(v) {
      this.sfxVol = clamp(v, 0, 2);
      if (this._sfxGain) this._sfxGain.gain.value = this.sfxVol;
      return this.sfxVol;
    },
    setBgmVol(v) {
      this.bgmMaster = clamp(v, 0, 2);
      if (this._bgmGain && this.ctx && this._bgmTimer) this._fadeMaster(this._bgmTarget(), 0.15);
      return this.bgmMaster;
    },
    setAmbVol(v) {
      this.ambVol = clamp(v, 0, 2);
      if (this._ambGain && this.ctx && this._ambTimer) this._fadeNode(this._ambGain, this.ambVol, 0.15);
      if (this._sceneGain && this.ctx) this._fadeNode(this._sceneGain, this.sceneName ? this.ambVol * 0.16 : 0, 0.2);
      return this.ambVol;
    },
    getMix() {
      return { sfxVol: this.sfxVol, bgmVol: this.bgmMaster, ambVol: this.ambVol,
        ducked: this.ducked, phase2: this.phase2, tension: this.tension, muted: this.muted, running: !!this._bgmTimer,
        bgmStyle: this.bgmStyle, phase2Variant: this.phase2 ? this.bgmStyle : null, scene: this.sceneName };
    },

    /* ---------- BGM：铺底和声 + 低音 + 八音盒琶音，循环播放 ---------- */
    _mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); },

    startBgm() {
      if (!this.ctx || this.muted || this._bgmTimer) return;
      const c = this.ctx;
      if (!this._bgmGain) {
        this._bgmGain = c.createGain();
        this._bgmGain.gain.value = 0;
        // v0.8 OPT-08：BGM 总线 → 低通滤波 → 输出；敌方回合把低通压到 ~520Hz 并降音量
        this._bgmLP = c.createBiquadFilter();
        this._bgmLP.type = 'lowpass';
        this._bgmLP.frequency.value = 20000;
        this._bgmLP.Q.value = 0.6;
        this._bgmGain.connect(this._bgmLP);
        this._bgmLP.connect(c.destination);
      }
      const now = c.currentTime;
      this._bgmLP.frequency.cancelScheduledValues(now);
      this._bgmLP.frequency.setValueAtTime(this.ducked ? 520 : 20000, now);
      this._fadeMaster(this._bgmTarget(), 0.8);
      this._bgmNext = now + 0.1;
      this._bgmBar = 0;
      this._bgmTimer = setInterval(() => this._bgmTick(), 120);
      this._bgmTick();
      this.startAmbient();
    },

    stopBgm(fade = 0.5) {
      if (this._bgmTimer) { clearInterval(this._bgmTimer); this._bgmTimer = null; }
      if (this._bgmGain && this.ctx) this._fadeMaster(0, fade);
      this.stopAmbient(fade);
      this._fadeScene(0, fade);
      this._bgmBar = 0;
    },

    setMuted(m) {
      this.muted = !!m;
      if (this.muted) this.stopBgm(0.25);
      else if (this.ctx) this.startBgm();
      return this.muted;
    },

    setTension(on) { this.tension = !!on; },

    /* v0.8 OPT-08：敌方回合——低通 + 压低，像「隔着墙听」 */
    setDuck(on) {
      on = !!on;
      if (this.ducked === on) return;
      this.ducked = on;
      if (!this.ctx || !this._bgmGain) return;
      const now = this.ctx.currentTime;
      if (this._bgmLP) {
        const f = this._bgmLP.frequency;
        const cur = clamp(f.value, 20, 20000);
        f.cancelScheduledValues(now);
        f.setValueAtTime(cur, now);
        f.exponentialRampToValueAtTime(on ? 520 : 20000, now + 0.4);
      }
      if (this._bgmTimer) this._fadeMaster(this._bgmTarget(), 0.4);
    },

    /* v0.8 OPT-08：敌人半血——下一小节起叠高八度合唱层，每 4 小节一击远钟 */
    setPhase2(on) {
      on = !!on;
      if (this.phase2 === on) return;
      this.phase2 = on;
    },

    /** v1.7 R5：切换二阶段配乐变体（按当前敌人选择；未知值回落 default 原版层） */
    setBgmStyle(style) {
      const v = (style === 'eclipse' || style === 'shade' || style === 'tide' || style === 'noct') ? style : 'default';
      this.bgmStyle = v;
      return this.bgmStyle;
    },

    /* v0.8 OPT-11：页面切到后台时挂起音频排程与上下文，回到前台接着放（保留小节进度） */
    pauseAll() {
      if (this._bgmTimer) { clearInterval(this._bgmTimer); this._bgmTimer = null; }
      if (this._ambTimer) { clearInterval(this._ambTimer); this._ambTimer = null; }
      if (this.ctx && this.ctx.state === 'running') { try { this.ctx.suspend(); } catch (e) { /* 忽略 */ } }
    },
    resumeAll() {
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (this.muted) return;
      const now = this.ctx.currentTime;
      if (!this._bgmTimer) {
        this._bgmNext = now + 0.1;
        this._bgmTimer = setInterval(() => this._bgmTick(), 120);
        this._bgmTick();
      }
      if (!this._ambTimer && this._ambGain) {
        this._fadeNode(this._ambGain, this.ambVol, 0.6);
        this._ambTimer = setInterval(() => this._ambTick(), 170);
      }
      if (this.sceneName) this._buildScene();
    },

    _bgmTick() {
      const c = this.ctx;
      if (!c || this.muted) return;
      // 标签页被后台节流、或音频上下文刚被恢复时，排程指针可能已落后：直接拉回当前时间，
      // 避免把一整小节的音符都排在过去（会被 WebAudio 一次性同时触发）
      if (this._bgmNext < c.currentTime) this._bgmNext = c.currentTime + 0.05;
      const barDur = (60 / this.bgmBpm) * 4;
      while (this._bgmNext < c.currentTime + 0.6) {
        this._bgmPlayBar(this._bgmBar, this._bgmNext);
        this._bgmBar = (this._bgmBar + 1) % BGM_BARS.length;
        this._bgmNext += barDur;
      }
    },

    _bgmPlayBar(idx, t) {
      const bar = BGM_BARS[idx];
      const beat = 60 / this.bgmBpm;
      const eighth = beat / 2;
      const barDur = beat * 4;

      // 铺底和声：三角波，慢起慢收，微失谐做出合唱感
      bar.pad.forEach((m, i) => this._pad(this._mtof(m), t, barDur + 1.3, i === 0 ? 0.030 : 0.022));
      // 低音根音：每小节第 1、3 拍
      this._bass(this._mtof(bar.bass), t, 1.25);
      this._bass(this._mtof(bar.bass), t + beat * 2, 1.25);
      // 八音盒琶音：偶数小节上行回落，奇数小节尾部换序
      const seq = idx % 2 === 0 ? [0, 1, 2, 3, 2, 1, 2, 1] : [0, 1, 2, 3, 2, 1, 3, 2];
      seq.forEach((ci, i) => this._bell(this._mtof(bar.arp[ci]), t + i * eighth, 0.42, 0.026));
      // 低血量：叠一层心跳
      if (this.tension) {
        [0, 2].forEach(b => {
          this._thump(t + b * beat, 0.11);
          this._thump(t + b * beat + 0.2, 0.065);
        });
      }
      // v0.8 OPT-08：敌人半血后的二阶段——原版合唱层 + 每 4 小节远钟；v1.7 R5 增加首领/精英专属变体
      if (this.phase2 && (this.bgmStyle === 'eclipse' || this.bgmStyle === 'noct')) {
        // 蚀日变体：高八度下行钟琴 + 双倍战鼓 + 增四度低鸣 + 每 2 小节一击更低的远钟
        [3, 2, 1, 0, 3, 2, 1, 2].forEach((ci, i) => this._bell(this._mtof(bar.arp[ci] + 12), t + i * eighth, 0.34, 0.020));
        this._bass(this._mtof(bar.bass + 6), t, barDur, 0.045);
        for (let b = 0; b < 4; b++) {
          this._warDrum(t + b * beat, b % 2 === 0 ? 0.085 : 0.050);
          this._warDrum(t + b * beat + eighth * 0.5, 0.032);
        }
        if (idx % 2 === 0) this._toll(this._mtof(bar.bass + 19), t, 0.055);
      } else if (this.phase2 && (this.bgmStyle === 'shade' || this.bgmStyle === 'tide')) {
        // 幽影变体：高两个八度的三连音幽灵铃 + 小二度低鸣 + 隔拍战鼓 + 半程幽钟
        for (let i = 0; i < 12; i++) this._bell(this._mtof(bar.arp[i % 4] + 24), t + i * (beat / 3), 0.22, 0.013);
        this._bass(this._mtof(bar.bass + 1), t, barDur, 0.040);
        [0, 2].forEach(b => this._warDrum(t + b * beat, 0.060));
        if (idx % 4 === 2) this._toll(this._mtof(bar.bass + 12), t, 0.040);
      } else if (this.phase2) {
        this._pad(this._mtof(bar.arp[1] + 12), t, barDur + 1.3, 0.016);
        this._pad(this._mtof(bar.arp[2] + 12), t, barDur + 1.3, 0.013);
        this._pad(this._mtof(bar.arp[0] + 12), t + beat * 2, barDur + 1.0, 0.012);
        // v1.4 P1-5：二阶段换曲层——四拍战鼓 + 属音持续低鸣（与原曲同调，听感明显更紧张）
        for (let b = 0; b < 4; b++) this._warDrum(t + b * beat, b % 2 === 0 ? 0.075 : 0.045);
        this._bass(this._mtof(bar.bass + 7), t, barDur, 0.05);
        if (idx % 4 === 0) this._toll(this._mtof(bar.bass + 24), t, 0.05);
      }
    },

    /* v1.4 P1-5：二阶段战鼓（下滑正弦 + 极短噪声包络，模拟鼓皮） */
    _warDrum(t, vol) {
      const c = this.ctx;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      o.connect(g).connect(this._bgmGain);
      o.start(t); o.stop(t + 0.34);
    },

    /* 远钟：非谐波泛音，慢衰减 2.6s（v0.8 OPT-08） */
    _toll(freq, t, vol) {
      const c = this.ctx;
      [[1, 1], [2.0, 0.5], [2.76, 0.3], [4.07, 0.16]].forEach(([mul, amp]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq * mul, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol * amp, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        o.connect(g).connect(this._bgmGain);
        o.start(t); o.stop(t + 2.7);
      });
    },

    _pad(freq, t, dur, vol) {
      const c = this.ctx;
      [-5, 5].forEach(cents => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.value = freq;
        o.detune.value = cents;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol / 2, t + 0.9);
        g.gain.setValueAtTime(vol / 2, t + dur * 0.6);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this._bgmGain);
        o.start(t); o.stop(t + dur + 0.05);
      });
    },

    _bass(freq, t, dur, vol = 0.085) {
      const c = this.ctx;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(vol * 0.45, t + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this._bgmGain);
      o.start(t); o.stop(t + dur + 0.05);
    },

    _bell(freq, t, dur, vol, echo = true) {
      const c = this.ctx;
      [[1, 1], [2, 0.28], [3, 0.08]].forEach(([mul, amp]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq * mul, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol * amp, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this._bgmGain);
        o.start(t); o.stop(t + dur + 0.05);
      });
      if (echo) this._bell(freq, t + 0.3, dur, vol * 0.3, false);   // 简单回声
    },

    _thump(t, vol) {
      const c = this.ctx;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(74, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.14);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(this._bgmGain);
      o.start(t); o.stop(t + 0.26);
    },

    /* ---------- v0.8 OPT-09：环境底噪（地厅风声 + 烛火噼啪） ---------- */
    startAmbient() {
      if (!this.ctx || this.muted || this._ambTimer) return;
      const c = this.ctx;
      if (!this._ambGain) {
        this._ambGain = c.createGain();
        this._ambGain.gain.value = 0;
        this._ambGain.connect(c.destination);
        // 风声：布朗化低频噪声，2 秒循环，低通 380Hz
        const len = Math.floor(c.sampleRate * 2);
        const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
          d[i] = last * 3.5;
        }
        const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.5;
        const wg = c.createGain(); wg.gain.value = 0.11;
        src.connect(lp).connect(wg).connect(this._ambGain);
        src.start();
      }
      this._fadeNode(this._ambGain, this.ambVol, 1.0);
      this._ambTimer = setInterval(() => this._ambTick(), 170);
    },
    stopAmbient(fade = 0.5) {
      if (this._ambTimer) { clearInterval(this._ambTimer); this._ambTimer = null; }
      if (this._ambGain && this.ctx) this._fadeNode(this._ambGain, 0, fade);
    },
    _ambCrackle() {
      const c = this.ctx;
      const dur = 0.01 + Math.random() * 0.035;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'bandpass';
      f.frequency.value = 1100 + Math.random() * 2600; f.Q.value = 1.2;
      const g = c.createGain(); g.gain.value = 0.09 + Math.random() * 0.22;
      src.connect(f).connect(g).connect(this._ambGain);
      src.start();
    },
    _ambTick() {
      if (!this.ctx || this.muted || !this._ambGain) return;
      if (Math.random() < 0.42) this._ambCrackle();
      if (Math.random() < 0.06) this._ambCrackle();   // 偶发连爆
    },

    /* ---------- v2.6：场景化 WebAudio 音景（标题 / 地图 / 战斗 / 篝火 / 首领） ---------- */
    setScene(name) {
      const v = (name === 'title' || name === 'map' || name === 'battle' || name === 'camp' || name === 'boss' || name === 'shore') ? name : '';
      if (v === this.sceneName && (v === '' || this._sceneTimer)) {
        if (this._sceneGain && this.ctx) this._fadeNode(this._sceneGain, (v && !this.muted) ? this.ambVol * 0.16 : 0, 0.25);
        return this.sceneName;
      }
      this.sceneName = v;
      if (!v) { this._fadeScene(0, 0.35); return ''; }
      this._buildScene();
      return this.sceneName;
    },
    _fadeScene(target, dur) {
      if (this._sceneGain && this.ctx) this._fadeNode(this._sceneGain, target, dur);
    },
    _teardownScene() {
      if (this._sceneTimer) { clearInterval(this._sceneTimer); this._sceneTimer = null; }
      this._sceneNodes.forEach((n) => { try { n.stop && n.stop(); } catch (e) { /* 忽略 */ } try { n.disconnect && n.disconnect(); } catch (e2) { /* 忽略 */ } });
      this._sceneNodes = [];
    },
    _buildScene() {
      const name = this.sceneName;
      if (!name || !this.ctx || this.muted) return;
      const c = this.ctx;
      this._teardownScene();
      if (!this._sceneGain) {
        this._sceneGain = c.createGain();
        this._sceneGain.gain.value = 0;
        this._sceneGain.connect(c.destination);
      }
      const g = this._sceneGain;
      this._fadeNode(g, this.ambVol * 0.16, 0.6);
      const add = (node) => { this._sceneNodes.push(node); return node; };
      // 1) 风声：连续低频噪声，按场景调整滤波与音量
      const len = Math.floor(c.sampleRate * 2);
      const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.018 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
      const wind = add(c.createBufferSource()); wind.buffer = buf; wind.loop = true;
      const wf = add(c.createBiquadFilter()); wf.type = 'lowpass';
      wf.frequency.value = name === 'boss' ? 240 : name === 'battle' ? 300 : name === 'shore' ? 760 : name === 'camp' ? 480 : name === 'map' ? 520 : 400;
      wf.Q.value = name === 'shore' ? 0.35 : 0.6;
      const wg = add(c.createGain()); wg.gain.value = name === 'camp' ? 0.55 : name === 'shore' ? 0.72 : 0.8;
      wind.connect(wf).connect(wg).connect(g);
      wind.start();
      // 2) 低音铺底：战斗低鼓层 / 首领压迫层 / 篝火温暖和弦
      const drone = (freq, type, vol) => {
        const o = add(c.createOscillator()), og = add(c.createGain());
        o.type = type; o.frequency.value = freq;
        og.gain.value = vol;
        o.connect(og).connect(g); o.start();
        return og;
      };
      if (name === 'battle') { drone(55, 'sine', 0.18); drone(82.4, 'triangle', 0.05); }
      else if (name === 'boss') { drone(41.2, 'sine', 0.24); drone(43.6, 'sawtooth', 0.032); drone(61.7, 'triangle', 0.06); }
      else if (name === 'camp') { drone(196, 'sine', 0.045); drone(246.9, 'sine', 0.038); drone(293.7, 'sine', 0.032); }
      else if (name === 'shore') { drone(49, 'sine', 0.19); drone(98, 'triangle', 0.042); drone(146.8, 'sine', 0.022); }
      else if (name === 'title') { drone(73.4, 'sine', 0.06); }
      // 3) 偶发颗粒：篝火噼啪 / 火星 / 战斗低频鼓点
      let tick = 0;
      this._sceneTimer = setInterval(() => {
        if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
        tick++;
        const t = this.ctx.currentTime;
        if (name === 'camp' && Math.random() < 0.7) this._sceneNoise(t, 0.03, 0.1, 1500 + Math.random() * 1800, g);
        else if (name === 'shore') {
          if (Math.random() < 0.46) this._sceneNoise(t, 0.36, 0.07, 420 + Math.random() * 320, g);
          if (Math.random() < 0.2) this._sceneNoise(t, 0.03, 0.06, 2200 + Math.random() * 1200, g);
          if (tick % 6 === 0) this._sceneThump(t, 0.08, g);
        }
        else if ((name === 'map' || name === 'title' || name === 'boss') && Math.random() < 0.16) this._sceneNoise(t, 0.05, 0.05, 2200 + Math.random() * 1600, g);
        if (name === 'battle' && tick % 3 === 0) this._sceneThump(t, 0.14, g);
        if (name === 'boss' && tick % 2 === 0) this._sceneThump(t, 0.18, g);
      }, 420);
    },
    _sceneNoise(t, dur, vol, freq, dest) {
      const c = this.ctx;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.1;
      const g = c.createGain(); g.gain.value = vol;
      src.connect(f).connect(g).connect(dest || this._sceneGain);
      src.start(t);
    },
    _sceneThump(t, vol, dest) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(86, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.18);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g).connect(dest || this._sceneGain);
      o.start(t); o.stop(t + 0.3);
    },

    _env(gain, vol, dur, delay) {
      const c = this.ctx, t = c.currentTime + delay;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    },
    tone(freq, dur = 0.18, type = 'sine', vol = 0.06, slide = null, delay = 0) {
      if (!this.ctx || this.muted) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, c.currentTime + delay);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, c.currentTime + delay + dur);
      this._env(g, vol, dur, delay);
      o.connect(g).connect(this._sfxBus());
      o.start(c.currentTime + delay);
      o.stop(c.currentTime + delay + dur + 0.04);
    },
    noise(dur = 0.15, vol = 0.07, freq = 1200, q = 0.9) {
      if (!this.ctx || this.muted) return;
      const c = this.ctx, len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = vol;
      src.connect(f).connect(g).connect(this._sfxBus());
      src.start();
    },
    play() { this.noise(0.13, 0.06, 900, 0.8); this.tone(520, 0.1, 'triangle', 0.035, 780); },
    hit() { this.tone(150, 0.22, 'sawtooth', 0.05, 60); this.noise(0.16, 0.08, 700, 0.7); },
    block() { this.tone(520, 0.2, 'triangle', 0.045); this.tone(784, 0.24, 'sine', 0.03, null, 0.02); },
    buff() { this.tone(440, 0.16, 'sine', 0.04, 880); },
    debuff() { this.tone(300, 0.2, 'sawtooth', 0.035, 170); },
    /* v2.6：新增短音效（全部即时合成，≤0.4s，遵循手势启动、静音与总音量） */
    selectCard() { this.tone(660, 0.06, 'triangle', 0.028, 880); },
    cancel() { this.tone(320, 0.09, 'triangle', 0.03, 220); },
    breakShield() { this.tone(1180, 0.09, 'square', 0.038, 460); this.noise(0.12, 0.06, 2600, 1.4); },
    status() { this.tone(440, 0.1, 'sine', 0.032, 520); this.tone(660, 0.12, 'triangle', 0.022, null, 0.06); },
    collectUnlock() { this.tone(587.33, 0.12, 'triangle', 0.036); this.tone(880, 0.16, 'triangle', 0.032, null, 0.09); this.tone(1174.66, 0.22, 'sine', 0.026, null, 0.18); },
    trialSeal() { this.tone(196, 0.24, 'triangle', 0.036); this.tone(293.66, 0.3, 'triangle', 0.03, null, 0.08); this.noise(0.1, 0.04, 1800, 0.9); },
    themeSwitch() { this.noise(0.18, 0.045, 1200, 0.7); this.tone(392, 0.14, 'triangle', 0.03, 523.25); },
    draw() { this.noise(0.06, 0.03, 2200, 1.2); },
    turn() { this.tone(392, 0.12, 'triangle', 0.035); this.tone(523, 0.16, 'triangle', 0.035, null, 0.12); },
    /* v2.4：抽牌 / 弃牌 / 洗牌 / 暴击 / 破甲 / 击杀 短音效联动（全部即时合成，≤0.45s） */
    discard() { this.noise(0.07, 0.035, 1300, 0.9); this.tone(240, 0.08, 'triangle', 0.024, 160); },
    shuffle() { this.noise(0.24, 0.04, 1200, 0.7); this.noise(0.2, 0.05, 1800, 1.1); },
    crit() { this.tone(120, 0.26, 'sawtooth', 0.06, 48); this.noise(0.15, 0.085, 1000, 0.9); this.tone(920, 0.12, 'square', 0.021, 1480, 0.01); },
    breakArmor() { this.tone(1250, 0.08, 'square', 0.042, 420); this.noise(0.14, 0.08, 3000, 1.6); },
    kill() { this.tone(98, 0.42, 'sawtooth', 0.055, 40); this.noise(0.32, 0.06, 520, 0.6); this.tone(392, 0.24, 'triangle', 0.03, 196, 0.05); },
    /* v0.9：新机制音效 */
    burn() { this.noise(0.22, 0.05, 1600, 0.6); this.tone(220, 0.25, 'sawtooth', 0.028, 130); },
    thorns() { this.tone(880, 0.07, 'square', 0.028, 420); this.noise(0.05, 0.045, 3200, 1.4); },
    heal() { this.tone(523.25, 0.18, 'sine', 0.035); this.tone(659.25, 0.22, 'sine', 0.032, null, 0.09); this.tone(783.99, 0.3, 'sine', 0.03, null, 0.18); },
    exhaust() { this.noise(0.2, 0.05, 500, 0.5); this.tone(180, 0.2, 'triangle', 0.03, 90); },
    reward() { this.tone(587.33, 0.16, 'triangle', 0.04); this.tone(880, 0.22, 'triangle', 0.035, null, 0.1); },
    enrage() { this.tone(110, 0.5, 'sawtooth', 0.06, 55); this.noise(0.35, 0.07, 420, 0.5); this.tone(330, 0.32, 'square', 0.026, 660, 0.08); },
    /* v1.1：商店金币 / 篝火 */
    coin() { this.tone(987.77, 0.09, 'triangle', 0.042); this.tone(1318.51, 0.16, 'triangle', 0.036, null, 0.07); },
    campfire() { this.noise(0.45, 0.03, 620, 0.45); this.tone(196, 0.5, 'sine', 0.028, 246); this.tone(392, 0.24, 'triangle', 0.022, null, 0.12); },
    /* v0.8 OPT-08：胜负短乐句（上行 D 大调琶音收尾 / 下行 D 小调沉落） */
    win() {
      [[587.33, 0], [739.99, 0.14], [880, 0.28], [1174.66, 0.42], [1479.98, 0.6]].forEach(([f, d], i) => {
        this.tone(f, i === 4 ? 0.9 : 0.28, 'triangle', 0.05, null, d);
      });
      [[293.66, 0.42], [440, 0.42]].forEach(([f, d]) => this.tone(f, 1.15, 'sine', 0.035, null, d));
    },
    /* v3.0：灼痕 / 引爆 / 余烬护盾 / 阶段转场 / 结局题字（全部 WebAudio 即时合成，无外部音频） */
    scorch() { this.noise(0.18, 0.05, 1900, 0.7); this.tone(520, 0.16, 'triangle', 0.03, 360); },
    detonate() { this.noise(0.24, 0.08, 820, 0.55); this.tone(168, 0.3, 'sawtooth', 0.052, 62); this.tone(740, 0.14, 'square', 0.022, 1280, 0.02); },
    emberShield() { this.tone(392, 0.18, 'triangle', 0.036, 587.33); this.noise(0.11, 0.035, 2600, 1.3); },
    phaseShift() { this.tone(82.4, 0.6, 'sawtooth', 0.055, 41.2); this.tone(277.18, 0.34, 'square', 0.025, 415.3, 0.08); this.noise(0.4, 0.06, 360, 0.5); },
    endingBell() { this.tone(146.83, 0.9, 'sine', 0.05); this.tone(293.66, 0.75, 'triangle', 0.032, null, 0.16); this.tone(440, 0.95, 'sine', 0.024, null, 0.32); },
    lose() {
      [[440, 0], [392, 0.2], [349.23, 0.4], [293.66, 0.62], [220, 0.92]].forEach(([f, d], i) => {
        this.tone(f, i === 4 ? 1.3 : 0.42, 'sawtooth', 0.04, null, d);
      });
      this.tone(110, 1.5, 'sine', 0.05, null, 0.92);
    }
  };

  root.BattleAudio = { Sound: Sound, BGM_BARS: BGM_BARS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
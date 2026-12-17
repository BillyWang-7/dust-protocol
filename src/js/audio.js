/* ============================================================
   DUST PROTOCOL — procedural WebAudio sound system
   ============================================================ */
const Sound = {
  ctx: null,
  master: null,
  comp: null,
  noiseBuf: null,
  ambientOn: false,
  ready: false,

  init() {
    if (this.ctx) { this.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.knee.value = 22;
      this.comp.ratio.value = 7;
      this.comp.attack.value = 0.003;
      this.comp.release.value = 0.22;
      this.master = this.ctx.createGain();
      this.master.gain.value = G.volume * 0.9;
      this.master.connect(this.comp);
      this.comp.connect(this.ctx.destination);
      // white noise buffer
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.ready = true;
      this.startAmbient();
    } catch (e) {
      console.warn('Audio init failed', e);
    }
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  setVolume(v) {
    G.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.04);
  },

  startAmbient() {
    if (this.ambientOn || !this.ctx) return;
    this.ambientOn = true;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      lp.Q.value = 0.4;
      const g = this.ctx.createGain();
      g.gain.value = 0.022;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoG = this.ctx.createGain();
      lfoG.gain.value = 0.011;
      lfo.connect(lfoG);
      lfoG.connect(g.gain);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start(0);
      lfo.start(0);
    } catch (e) { /* ignore */ }
  },

  /* ---------- low-level helpers ---------- */
  _noise(opt) {
    if (!this.ready) return;
    const c = this.ctx, t0 = c.currentTime + (opt.delay || 0);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = opt.rate || 1;
    const f = c.createBiquadFilter();
    f.type = opt.type || 'bandpass';
    f.frequency.setValueAtTime(opt.freq || 1000, t0);
    if (opt.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, opt.freqEnd), t0 + (opt.dur || 0.2));
    f.Q.value = opt.q === undefined ? 0.8 : opt.q;
    const g = c.createGain();
    const vol = Math.max(0.0002, (opt.vol === undefined ? 0.3 : opt.vol));
    const dur = opt.dur || 0.2, atk = opt.attack || 0.002;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g);
    if (opt.pan) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(opt.pan, -1, 1);
      g.connect(p); p.connect(this.master);
    } else g.connect(this.master);
    src.start(t0, Math.random() * 1.2);
    src.stop(t0 + dur + 0.05);
  },

  _tone(opt) {
    if (!this.ready) return;
    const c = this.ctx, t0 = c.currentTime + (opt.delay || 0);
    const o = c.createOscillator();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(opt.freq || 200, t0);
    if (opt.freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(10, opt.freqEnd), t0 + (opt.dur || 0.2));
    const g = c.createGain();
    const vol = Math.max(0.0002, opt.vol === undefined ? 0.25 : opt.vol);
    const dur = opt.dur || 0.2, atk = opt.attack || 0.003;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    if (opt.pan) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(opt.pan, -1, 1);
      g.connect(p); p.connect(this.master);
    } else g.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  },

  _click(freq, vol, dur, delay, type) {
    this._tone({ type: type || 'square', freq: freq, freqEnd: freq * 0.55, dur: dur || 0.035, vol: vol || 0.12, delay: delay || 0 });
  },

  /* ---------- weapons ---------- */
  gun(id, vol = 1, pan = 0) {
    if (!this.ready || vol <= 0.01) return;
    const v = vol;
    switch (id) {
      case 'usp':
        this._noise({ type: 'bandpass', freq: 2100, q: 0.9, vol: 0.34 * v, dur: 0.085, pan });
        this._noise({ type: 'lowpass', freq: 700, vol: 0.16 * v, dur: 0.12, pan });
        this._tone({ type: 'sine', freq: 190, freqEnd: 75, dur: 0.08, vol: 0.22 * v, pan });
        this._noise({ type: 'lowpass', freq: 900, vol: 0.05 * v, dur: 0.2, delay: 0.03, pan });
        break;
      case 'p250':
      case 'glock':
      case 'fiveseven':
        this._noise({ type: 'highpass', freq: 850, vol: 0.44 * v, dur: 0.1, pan });
        this._noise({ type: 'bandpass', freq: 1900, vol: 0.26 * v, dur: 0.08, pan });
        this._tone({ type: 'sine', freq: 175, freqEnd: 58, dur: 0.11, vol: 0.3 * v, pan });
        this._noise({ type: 'lowpass', freq: 650, vol: 0.1 * v, dur: 0.26, delay: 0.035, pan });
        break;
      case 'deagle':
        this._noise({ type: 'highpass', freq: 520, vol: 0.66 * v, dur: 0.18, pan });
        this._noise({ type: 'bandpass', freq: 2100, q: 0.7, vol: 0.42 * v, dur: 0.12, pan });
        this._tone({ type: 'sine', freq: 150, freqEnd: 40, dur: 0.22, vol: 0.58 * v, pan });
        this._noise({ type: 'lowpass', freq: 480, vol: 0.24 * v, dur: 0.45, delay: 0.05, pan });
        break;
      case 'mp9':
        this._noise({ type: 'bandpass', freq: 1750, q: 0.8, vol: 0.42 * v, dur: 0.065, pan });
        this._noise({ type: 'highpass', freq: 2600, vol: 0.2 * v, dur: 0.05, pan });
        this._tone({ type: 'sine', freq: 185, freqEnd: 72, dur: 0.07, vol: 0.27 * v, pan });
        this._noise({ type: 'lowpass', freq: 700, vol: 0.07 * v, dur: 0.16, delay: 0.025, pan });
        break;
      case 'famas':
      case 'm4a4':
      case 'aug':
        this._noise({ type: 'highpass', freq: 620, vol: 0.55 * v, dur: 0.1, pan });
        this._noise({ type: 'bandpass', freq: 2600, q: 0.7, vol: 0.32 * v, dur: 0.065, pan });
        this._tone({ type: 'sine', freq: 165, freqEnd: 48, dur: 0.1, vol: 0.4 * v, pan });
        this._noise({ type: 'lowpass', freq: 560, vol: 0.16 * v, dur: 0.3, delay: 0.04, pan });
        break;
      case 'ak47':
      case 'galil':
        this._noise({ type: 'highpass', freq: 450, vol: 0.62 * v, dur: 0.12, pan });
        this._noise({ type: 'bandpass', freq: 1900, q: 0.7, vol: 0.38 * v, dur: 0.08, pan });
        this._tone({ type: 'sine', freq: 135, freqEnd: 40, dur: 0.13, vol: 0.48 * v, pan });
        this._noise({ type: 'lowpass', freq: 480, vol: 0.2 * v, dur: 0.38, delay: 0.045, pan });
        break;
      case 'awp':
        this._noise({ type: 'highpass', freq: 320, vol: 0.85 * v, dur: 0.26, pan });
        this._noise({ type: 'bandpass', freq: 1700, q: 0.6, vol: 0.55 * v, dur: 0.2, pan });
        this._tone({ type: 'sine', freq: 100, freqEnd: 28, dur: 0.38, vol: 0.8 * v, pan });
        this._noise({ type: 'lowpass', freq: 430, vol: 0.3 * v, dur: 0.85, delay: 0.07, pan });
        this._noise({ type: 'lowpass', freq: 300, vol: 0.13 * v, dur: 0.6, delay: 0.24, pan });
        break;
      case 'mp5sd':
        this._noise({ type: 'bandpass', freq: 1400, q: 0.8, vol: 0.3 * v, dur: 0.08, pan });
        this._noise({ type: 'lowpass', freq: 520, vol: 0.2 * v, dur: 0.11, pan });
        this._tone({ type: 'sine', freq: 155, freqEnd: 62, dur: 0.08, vol: 0.2 * v, pan });
        this._noise({ type: 'lowpass', freq: 700, vol: 0.045 * v, dur: 0.2, delay: 0.03, pan });
        break;
      case 'ump45':
        this._noise({ type: 'highpass', freq: 620, vol: 0.45 * v, dur: 0.1, pan });
        this._noise({ type: 'bandpass', freq: 1500, q: 0.8, vol: 0.25 * v, dur: 0.07, pan });
        this._tone({ type: 'sine', freq: 145, freqEnd: 52, dur: 0.11, vol: 0.38 * v, pan });
        this._noise({ type: 'lowpass', freq: 520, vol: 0.12 * v, dur: 0.25, delay: 0.035, pan });
        break;
      case 'p90':
      case 'mac10':
        this._noise({ type: 'bandpass', freq: 2000, q: 0.8, vol: 0.36 * v, dur: 0.06, pan });
        this._noise({ type: 'highpass', freq: 2900, vol: 0.16 * v, dur: 0.045, pan });
        this._tone({ type: 'sine', freq: 200, freqEnd: 80, dur: 0.06, vol: 0.24 * v, pan });
        this._noise({ type: 'lowpass', freq: 720, vol: 0.055 * v, dur: 0.14, delay: 0.022, pan });
        break;
      case 'm4a1s':
        this._noise({ type: 'bandpass', freq: 1700, q: 0.7, vol: 0.38 * v, dur: 0.085, pan });
        this._noise({ type: 'lowpass', freq: 560, vol: 0.22 * v, dur: 0.1, pan });
        this._tone({ type: 'sine', freq: 160, freqEnd: 55, dur: 0.09, vol: 0.28 * v, pan });
        this._noise({ type: 'lowpass', freq: 620, vol: 0.07 * v, dur: 0.24, delay: 0.035, pan });
        break;
      case 'ssg08':
        this._noise({ type: 'highpass', freq: 520, vol: 0.66 * v, dur: 0.17, pan });
        this._noise({ type: 'bandpass', freq: 2300, q: 0.7, vol: 0.38 * v, dur: 0.1, pan });
        this._tone({ type: 'sine', freq: 130, freqEnd: 40, dur: 0.24, vol: 0.58 * v, pan });
        this._noise({ type: 'lowpass', freq: 500, vol: 0.22 * v, dur: 0.55, delay: 0.06, pan });
        break;
      case 'mag7':
        this._noise({ type: 'lowpass', freq: 950, freqEnd: 180, vol: 0.8 * v, dur: 0.26, pan });
        this._noise({ type: 'highpass', freq: 480, vol: 0.5 * v, dur: 0.16, pan });
        this._tone({ type: 'sine', freq: 110, freqEnd: 34, dur: 0.26, vol: 0.7 * v, pan });
        this._noise({ type: 'lowpass', freq: 420, vol: 0.24 * v, dur: 0.5, delay: 0.06, pan });
        break;
      default:
        this._noise({ type: 'highpass', freq: 700, vol: 0.4 * v, dur: 0.09, pan });
        this._tone({ type: 'sine', freq: 170, freqEnd: 55, dur: 0.09, vol: 0.3 * v, pan });
    }
  },

  knifeSwing() {
    this._noise({ type: 'bandpass', freq: 520, freqEnd: 2300, q: 1.2, vol: 0.24, dur: 0.16 });
  },
  knifeHit() {
    this._noise({ type: 'lowpass', freq: 420, vol: 0.5, dur: 0.1 });
    this._tone({ type: 'sine', freq: 130, freqEnd: 55, dur: 0.12, vol: 0.35 });
  },
  dry() { this._click(980, 0.12, 0.03); },
  reload(stage) {
    if (stage === 'out') { this._click(230, 0.16, 0.045); this._noise({ type: 'bandpass', freq: 900, vol: 0.12, dur: 0.07, delay: 0.03 }); }
    else if (stage === 'in') { this._click(320, 0.2, 0.05); this._noise({ type: 'bandpass', freq: 1300, vol: 0.14, dur: 0.06, delay: 0.02 }); }
    else { this._click(420, 0.18, 0.04); this._click(610, 0.12, 0.04, 0.07); this._noise({ type: 'bandpass', freq: 1700, vol: 0.12, dur: 0.07, delay: 0.05 }); }
  },
  switchWeapon() {
    this._noise({ type: 'bandpass', freq: 1500, vol: 0.1, dur: 0.07 });
    this._click(360, 0.1, 0.035, 0.04);
  },
  step(vol = 1) {
    const f = 220 + Math.random() * 130;
    this._noise({ type: 'lowpass', freq: f, vol: 0.14 * vol, dur: 0.085 });
    this._tone({ type: 'sine', freq: 72 + Math.random() * 12, freqEnd: 42, dur: 0.07, vol: 0.1 * vol });
  },
  land(vol = 1) {
    this._noise({ type: 'lowpass', freq: 190, vol: 0.32 * vol, dur: 0.13 });
    this._tone({ type: 'sine', freq: 80, freqEnd: 38, dur: 0.12, vol: 0.22 * vol });
  },
  jump() { this._noise({ type: 'bandpass', freq: 700, vol: 0.08, dur: 0.08 }); },
  hit(head, kill) {
    if (kill) {
      this._tone({ type: 'triangle', freq: 880, freqEnd: 620, dur: 0.09, vol: 0.2 });
      this._tone({ type: 'triangle', freq: 1320, dur: 0.1, vol: 0.14, delay: 0.05 });
    } else if (head) {
      this._tone({ type: 'triangle', freq: 1550, freqEnd: 1200, dur: 0.07, vol: 0.18 });
      this._tone({ type: 'sine', freq: 2300, dur: 0.05, vol: 0.08 });
    } else {
      this._tone({ type: 'square', freq: 760, freqEnd: 520, dur: 0.04, vol: 0.09 });
    }
  },
  hurt() {
    this._noise({ type: 'bandpass', freq: 480, q: 0.7, vol: 0.34, dur: 0.16 });
    this._tone({ type: 'sine', freq: 100, freqEnd: 50, dur: 0.16, vol: 0.3 });
  },
  bulletImpact(vol = 0.15) {
    this._noise({ type: 'bandpass', freq: 1400 + Math.random() * 600, vol: 0.12 * vol, dur: 0.05 });
  },
  beep(freq = 1650, dur = 0.07, vol = 0.16) {
    this._tone({ type: 'square', freq, dur, vol });
    this._tone({ type: 'sine', freq: freq * 1.5, dur: dur * 0.6, vol: vol * 0.4 });
  },
  plantTick() {
    this._click(820, 0.12, 0.03);
    this._noise({ type: 'bandpass', freq: 1800, vol: 0.08, dur: 0.04, delay: 0.02 });
  },
  defuseTick() {
    this._click(560, 0.11, 0.028);
    this._click(760, 0.07, 0.025, 0.05);
  },
  bombPlanted() {
    this._tone({ type: 'sawtooth', freq: 520, freqEnd: 390, dur: 0.22, vol: 0.14 });
    this._tone({ type: 'sawtooth', freq: 390, freqEnd: 260, dur: 0.28, vol: 0.14, delay: 0.2 });
    this._tone({ type: 'square', freq: 1300, dur: 0.08, vol: 0.1, delay: 0.5 });
    this._tone({ type: 'square', freq: 1300, dur: 0.08, vol: 0.1, delay: 0.66 });
  },
  explosion(vol = 1, pan = 0) {
    const v = vol;
    this._noise({ type: 'lowpass', freq: 700, freqEnd: 90, vol: 0.95 * v, dur: 1.5, pan });
    this._noise({ type: 'highpass', freq: 1500, vol: 0.5 * v, dur: 0.28, pan });
    this._tone({ type: 'sine', freq: 78, freqEnd: 22, dur: 1.15, vol: 0.9 * v, pan });
    this._noise({ type: 'lowpass', freq: 300, vol: 0.35 * v, dur: 2.2, delay: 0.12, pan });
  },
  flashRing() {
    this._tone({ type: 'sine', freq: 3300, freqEnd: 3000, dur: 2.2, vol: 0.11, attack: 0.03 });
    this._noise({ type: 'highpass', freq: 2500, vol: 0.3, dur: 0.2 });
  },
  grenadeBounce(vol = 0.15) {
    this._click(520, 0.06 * vol * 3, 0.04);
    this._noise({ type: 'bandpass', freq: 900, vol: 0.08 * vol * 3, dur: 0.05 });
  },
  whoosh() {
    this._noise({ type: 'bandpass', freq: 380, freqEnd: 1300, q: 1.1, vol: 0.22, dur: 0.22 });
  },
  pinPull() { this._tone({ type: 'triangle', freq: 1900, freqEnd: 1500, dur: 0.08, vol: 0.1 }); },
  scope(on) {
    this._click(on ? 480 : 360, 0.1, 0.03);
    this._noise({ type: 'bandpass', freq: 1200, vol: 0.05, dur: 0.06 });
  },
  roundStart() {
    this._tone({ type: 'square', freq: 880, dur: 0.07, vol: 0.1 });
    this._tone({ type: 'square', freq: 1175, dur: 0.09, vol: 0.1, delay: 0.1 });
  },
  roundWin() {
    [523, 659, 784, 1047].forEach((f, i) => this._tone({ type: 'triangle', freq: f, dur: 0.3, vol: 0.16, delay: i * 0.11 }));
  },
  roundLose() {
    [392, 330, 262, 196].forEach((f, i) => this._tone({ type: 'triangle', freq: f, freqEnd: f * 0.94, dur: 0.32, vol: 0.15, delay: i * 0.13 }));
  },
  matchWin() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone({ type: 'triangle', freq: f, dur: 0.4, vol: 0.17, delay: i * 0.12 }));
    [262, 392].forEach((f, i) => this._tone({ type: 'sine', freq: f, dur: 0.8, vol: 0.14, delay: 0.1 + i * 0.1 }));
  },
  matchLose() {
    [330, 294, 247, 196].forEach((f, i) => this._tone({ type: 'triangle', freq: f, freqEnd: f * 0.9, dur: 0.45, vol: 0.15, delay: i * 0.16 }));
  },
  buy() {
    this._click(640, 0.12, 0.035);
    this._tone({ type: 'triangle', freq: 1250, dur: 0.09, vol: 0.11, delay: 0.04 });
    this._tone({ type: 'triangle', freq: 1650, dur: 0.11, vol: 0.1, delay: 0.1 });
  },
  error() {
    this._tone({ type: 'square', freq: 150, freqEnd: 110, dur: 0.13, vol: 0.1 });
  }
};

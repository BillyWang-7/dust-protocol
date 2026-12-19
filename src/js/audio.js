/* ============================================================
   DUST PROTOCOL — offline procedural audio, bus mix and cues
   ============================================================ */
const Sound = {
  ctx: null,
  master: null,
  comp: null,
  noiseBuf: null,
  ambientOn: false,
  ready: false,
  buses: null,
  voices: 0,
  _allowed: { world: 42, detail: 32, feedback: 54, objective: 60, ui: 56 },
  _gates: Object.create(null),
  _resumePending: null,
  _duckUntil: 0,
  _levels: { world: 0.65, detail: 0.70, feedback: 0.78, objective: 0.82, ui: 0.66 },
  _gunProfiles: {
    // crack (Hz/level), body (Hz/level), initial length, quiet tail, mechanical character
    usp:       [2350, 0.24, 178, 0.19, 0.049, 0.040, 0.40],
    p250:      [2900, 0.39, 157, 0.27, 0.058, 0.070, 0.49],
    glock:     [3100, 0.32, 184, 0.23, 0.051, 0.064, 0.52],
    fiveseven: [3650, 0.34, 211, 0.22, 0.047, 0.066, 0.51],
    deagle:    [1900, 0.52, 116, 0.42, 0.091, 0.098, 0.67],
    mp9:       [3450, 0.31, 188, 0.21, 0.039, 0.056, 0.50],
    mp5sd:     [2060, 0.21, 143, 0.22, 0.042, 0.038, 0.43],
    ump45:     [2440, 0.34, 132, 0.32, 0.055, 0.073, 0.56],
    p90:       [3840, 0.29, 180, 0.18, 0.035, 0.048, 0.46],
    mac10:     [3250, 0.36, 160, 0.27, 0.042, 0.052, 0.50],
    famas:     [2700, 0.44, 139, 0.29, 0.055, 0.075, 0.59],
    m4a4:      [2850, 0.45, 150, 0.32, 0.065, 0.082, 0.62],
    m4a1s:     [2170, 0.26, 146, 0.29, 0.050, 0.048, 0.48],
    aug:       [2520, 0.43, 136, 0.31, 0.062, 0.080, 0.62],
    ak47:      [2120, 0.48, 120, 0.39, 0.072, 0.089, 0.68],
    galil:     [2390, 0.46, 127, 0.34, 0.067, 0.086, 0.64],
    awp:       [1620, 0.65,  84, 0.52, 0.125, 0.160, 0.86],
    ssg08:     [2310, 0.55, 105, 0.41, 0.098, 0.128, 0.74],
    mag7:      [1500, 0.63,  97, 0.46, 0.112, 0.127, 0.78],
  },

  init() {
    if (this.ctx) { this.resume(); return; }
    let context;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      context = new AudioCtor();
      this.ctx = context;
      this._bindMix(context);
      this.ready = true;
      this.startAmbient();
      this.resume();
    } catch (error) {
      this.ready = false;
      this.ctx = null; this.master = null; this.buses = null;
      if (context && typeof context.close === 'function') {
        try { context.close().catch(() => {}); } catch (_) { /* no audio is still playable */ }
      }
      console.warn('Audio init failed', error);
    }
  },

  _bindMix(c) {
    this.voices = 0;
    this._gates = Object.create(null);
    this._duckUntil = 0;
    this.ambientOn = false;
    this.master = c.createGain();
    this.master.gain.value = this._unit(G.volume, 0.7) * 0.92;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -13;
    this.comp.knee.value = 9;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.13;
    const safety = c.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; ++i) {
      const x = 2 * i / (curve.length - 1) - 1, abs = Math.abs(x);
      // Linear at normal game levels, rolls off extreme overlap instead of reaching 0 dBFS.
      curve[i] = abs <= 0.66 ? x : Math.sign(x) * (0.66 + 0.22 * Math.tanh((abs - 0.66) / 0.22));
    }
    safety.curve = curve;  // no oversampling required for a mostly inactive safety stage
    this.master.connect(this.comp);
    this.comp.connect(safety);
    safety.connect(c.destination);
    this.buses = Object.create(null);
    for (const name of Object.keys(this._levels)) {
      const bus = c.createGain();
      bus.gain.value = this._levels[name];
      bus.connect(this.master);
      this.buses[name] = bus;
    }
    const ambient = c.createGain();
    ambient.gain.value = 0.27;
    ambient.connect(this.master);
    this.buses.ambient = ambient;
    // Fixed seed means testing and reloads use the same noise textures.
    const length = Math.floor(c.sampleRate * 3.5);
    this.noiseBuf = c.createBuffer(1, length, c.sampleRate);
    let rng = 0x5f3759df;
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
      data[i] = (rng >>> 0) / 0x80000000 - 1;
    }
  },

  resume() {
    const c = this.ctx;
    if (!c || typeof c.resume !== 'function' || c.state === 'running' || c.state === 'closed' || this._resumePending) return;
    try {
      this._resumePending = Promise.resolve(c.resume()).catch(() => {}).finally(() => { this._resumePending = null; });
    } catch (_) { this._resumePending = null; }
  },

  setVolume(v) {
    const safe = this._unit(v, this._unit(G.volume, 0.7));
    G.volume = safe;
    if (!this.master) return;
    const param = this.master.gain, now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    // Give zero a real zero endpoint; exponential smoothing alone never reaches silence.
    if (safe === 0) param.setValueAtTime(0, now);
    else param.setTargetAtTime(safe * 0.92, now, 0.014);
  },

  startAmbient() {
    const c = this.ctx;
    if (this.ambientOn || !c || !this.noiseBuf) return;
    const src = c.createBufferSource(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
    const lfo = c.createOscillator(), depth = c.createGain();
    src.buffer = this.noiseBuf; src.loop = true;
    hp.type = 'highpass'; hp.frequency.value = 78; hp.Q.value = 0.4;
    lp.type = 'lowpass'; lp.frequency.value = 405; lp.Q.value = 0.45;
    g.gain.value = 0.027;
    lfo.frequency.value = 0.12; depth.gain.value = 0.009;
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.buses.ambient);
    lfo.connect(depth); depth.connect(g.gain);
    src.start(); lfo.start();
    this.ambientOn = true;
  },

  _unit(x, fallback = 1) { return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : fallback; },
  _time(x, fallback, max = 3) { return Number.isFinite(x) ? Math.min(max, Math.max(0, x)) : fallback; },
  _freq(x, fallback) { return Math.min(this.ctx.sampleRate * 0.47, Math.max(20, Number.isFinite(x) ? x : fallback)); },

  _playing() {
    const c = this.ctx;
    return this.ready && c && (c.state === 'running' || typeof c.startRendering === 'function') && G.volume > 0;
  },

  _gate(id, seconds) {
    if (!this._playing()) return false;
    const now = this.ctx.currentTime;
    if (now < (this._gates[id] || 0)) return false;
    this._gates[id] = now + seconds;
    return true;
  },

  _duck(strength, seconds) {
    if (!this._playing()) return;
    const now = this.ctx.currentTime, until = now + seconds;
    if (until <= this._duckUntil) return;
    this._duckUntil = until;
    const g = this.buses.world.gain;
    if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now);
    else { const value = g.value; g.cancelScheduledValues(now); g.setValueAtTime(value, now); }
    g.setTargetAtTime(this._levels.world * strength, now, 0.012);
    g.setTargetAtTime(this._levels.world, until, 0.11);
  },

  _voice(opt, isNoise) {
    if (!this._playing()) return;
    const c = this.ctx, bus = Object.hasOwn(this.buses, opt.bus) ? opt.bus : 'world';
    if (this.voices >= (this._allowed[bus] || 36)) return;
    const level = this._unit(opt.vol, isNoise ? 0.3 : 0.25);
    if (level <= 0.001) return;
    const t = c.currentTime + this._time(opt.delay, 0), duration = Math.max(0.009, this._time(opt.dur, 0.15));
    const attack = Math.max(0.001, this._time(opt.attack, isNoise ? 0.002 : 0.004, duration * 0.65));
    const source = isNoise ? c.createBufferSource() : c.createOscillator();
    const gain = c.createGain();
    const nodes = [source, gain];
    let output = source;
    if (isNoise) {
      source.buffer = this.noiseBuf; source.loop = true;
      source.playbackRate.value = Number.isFinite(opt.rate) ? Math.min(2, Math.max(0.3, opt.rate)) : 1;
      const filter = c.createBiquadFilter();
      filter.type = opt.type || 'bandpass';
      filter.Q.value = Number.isFinite(opt.q) ? Math.max(0.1, opt.q) : 0.8;
      filter.frequency.setValueAtTime(this._freq(opt.freq, 1200), t);
      if (opt.freqEnd) filter.frequency.exponentialRampToValueAtTime(this._freq(opt.freqEnd, 600), t + duration);
      source.connect(filter); nodes.push(filter); output = filter;
    } else {
      source.type = opt.type || 'sine';
      source.frequency.setValueAtTime(this._freq(opt.freq, 250), t);
      if (opt.freqEnd) source.frequency.exponentialRampToValueAtTime(this._freq(opt.freqEnd, 125), t + duration);
    }
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.00015, t + duration * 0.96);
    gain.gain.linearRampToValueAtTime(0, t + duration);
    output.connect(gain);
    const stereo = Number.isFinite(opt.pan) ? Math.max(-1, Math.min(1, opt.pan)) : 0;
    if (stereo !== 0 && typeof c.createStereoPanner === 'function') {
      const pan = c.createStereoPanner(); pan.pan.value = stereo;
      gain.connect(pan); nodes.push(pan); output = pan;
    } else output = gain;
    output.connect(this.buses[bus]);
    this.voices++;
    source.onended = () => {
      this.voices = Math.max(0, this.voices - 1);
      for (const node of nodes) node.disconnect();
    };
    if (isNoise) source.start(t, Math.random() * (this.noiseBuf.duration * 0.9));
    else source.start(t);
    source.stop(t + duration + 0.012);
  },

  _noise(opt) { this._voice(opt, true); },
  _tone(opt) { this._voice(opt, false); },

  _click(freq, vol = 0.12, dur = 0.035, delay = 0, type = 'triangle', bus = 'detail', pan = 0) {
    this._tone({ type, freq, freqEnd: freq * 0.65, dur, vol, delay, bus, pan });
  },

  gun(id, vol = 1, pan = 0) {
    const v = this._unit(vol, 1);
    if (!this._playing() || v < 0.025) return;
    const [freq, sharp, body, bodyLevel, dur, tail, weight] = this._gunProfiles[id] || this._gunProfiles.p250;
    const front = Math.min(1, 0.31 + v * 0.69), pitch = 0.96 + 0.08 * Math.random();
    this._noise({ freq: freq * pitch * front, freqEnd: freq * 0.42, q: 0.55, vol: sharp * v, dur, pan });
    this._tone({ freq: body * pitch, freqEnd: Math.max(31, body * 0.43), vol: bodyLevel * v, dur: dur * 1.22, pan });
    if (v > 0.22) this._noise({ type: 'lowpass', freq: 650 + 420 * weight, freqEnd: 220, q: 0.55,
      vol: tail * v, dur: dur + 0.11 + weight * 0.11, delay: 0.022, pan });
    if (v > 0.73 && this.voices < 36) this._click(1120 + 840 * weight, 0.045 * v, 0.026, 0.018, 'triangle', 'world', pan);
  },

  knifeSwing() {
    this._noise({ freq: 420, freqEnd: 1610, q: 0.72, vol: 0.23, dur: 0.13, bus: 'detail' });
  },
  knifeHit() {
    this._noise({ type: 'lowpass', freq: 490, q: 0.53, vol: 0.30, dur: 0.081 });
    this._tone({ freq: 151, freqEnd: 65, dur: 0.10, vol: 0.22 });
  },
  dry() {
    if (this._gate('dry', 0.13)) this._click(1210, 0.115, 0.026, 0, 'triangle', 'detail');
  },
  reload(stage) {
    const variants = { out: [381, 1420, 0.070], in: [525, 1930, 0.055], bolt: [710, 2360, 0.085] };
    const [f, fm, duration] = variants[stage] || variants.bolt;
    this._click(f, 0.15, 0.031, 0, 'triangle', 'detail');
    this._noise({ freq: fm, freqEnd: fm * 0.55, q: 1.32, vol: 0.105, dur: duration, delay: 0.009, bus: 'detail' });
    if (stage === 'bolt') this._click(983, 0.105, 0.033, 0.042, 'triangle', 'detail');
  },
  switchWeapon() {
    this._noise({ freq: 1370, freqEnd: 690, vol: 0.135, dur: 0.085, bus: 'detail' });
    this._click(487, 0.068, 0.034, 0.035);
  },
  step(vol = 1, pan = 0) {
    const v = this._unit(vol, 1), f = 245 + Math.random() * 120;
    if (v <= 0.015) return;
    // Two short transients: weight in the heel, definition in the trailing grit.
    this._noise({ type: 'lowpass', freq: f, freqEnd: f * 0.68, q: 0.48, vol: 0.38 * v, dur: 0.073, pan, bus: 'detail' });
    this._noise({ freq: 1170 + 460 * Math.random(), freqEnd: 650, q: 0.58, vol: 0.20 * v, dur: 0.062, delay: 0.008, pan, bus: 'detail' });
    this._tone({ freq: 105, freqEnd: 49, vol: 0.12 * v, dur: 0.055, pan, bus: 'detail' });
  },
  land(vol = 1, pan = 0) {
    const v = this._unit(vol, 1);
    this._noise({ type: 'lowpass', freq: 470, freqEnd: 130, q: 0.55, vol: 0.35 * v, dur: 0.14, pan, bus: 'detail' });
    this._tone({ freq: 117, freqEnd: 47, dur: 0.115, vol: 0.24 * v, pan, bus: 'detail' });
  },
  jump() { this._noise({ freq: 850, freqEnd: 430, q: 0.8, vol: 0.07, dur: 0.065, bus: 'detail' }); },
  hit(head, kill) {
    // Preserve single-shot response; tiny gate avoids rendering a stack of duplicate multihit cues.
    if (!kill && !head && !this._gate('body-hit', 0.040)) return;
    const bus = 'feedback';
    if (kill) {
      this._duck(0.73, 0.09);
      this._tone({ type: 'triangle', freq: 620, freqEnd: 520, dur: 0.084, vol: 0.25, bus });
      this._tone({ type: 'triangle', freq: head ? 1362 : 1010, dur: 0.14, vol: 0.21, delay: 0.044, bus });
    } else if (head) {
      this._tone({ type: 'triangle', freq: 1580, freqEnd: 1150, dur: 0.079, vol: 0.24, bus });
      this._click(2200, 0.10, 0.033, 0.008, 'sine', bus);
    } else this._click(850, 0.21, 0.047, 0, 'triangle', bus);
  },
  hurt() {
    if (!this._gate('hurt', 0.07)) return;
    this._noise({ freq: 512, freqEnd: 290, q: 0.62, vol: 0.25, dur: 0.113, bus: 'feedback' });
    this._tone({ freq: 102, freqEnd: 52, dur: 0.105, vol: 0.18, bus: 'feedback' });
  },
  bulletImpact(vol = 0.15, pan = 0) {
    if (!this._gate('impact', 0.024)) return;
    this._noise({ freq: 1660 + Math.random() * 610, freqEnd: 1040, q: 0.75, vol: 0.17 * this._unit(vol), dur: 0.038, pan });
  },

  beep(freq = 1650, dur = 0.07, vol = 0.16, pan = 0) {
    if (!this._gate('fuse', 0.11)) return;
    const v = this._unit(vol) * 1.25, bus = 'objective';
    this._duck(0.80, 0.065);
    this._tone({ type: 'triangle', freq, dur, vol: v, attack: 0.003, bus, pan });
    this._tone({ freq: freq * 1.5, dur: dur * 0.52, vol: v * 0.28, bus, pan });
  },
  plantTick() {
    this._click(960, 0.15, 0.043, 0, 'triangle', 'objective');
    this._noise({ freq: 1940, vol: 0.075, dur: 0.040, delay: 0.015, bus: 'objective' });
  },
  defuseTick(vol = 1, pan = 0) {
    const v = this._unit(vol);
    if (!this._gate('defuse', 0.075)) return;
    this._click(553, 0.20 * v, 0.036, 0, 'triangle', 'objective', pan);
    this._click(745, 0.134 * v, 0.032, 0.049, 'triangle', 'objective', pan);
    this._noise({ freq: 1360, vol: 0.073 * v, dur: 0.037, delay: 0.023, bus: 'objective', pan });
  },
  bombPlanted() {
    this._duck(0.72, 0.20);
    const bus = 'objective';
    this._tone({ type: 'triangle', freq: 389, freqEnd: 304, dur: 0.145, vol: 0.23, bus });
    this._tone({ type: 'triangle', freq: 615, dur: 0.17, vol: 0.21, delay: 0.116, bus });
    this._tone({ type: 'triangle', freq: 1225, dur: 0.081, vol: 0.15, delay: 0.26, bus });
    this._tone({ type: 'triangle', freq: 1225, dur: 0.081, vol: 0.14, delay: 0.389, bus });
  },
  explosion(vol = 1, pan = 0) {
    const v = this._unit(vol);
    this._noise({ type: 'lowpass', freq: 940, freqEnd: 116, q: 0.71, vol: 0.69 * v, dur: 0.67, pan });
    this._noise({ type: 'highpass', freq: 1350, freqEnd: 290, q: 0.50, vol: 0.31 * v, dur: 0.16, pan });
    this._tone({ freq: 83, freqEnd: 32, dur: 0.59, vol: 0.55 * v, pan });
    this._noise({ type: 'lowpass', freq: 340, freqEnd: 156, q: 0.48, vol: 0.19 * v, dur: 0.89, attack: 0.035, delay: 0.10, pan });
  },
  flashRing() {
    if (!this._gate('flashring', 0.44)) return;
    this._tone({ freq: 2760, freqEnd: 2450, dur: 0.79, vol: 0.061, attack: 0.04, bus: 'feedback' });
    this._noise({ type: 'highpass', freq: 2330, vol: 0.095, dur: 0.11, bus: 'feedback' });
  },
  grenadeBounce(vol = 0.15, pan = 0) {
    const v = this._unit(vol);
    this._click(780, 0.16 * v, 0.028, 0, 'triangle', 'detail', pan);
    this._noise({ freq: 1190, freqEnd: 770, q: 0.88, vol: 0.17 * v, dur: 0.046, pan, bus: 'detail' });
  },
  smokeBloom(vol = 1, pan = 0) {
    const v = this._unit(vol);
    if (v < .015) return;
    this._noise({ freq: 1460, freqEnd: 410, q: .9, vol: .16 * v, dur: .080, pan, bus: 'detail' });
    this._noise({ type: 'highpass', freq: 2420, freqEnd: 1070, vol: .29 * v, dur: 1.10, attack: .10, delay: .033, pan, bus: 'detail' });
  },
  fireIgnite(vol = 1, pan = 0) {
    const v = this._unit(vol);
    if (v < .015) return;
    this._click(2330, .17 * v, .053, 0, 'triangle', 'detail', pan);
    this._noise({ freq: 580, freqEnd: 223, q: .75, vol: .36 * v, dur: .37, attack: .029, delay: .046, pan });
    for (const [delay, freq] of [[.106,1810],[.175,1420],[.259,2080]]) {
      this._noise({ freq, freqEnd: freq * .55, q: 1.4, vol: .10 * v, dur: .052, delay, pan, bus: 'detail' });
    }
  },
  fireOut(vol = 1, pan = 0) {
    const v = this._unit(vol);
    if (v < .015) return;
    this._noise({ freq: 920, freqEnd: 260, q: .81, vol: .27 * v, dur: .37, attack: .015, pan, bus: 'detail' });
    this._noise({ type: 'highpass', freq: 1850, freqEnd: 760, vol: .13 * v, dur: .51, attack: .039, delay: .04, pan, bus: 'detail' });
  },
  whoosh() {
    this._noise({ freq: 434, freqEnd: 1510, q: 0.92, vol: 0.22, dur: 0.15, bus: 'detail' });
  },
  pinPull() { this._click(1880, 0.115, 0.057); },
  scope(on) {
    this._click(on ? 614 : 413, 0.098, 0.029);
    this._noise({ freq: 1260, vol: 0.055, dur: 0.053, bus: 'detail' });
  },

  _motif(notes, spacing, duration, level) {
    if (!this._playing()) return;
    this._duck(0.66, Math.min(0.38, notes.length * spacing));
    notes.forEach((freq, i) => this._tone({ type: 'triangle', freq, dur: duration, vol: level, delay: i * spacing, bus: 'ui' }));
  },
  roundStart() { this._motif([455, 680], 0.095, 0.102, 0.155); },
  roundWin() { this._motif([523, 659, 866], 0.11, 0.19, 0.175); },
  roundLose() { this._motif([348, 294, 232], 0.112, 0.22, 0.158); },
  matchWin() { this._motif([523, 659, 784, 1047, 1319], 0.11, 0.28, 0.183); },
  matchLose() { this._motif([330, 294, 247, 196], 0.137, 0.28, 0.174); },
  buy() {
    if (!this._gate('buy', 0.075)) return;
    this._click(912, 0.13, 0.031, 0, 'triangle', 'ui');
    this._tone({ type: 'triangle', freq: 1318, dur: 0.089, vol: 0.17, delay: 0.039, bus: 'ui' });
  },
  error() {
    if (!this._gate('error', 0.13)) return;
    this._tone({ type: 'triangle', freq: 247, freqEnd: 165, dur: 0.115, vol: 0.19, bus: 'ui' });
  },
};

/* Embedded original Mandarin radio; captions do not depend on WebAudio or device voices. */
const RadioPresentation={
  settings:{voice:true,captions:true}, controls:[], bufferCache:new Map(),
  live:null, caption:null, hideTimer:0, nextSerial:0, current:null,
  key:'dust_team_radio_audio_v1'
};
function initTeamRadioPresentation(){
  const r=RadioPresentation;
  if(typeof document==='undefined'||r.caption)return;
  try {
    const saved=JSON.parse(localStorage.getItem(r.key)||'{}');
    for(const key of ['voice','captions'])if(typeof saved?.[key]==='boolean')r.settings[key]=saved[key];
  } catch {}
  const caption=document.createElement('div');
  caption.id='teamRadioCaption';caption.hidden=true;caption.setAttribute('role','status');
  caption.setAttribute('aria-live','polite');caption.setAttribute('aria-atomic','true');
  Object.assign(caption.style,{
    position:'fixed',inset:'auto 16px 20%',margin:'auto',width:'fit-content',maxWidth:'min(38rem, calc(100vw - 32px))',
    textAlign:'center',zIndex:'22',pointerEvents:'none',whiteSpace:'normal',padding:'.44rem .78rem',
    color:'#f9eacf',background:'rgba(14,24,27,.93)',border:'1px solid #a88a5d',borderRadius:'.36rem',
    font:'600 14px/1.4 system-ui,sans-serif'
  });
  document.body.append(caption);r.caption=caption;
  for(const id of ['volRange','pauseVol']){
    const range=document.getElementById(id);if(!range)continue;
    const controls=document.createElement('div');controls.className='radio-settings';
    Object.assign(controls.style,{display:'flex',gap:'.65rem',flexWrap:'wrap',margin:'.42rem 0'});
    for(const [key,label] of [['voice','中文队伍语音'],['captions','队伍电台字幕']]){
      const name=document.createElement('label'), input=document.createElement('input');
      input.type='checkbox'; input.checked=r.settings[key];
      name.append(input,document.createTextNode(label));controls.append(name);
      r.controls.push({key,input});
      input.addEventListener('change',()=>setTeamRadioPreference(key,input.checked));
    }
    range.insertAdjacentElement('afterend',controls);
  }
}
function setTeamRadioPreference(key,value){
  const r=RadioPresentation;
  if(!Object.hasOwn(r.settings,key))return;
  r.settings[key]=!!value;
  for(const control of r.controls)if(control.key===key)control.input.checked=!!value;
  if(!value && key==='voice')stopTeamRadioVoice();
  if(!value && key==='captions' && r.caption)r.caption.hidden=true;
  try {localStorage.setItem(r.key,JSON.stringify(r.settings));}catch{}
}
function teamRadioBuffer(ctx,id){
  const r=RadioPresentation;
  if(typeof TEAM_RADIO_CLIPS==='undefined'||!Object.hasOwn(TEAM_RADIO_CLIPS,id))return null;
  if(r.bufferContext!==ctx){r.bufferContext=ctx;r.bufferCache.clear();}
  if(r.bufferCache.has(id))return r.bufferCache.get(id);
  const data=atob(TEAM_RADIO_CLIPS[id]);
  if(!data.length)return null;
  const buf=ctx.createBuffer(1,data.length,TEAM_RADIO_SAMPLE_RATE), wave=buf.getChannelData(0);
  for(let i=0;i<data.length;i++){
    const x=(data.charCodeAt(i)-128)/127;
    wave[i]=Math.sign(x)*Math.expm1(Math.abs(x)*Math.log(256))/255;
  }
  r.bufferCache.set(id,buf);
  return buf;
}
function stopTeamRadioVoice(){
  const r=RadioPresentation;
  if(!r.live)return;
  const n=r.live;r.live=null;
  try { n.source.stop(); } catch {}
  for(const node of n.nodes)try {node.disconnect();}catch{}
}
function radioVoice(id){
  const r=RadioPresentation;
  if(!r.settings.voice||!Sound._playing())return 0;
  const c=Sound.ctx, buffer=teamRadioBuffer(c,id);
  if(!buffer)return 0;
  stopTeamRadioVoice();
  const source=c.createBufferSource(),hi=c.createBiquadFilter(),lo=c.createBiquadFilter(),gain=c.createGain();
  source.buffer=buffer;
  const announcer=id==='roundCTWin'||id==='roundTWin';
  // Keep the team channel slightly band-limited, but leave the announcer
  // open and distinct. Both retain consonants and stay below the effects peak.
  hi.type='highpass';hi.frequency.value=announcer?78:135;hi.Q.value=.57;
  lo.type='lowpass';lo.frequency.value=Math.min(buffer.sampleRate*.45,announcer?7200:5700);lo.Q.value=.56;
  gain.gain.value=announcer?.78:.70;
  source.connect(hi);hi.connect(lo);lo.connect(gain);gain.connect(Sound.buses.feedback);
  const handle={source,nodes:[source,hi,lo,gain]};
  r.live=handle;
  source.onended=()=>{
    if(r.live===handle)r.live=null;
    for(const node of handle.nodes)try {node.disconnect();}catch{}
  };
  source.start();
  return buffer.duration;
}
function clearTeamRadio(){
  const r=RadioPresentation;
  if(r.hideTimer){clearTimeout(r.hideTimer);r.hideTimer=0;}
  r.current=null;
  if(r.caption){r.caption.hidden=true;r.caption.textContent='';}
  stopTeamRadioVoice();
}
function presentTeamRadio(line){
  if(!line||typeof line.text!=='string'||!line.text.trim())return false;
  initTeamRadioPresentation();
  const r=RadioPresentation,now=Date.now(),priority=Number(line.priority)||0;
  if(r.current&&now<r.current.until&&priority<r.current.priority)return false;
  if(r.hideTimer)clearTimeout(r.hideTimer);
  const seconds=radioVoice(line.kind);
  const ms=Math.max(1950,Math.min(4500,seconds*1000+420));
  const serial=++r.nextSerial;
  r.current={serial,priority,until:now+Math.max(0,seconds*1000-60)};
  if(r.caption&&r.settings.captions){
    r.caption.textContent=(line.speaker||'队伍电台')+'：'+line.text;
    r.caption.hidden=false;
  }
  r.hideTimer=setTimeout(()=>{
    if(r.current?.serial!==serial)return;
    if(r.caption){r.caption.hidden=true;r.caption.textContent='';}
    r.current=null;r.hideTimer=0;
  },ms);
  return true;
}

// Synthesised audio (no files): engine rumble, cannon reports, blasts and game cues.
// Based on the showcase's sound module; game-only cues added below.
export class Sound {
  constructor() { this.ctx = null; this.enabled = false; }
  setEnabled(on) {
    this.enabled = on;
    if (on && !this.ctx) this.init();
    if (this.ctx) {
      if (on) this.ctx.resume();
      this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.08);
    }
  }
  init() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp).connect(ctx.destination);
    // noise buffer
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 3.5 + w * 0.15; }
    this.noise = buf;
    // engine: two detuned saws + brown noise through a low-pass
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.Q.value = 3;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.22;
    for (const f of [33, 49.5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = 0.35; o.connect(g).connect(lp); o.start(); }
    const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; const ng = ctx.createGain(); ng.gain.value = 0.5; n.connect(ng).connect(lp); n.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 9; const lg = ctx.createGain(); lg.gain.value = 0.08; lfo.connect(lg).connect(this.engineGain.gain); lfo.start();
    lp.connect(this.engineGain).connect(this.master);
    this.clank = 0;
    // sustained beam: two detuned saws and hissing noise behind one gain
    this.beamGain = ctx.createGain(); this.beamGain.gain.value = 0;
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 620; bf.Q.value = 0.8;
    for (const f of [92, 93.7, 184]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = 0.3; o.connect(g).connect(bf); o.start(); }
    const bn = ctx.createBufferSource(); bn.buffer = buf; bn.loop = true; bn.playbackRate.value = 1.7; const bg = ctx.createGain(); bg.gain.value = 0.9; bn.connect(bg).connect(bf); bn.start();
    bf.connect(this.beamGain).connect(this.master);
    // score: a low pulse that opens up as the fight does
    this.mus = ctx.createGain(); this.mus.gain.value = 0.3; this.mf = ctx.createBiquadFilter(); this.mf.type = 'lowpass'; this.mf.frequency.value = 200; this.mf.Q.value = 5; this.mf.connect(this.mus).connect(this.master);
    this.next = 0; this.stepN = 0; this.heat = 0;
  }
  beam(k) { if (this.ctx) this.beamGain.gain.setTargetAtTime(k * 0.42, this.ctx.currentTime, 0.04); }
  score(level, boss) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return; const ctx = this.ctx, sp = boss ? 0.107 : 0.125;
    this.heat += (level - this.heat) * 0.01; this.mf.frequency.setTargetAtTime(150 + this.heat * 1100, ctx.currentTime, 0.2);
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.12) {
      const n = this.stepN++, bar = (n >> 4) % 8, root = (boss ? [0, 0, 1, 1, -4, -4, -2, 3] : [0, 0, 0, 0, -4, -4, 1, 1])[bar], hits = boss ? 'x.xxx.xxx.xxx.xx' : 'x..x..x.x..x..xx', t = this.next;
      if (hits[n % 16] === 'x') { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = 41.2 * 2 ** ((root + (n % 16 === 14 ? 12 : 0)) / 12); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + sp * 1.7); o.connect(g).connect(this.mf); o.start(t); o.stop(t + sp * 1.8); }
      if (level > 0.25 && n % 8 === 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.16); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.3); }
      this.next += sp;
    }
  }
  charge() { if (!this.enabled || !this.ctx) return; this.tone(60, 900, 0.8, 0.4, 'sawtooth'); this.tone(90, 1500, 0.8, 0.18, 'square'); this.burst({ dur: 0.8, freq: 300, sweep: 7000, type: 'bandpass', q: 2, gain: 0.7 }); }
  boost() { if (!this.enabled || !this.ctx) return; this.burst({ dur: 0.7, freq: 3000, sweep: 260, q: 0.8, gain: 0.8 }); this.thump(110, 40, 0.3, 0.7); }
  missile() { if (!this.enabled || !this.ctx) return; this.burst({ dur: 0.5, freq: 900, sweep: 4200, type: 'bandpass', q: 1.4, gain: 0.35, pan: Math.random() - 0.5 }); }
  burst({ dur, freq, q = 1, gain = 1, type = 'lowpass', pan = 0, sweep }) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; src.connect(f).connect(g).connect(p).connect(this.master); } else src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  thump(f0, f1, dur, gain) {
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  fire(side) {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 0.45, freq: 2400, sweep: 300, q: 0.7, gain: 0.9, pan: side * 0.4 });
    this.thump(140, 38, 0.4, 1.0);
    this.burst({ dur: 0.12, freq: 5200, type: 'highpass', gain: 0.25, pan: side * 0.4 });
  }
  clunk(side) {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 0.14, freq: 700, type: 'bandpass', q: 4, gain: 0.35, pan: side * 0.4 });
    this.thump(95, 60, 0.12, 0.35);
  }
  crunch() {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 0.18, freq: 1400, type: 'bandpass', q: 1.5, gain: 0.3 });
  }
  boom(power = 1) {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 1.2 * power, freq: 900, sweep: 90, q: 0.6, gain: 1.1 * power });
    this.thump(80, 28, 0.9, 0.9 * power);
  }
  tone(f0, f1, dur, gain, type = 'sine', delay = 0) {
    const ctx = this.ctx, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  pulse() {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 2.0, freq: 1400, sweep: 60, q: 0.5, gain: 1.4 });
    this.thump(70, 18, 1.6, 1.3);
    this.tone(220, 40, 1.2, 0.4, 'sawtooth');
  }
  hurt() {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 0.2, freq: 900, type: 'bandpass', q: 2, gain: 0.5 });
    this.thump(180, 70, 0.25, 0.6);
  }
  vent() {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 1.6, freq: 6000, sweep: 1500, type: 'highpass', gain: 0.5 });
    this.tone(660, 330, 0.25, 0.18, 'square'); this.tone(660, 330, 0.25, 0.18, 'square', 0.3);
  }
  squish() {
    if (!this.enabled || !this.ctx) return;
    this.burst({ dur: 0.3, freq: 500, type: 'lowpass', q: 3, gain: 0.45 });
  }
  bolt() {
    if (!this.enabled || !this.ctx) return;
    this.tone(1200, 180, 0.35, 0.15, 'sawtooth');
  }
  horn() {
    if (!this.enabled || !this.ctx) return;
    this.tone(55, 52, 1.8, 0.45, 'sawtooth'); this.tone(82, 78, 1.8, 0.25, 'sawtooth');
  }
  pick() {
    if (!this.enabled || !this.ctx) return;
    this.tone(440, 880, 0.18, 0.2, 'triangle');
  }
  update(dt, speed) {
    if (!this.enabled || !this.ctx) return;
    this.clank += dt * speed / 0.34;
    if (this.clank > 1) { this.clank -= 1; this.burst({ dur: 0.06, freq: 1800 + Math.random() * 900, type: 'bandpass', q: 6, gain: 0.06 }); }
  }
}

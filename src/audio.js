// Web Audio 即時合成，不需要任何音檔。
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.ringT = 0;
    this.tickT = 0;
    this.tension = 0;
  }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.white = this.noiseBuffer(false);
    this.brown = this.noiseBuffer(true);

    // 山風
    this.windGain = this.gain(0.05);
    this.windBP = this.filter('bandpass', 260, 0.5);
    this.loop(this.brown).connect(this.windBP).connect(this.windGain).connect(this.master);
    // 日光燈嗡嗡聲
    const hum = this.gain(0.01);
    hum.connect(this.master);
    this.osc('sine', 60).connect(hum);
    const hum2 = this.gain(0.003);
    hum2.connect(this.master);
    this.osc('square', 120).connect(this.filter('lowpass', 400)).connect(hum2);
    // 緊張感的低頻
    this.droneGain = this.gain(0);
    const lp = this.filter('lowpass', 140);
    lp.connect(this.droneGain).connect(this.master);
    this.osc('sawtooth', 38).connect(lp);
    this.osc('sawtooth', 38.6).connect(lp);
  }

  noiseBuffer(brown) {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 3, sr);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }

  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  filter(type, f, q = 0.7) { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
  osc(type, f) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }
  loop(buf) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * buf.duration); return s; }

  env(node, peak, a, d, at = this.ctx.currentTime) {
    node.gain.setValueAtTime(0.0001, at);
    node.gain.exponentialRampToValueAtTime(peak, at + a);
    node.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
  }

  tone(freq, peak, a, d, type = 'sine', at = this.ctx.currentTime) {
    const g = this.gain(0);
    g.connect(this.master);
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(g);
    this.env(g, peak, a, d, at);
    o.start(at);
    o.stop(at + a + d + 0.05);
    return o;
  }

  noise(freq, peak, a, d, type = 'lowpass', at = this.ctx.currentTime, buf = this.white) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.filter(type, freq);
    const g = this.gain(0);
    src.connect(f).connect(g).connect(this.master);
    this.env(g, peak, a, d, at);
    src.start(at, Math.random());
    src.stop(at + a + d + 0.1);
  }

  update(s, dt) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const t = now;
    this.windBP.frequency.setTargetAtTime(240 + Math.sin(t * 0.2) * 90 + Math.sin(t * 0.67) * 40, now, 0.6);
    this.windGain.gain.setTargetAtTime(0.04 + Math.max(0, Math.sin(t * 0.13)) * 0.04, now, 0.8);
    const target = Math.min(0.12, s.danger * 0.04 + (s.minute > 300 ? 0.02 : 0) + this.tension);
    this.droneGain.gain.setTargetAtTime(s.phase === 'playing' ? target : 0, now, 1.5);
    this.tension = Math.max(0, this.tension - dt * 0.01);

    if (s.phase === 'playing') {
      this.tickT += dt;
      if (this.tickT >= 1) { this.tickT -= 1; if (s.view === 0) this.noise(3000, 0.015, 0.001, 0.02, 'highpass'); }
    }
    if (s.phone && !s.phone.answered && s.phase === 'playing') {
      this.ringT -= dt;
      if (this.ringT <= 0) { this.ringT = 3; this.ring(); }
    } else this.ringT = 0;
  }

  bell() {
    if (!this.ctx) return;
    this.tone(2350, 0.12, 0.002, 1.4);
    this.tone(3520, 0.05, 0.002, 0.9);
    this.tone(5900, 0.02, 0.002, 0.4);
  }

  ring() {
    // 老式電話鈴：快速交替敲擊
    const t0 = this.ctx.currentTime;
    for (let burst = 0; burst < 2; burst++) {
      for (let i = 0; i < 18; i++) {
        const at = t0 + burst * 0.5 + i * 0.022;
        this.tone(i % 2 ? 980 : 1180, 0.05, 0.001, 0.02, 'triangle', at);
      }
    }
  }

  pickup() { if (this.ctx) { this.noise(900, 0.2, 0.002, 0.08); this.noise(300, 0.15, 0.002, 0.15); } }
  click() { if (this.ctx) this.tone(1800, 0.04, 0.002, 0.03); }
  page() { if (this.ctx) this.noise(2600, 0.08, 0.05, 0.25, 'bandpass'); }
  step() { if (this.ctx) this.noise(260, 0.08, 0.004, 0.09); }

  footsteps(n = 4) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < n; i++) this.noise(220, 0.12 * (1 - i / n), 0.004, 0.1, 'lowpass', t0 + i * 0.42);
  }

  ding() {
    if (!this.ctx) return;
    this.tone(1320, 0.08, 0.004, 1.2);
    this.tone(1046, 0.06, 0.004, 1.4, 'sine', this.ctx.currentTime + 0.35);
  }

  door() {
    if (!this.ctx) return;
    this.noise(160, 0.5, 0.004, 0.35, 'lowpass', this.ctx.currentTime, this.brown);
    this.tone(70, 0.25, 0.003, 0.25);
    this.tension += 0.03;
  }

  keys() {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) this.tone(3800 + Math.random() * 1500, 0.03, 0.001, 0.12, 'triangle', t0 + i * 0.05 + Math.random() * 0.03);
  }

  shower(sec = 6) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.white;
    src.loop = true;
    const f = this.filter('bandpass', 3200, 0.4);
    const lp = this.filter('lowpass', 1800);
    const g = this.gain(0);
    src.connect(f).connect(lp).connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 1);
    g.gain.setValueAtTime(0.06, t + sec - 1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    src.start(t);
    src.stop(t + sec + 0.1);
    this.tension += 0.02;
  }

  staticBurst() { if (this.ctx) this.noise(1700, 0.12, 0.01, 0.5, 'bandpass'); }
}

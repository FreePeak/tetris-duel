// audio.js - procedural WebAudio, created on first user gesture
const Sfx = {
  ctx: null,
  init() {
    if (this.ctx) return;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
  },
  muted() { try { return localStorage.getItem('td_muted') === '1'; } catch (e) { return false; } },
  beep(freq, dur, type, vol) {
    if (this.muted()) return;
    if (!this.ctx || this.ctx.state === 'suspended') { if (this.ctx) this.ctx.resume(); if (!this.ctx) return; }
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  move()   { this.beep(220, 0.05, 'square', 0.04); },
  rotate() { this.beep(340, 0.06, 'square', 0.05); },
  lock()   { this.beep(140, 0.09, 'triangle', 0.07); },
  clear(n) {
    const base = [330, 440, 550, 660][Math.min(n, 4) - 1] || 660;
    this.beep(base, 0.15, 'square', 0.08);
    if (n >= 4) setTimeout(() => this.beep(base * 1.5, 0.2, 'square', 0.08), 120);
  },
  garbage() { this.beep(90, 0.25, 'sawtooth', 0.09); },
  over()    { this.beep(200, 0.5, 'sawtooth', 0.1); setTimeout(() => this.beep(100, 0.7, 'sawtooth', 0.1), 200); },
  win()     { [440, 554, 659, 880].forEach((f, i) => setTimeout(() => this.beep(f, 0.18, 'square', 0.08), i * 130)); },
  squawk()  { this.beep(700 + Math.random() * 400, 0.12, 'sawtooth', 0.05); setTimeout(() => this.beep(500 + Math.random() * 300, 0.1, 'sawtooth', 0.05), 110); }
};

// All sound is synthesised: wind, wings, surf, rain and thunder, the eagle's cry and three radio stations.
import { clamp, lerp } from './util.js';
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export const STATIONS = [
  { name: 'Thermal FM', bpm: 104, prog: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], kit: 'wave' },
  { name: 'Low Tide 88', bpm: 78, prog: [[50, 57, 60, 65], [55, 59, 62, 65], [48, 55, 59, 64], [57, 60, 64, 67]], kit: 'chill' },
  { name: 'Raptor Bass', bpm: 128, prog: [[52, 59, 62, 67], [52, 59, 64, 67], [48, 55, 59, 64], [50, 57, 62, 66]], kit: 'house' },
  { name: 'Radio off', off: true },
];
const SCORE = { name: 'Score', bpm: 66, prog: [[53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 59, 64], [57, 60, 64, 69], [53, 57, 60, 67], [55, 59, 62, 64], [48, 52, 55, 62], [48, 55, 59, 64]], kit: 'tender' };
export class Sound {
  constructor() { this.station = 0; this.vol = 0.8; this.music = 0.55; this.step = 0; this.next = 0; }
  start() {
    if (this.c) { this.c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.c = new AC();
    this.out = c.createGain(); this.out.gain.value = this.vol; const cp = c.createDynamicsCompressor(); this.out.connect(cp); cp.connect(c.destination);
    const len = c.sampleRate * 3, b = this.noise = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = 0.9 + Math.random() * 0.2; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(l); l.connect(g); g.connect(this.out); s.start(); return { l, g }; };
    this.wind = loop('bandpass', 400, 0.7); this.hiss = loop('highpass', 2600, 0.3); this.surf = loop('lowpass', 520, 0.3); this.town = loop('lowpass', 170, 0.6); this.rain = loop('bandpass', 1500, 0.35); this.patter = loop('highpass', 5200, 0.4);
    this.bus = c.createGain(); this.bus.gain.value = this.music; this.bus.connect(this.out); const dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); dl.delayTime.value = 0.36; fb.gain.value = 0.38; wet.gain.value = 0.34; this.send = c.createGain(); this.send.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(this.bus); this.next = c.currentTime + 0.2;
  }
  set(p, v, t = 0.12) { p.setTargetAtTime(v, this.c.currentTime, t); }
  pan(p) { return 1 / (1 + (this.ear && p ? this.ear.distanceTo(p) : 0) * 0.045); }
  puff(f0, f1, dur, gain, type = 'lowpass', q = 0.6, at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f0, t); l.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.18); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(l); l.connect(g); g.connect(this.out); s.start(t, Math.random() * 2, dur + 0.05); }
  tone(f0, f1, dur, gain, type = 'sine', at = 0, dest) { const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g); g.connect(dest || this.out); o.start(t); o.stop(t + dur + 0.02); return o; }
  flap(k = 1) { this.puff(620, 110, 0.26, 0.42 * k); this.puff(1900, 500, 0.12, 0.06 * k, 'bandpass'); }
  screech() { const c = this.c; if (!c) return; for (const [at, f, d, g] of [[0, 3100, 0.62, 0.11], [0.66, 2900, 0.30, 0.08], [0.95, 2700, 0.24, 0.05]]) { const t = c.currentTime + at, v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 34; vg.gain.value = 130; v.connect(vg); for (const m of [1, 1.503]) { const o = this.tone(f * m, f * m * 0.70, d, g / (m * m), m === 1 ? 'triangle' : 'sawtooth', at); if (o) vg.connect(o.frequency); } v.start(t); v.stop(t + d); this.puff(4200, 2600, d, g * 0.7, 'bandpass', 5, at); } }
  grab() { this.puff(1500, 300, 0.12, 0.4); this.tone(660, 990, 0.10, 0.10, 'triangle', 0.02); this.tone(990, 1320, 0.16, 0.10, 'triangle', 0.10); }
  cash() { [76, 79, 83, 88].forEach((m, i) => this.tone(mtof(m), mtof(m), 0.4, 0.09, 'triangle', i * 0.075)); }
  ring(i = 0) { this.tone(mtof(72 + (i % 8) * 2), mtof(72 + (i % 8) * 2), 0.5, 0.13, 'sine'); this.tone(mtof(84 + (i % 8) * 2), mtof(84 + (i % 8) * 2), 0.35, 0.05, 'triangle', 0.03); }
  pass() { [[60, 0], [64, 0.13], [67, 0.26], [72, 0.40], [76, 0.40], [79, 0.40]].forEach(([m, t]) => { this.tone(mtof(m), mtof(m), t > 0.3 ? 1.5 : 0.3, 0.10, 'sawtooth', t); }); }
  tick(n = 1) { const m = 67 + Math.min(20, [0, 2, 4, 7, 9][n % 5] + 12 * Math.floor((n % 15) / 5)); this.tone(mtof(m), mtof(m), 0.13, 0.085, 'square'); this.tone(mtof(m + 12), mtof(m + 12), 0.22, 0.05, 'triangle', 0.02); }
  up(k = 3) { [0, 4, 7, 12].forEach((s, i) => this.tone(mtof(60 + k + s), mtof(60 + k + s), 0.28, 0.07, 'sawtooth', i * 0.045)); }
  whoosh() { this.puff(300, 2600, 0.20, 0.42, 'bandpass', 0.9); this.puff(2600, 260, 0.34, 0.38, 'bandpass', 0.9, 0.14); }
  plop() { this.tone(520, 190, 0.12, 0.16, 'sine'); this.puff(900, 300, 0.07, 0.14); }
  splat(p) { const k = this.pan(p); this.puff(1500, 130, 0.20, 0.9 * k); this.puff(3200, 700, 0.09, 0.4 * k, 'bandpass', 1.2, 0.02); this.tone(230, 70, 0.15, 0.34 * k); }
  honk(p) { const k = this.pan(p); if (k < 0.12) return; const f = 330 + Math.random() * 110, d = 0.16 + Math.random() * 0.35; for (const m of [1, 1.26]) { this.tone(f * m, f * m * 0.995, d, 0.085 * k, 'sawtooth'); if (d < 0.26) this.tone(f * m, f * m, d, 0.085 * k, 'sawtooth', d + 0.07); } }
  yelp(p, m = 1) { const k = this.pan(p); this.tone(620 * m, 980 * m, 0.09, 0.12 * k, 'sawtooth'); this.tone(980 * m, 520 * m, 0.17, 0.11 * k, 'sawtooth', 0.08); }
  wail(d = 1.2) { const c = this.c; if (!c) return; const t = c.currentTime, v = c.createOscillator(), vg = c.createGain(), l = c.createBiquadFilter(); v.frequency.value = 7.5; vg.gain.value = 34; v.connect(vg); l.type = 'bandpass'; l.frequency.value = 1150; l.Q.value = 1.6; l.connect(this.out); for (const m of [1, 2.01]) { const o = this.tone(690 * m, 360 * m, d, 0.20 / m, 'sawtooth', 0, l); if (o) vg.connect(o.frequency); } v.start(t); v.stop(t + d + 0.05); }
  shock() { this.puff(1400, 32, 1.7, 1.5); this.tone(120, 24, 1.1, 0.95); this.puff(5200, 500, 0.3, 0.6, 'bandpass', 0.6); this.puff(260, 60, 2.2, 0.5, 'lowpass', 0.6, 0.25); }
  medal(k) { if (!k) { [64, 60, 57].forEach((m, i) => this.tone(mtof(m), mtof(m), 0.32, 0.10, 'triangle', i * 0.16)); return; } [60, 64, 67, 72, 76, 79, 84].slice(0, 3 + k * 1.4 | 0).forEach((m, i) => { this.tone(mtof(m), mtof(m), 0.6, 0.09, 'sawtooth', i * 0.09); this.tone(mtof(m + 12), mtof(m + 12), 0.5, 0.05, 'triangle', i * 0.09); }); }
  hurt() { this.puff(500, 90, 0.28, 0.7); this.tone(210, 70, 0.25, 0.25, 'square'); }
  voice(who) { const V = { mags: [[1250, 1600, 0.05], [1500, 1150, 0.05], [1300, 1700, 0.04]], river: [[1900, 2500, 0.07], [2300, 1700, 0.09]], sol: [[900, 1150, 0.13], [1050, 820, 0.18]], juno: [[1500, 2300, 0.10], [2200, 1900, 0.13]] }[who]; if (!V) return; let t = 0.02; for (const [a, b, d] of V) { this.tone(a, b, d, who === 'mags' ? 0.028 : 0.034, who === 'mags' ? 'sawtooth' : 'triangle', t); this.puff(a * 1.4, b, d, 0.03, 'bandpass', 4, t); t += d * 1.25; } }
  cheep() { for (let i = 0; i < 4; i++) this.tone(3300 + (i % 2) * 500, 4300, 0.07, 0.035, 'triangle', i * 0.17); }
  splash() { this.puff(2600, 500, 0.5, 0.35, 'bandpass', 0.5); }
  thunder(k = 1) { this.puff(420, 34, 3.4, 1.25 * k); this.puff(1500, 90, 0.7, 0.55 * k * k); this.tone(62, 24, 2.4, 0.5 * k); this.puff(180, 40, 2.6, 0.7 * k, 'lowpass', 0.6, 0.9); }
  boom(p) { const k = this.pan(p); this.puff(900, 40, 1.3, 1.1 * k); this.tone(95, 28, 0.9, 0.7 * k); }
  zap(p) { const k = this.pan(p); this.tone(1700, 260, 0.16, 0.13 * k, 'square'); this.puff(3000, 700, 0.12, 0.2 * k, 'bandpass'); }
  update(s) {
    const c = this.c; if (!c) return; this.ear = s.pos; const v = clamp(s.speed / 90); this.set(this.wind.g.gain, s.perched ? 0.03 : 0.05 + v * v * 0.75); this.set(this.wind.l.frequency, 260 + v * 1500); this.set(this.hiss.g.gain, v * v * 0.09);
    this.set(this.surf.g.gain, clamp(1 - s.alt / 130) * s.sea * (0.17 + 0.09 * Math.sin(c.currentTime * 0.62))); this.set(this.town.g.gain, clamp(1 - s.alt / 240) * s.city * 0.5);
    this.set(this.rain.g.gain, s.rain * 0.16); this.set(this.patter.g.gain, s.rain * 0.05);
    this.mood = s.mood; this.set(this.bus.gain, this.music * (s.duck ? 0.35 : 1), 0.2); this.out.gain.setTargetAtTime(s.paused ? this.vol * 0.25 : this.vol, c.currentTime, 0.1); this.sequence();
  }
  sequence() {
    const c = this.c, S = this.mood === 'tender' ? SCORE : this.mood === 'dare' && !STATIONS[this.station].off ? STATIONS[2] : STATIONS[this.station]; if (S !== this.lastS) { this.lastS = S; this.step = 0; } if (S.off) { this.next = c.currentTime + 0.1; return; } if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05; const dt = 60 / S.bpm / 4;
    while (this.next < c.currentTime + 0.16) { const n = this.step++, i = n % 16, bar = (n / 16) | 0, ch = S.prog[bar % S.prog.length], at = this.next - c.currentTime + (S.kit === 'chill' && i % 2 ? dt * 0.28 : 0); this.play(S.kit, i, bar, ch, at, dt); this.next += dt; }
  }
  synth(f, dur, gain, type, cut0, cut1, at, wet = 0, det = 0) { const c = this.c, t = c.currentTime + at, l = c.createBiquadFilter(), g = c.createGain(); l.type = 'lowpass'; l.Q.value = 3; l.frequency.setValueAtTime(cut0, t); l.frequency.exponentialRampToValueAtTime(cut1, t + dur * 0.7); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.05, dur * 0.2)); g.gain.setValueAtTime(gain, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); l.connect(g); g.connect(this.bus); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.send); } for (const d of det ? [-det, det] : [0]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = d; o.connect(l); o.start(t); o.stop(t + dur + 0.02); } }
  drum(k, at, g = 1) { const c = this.c, t = c.currentTime + at; if (k === 'kick') { this.tone(150, 42, 0.26, 0.62 * g, 'sine', at, this.bus); return; } const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(), d = k === 'hat' ? 0.045 : k === 'open' ? 0.2 : 0.17; s.buffer = this.noise; f.type = k === 'snare' ? 'bandpass' : 'highpass'; f.frequency.value = k === 'snare' ? 1900 : 7600; f.Q.value = 0.6; v.gain.setValueAtTime((k === 'snare' ? 0.42 : 0.13) * g, t); v.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(f); f.connect(v); v.connect(this.bus); if (k === 'snare') { const w = c.createGain(); w.gain.value = 0.25; v.connect(w); w.connect(this.send); } s.start(t, Math.random() * 2, d + 0.02); }
  play(kit, i, bar, ch, at, dt) {
    const root = ch[0] - 24 + (ch[0] > 55 ? 0 : 12), rnd = (a, b) => { const x = Math.sin((bar * 16 + i) * 12.9898 + a * 78.2) * 43758.5; return (x - Math.floor(x)) * b; };
    if (kit === 'wave') { if (i % 4 === 0) this.drum('kick', at); if (i === 4 || i === 12) this.drum('snare', at); if (i % 2 === 0) this.drum(i % 4 === 2 ? 'open' : 'hat', at, 0.7); if (i % 2 === 0) this.synth(mtof(root + (i % 8 === 6 ? 12 : 0)), dt * 1.7, 0.20, 'sawtooth', 900, 180, at); if (i === 0) for (const m of ch) this.synth(mtof(m + 12), dt * 15.5, 0.030, 'sawtooth', 700, 1900, at, 0.5, 9); if (bar % 8 >= 2) { const a = [0, 2, 1, 3, 2, 1, 3, 2][(i / 2) | 0]; if (i % 2 === 0) this.synth(mtof(ch[a] + 24), dt * 1.6, 0.045, 'square', 2600, 700, at, 0.8); } if (bar % 8 >= 4 && (i === 0 || i === 6 || i === 11)) this.synth(mtof(ch[(bar + i) % 4] + 24), dt * 4, 0.05, 'sawtooth', 3200, 900, at, 0.9, 6); }
    else if (kit === 'tender') { // felt piano over slow strings
      if (i === 0) { for (const m of ch) this.synth(mtof(m), dt * 17, 0.030, 'sawtooth', 420, 760, at, 0.6, 7); this.synth(mtof(ch[0] - 12), dt * 15, 0.15, 'sine', 400, 200, at, 0.2); }
      const key = (m, g, a = 0) => { this.synth(mtof(m), dt * 9, g, 'triangle', 1900, 420, at + a, 0.7); this.synth(mtof(m + 12), dt * 4, g * 0.22, 'sine', 3000, 900, at + a, 0.7); };
      if (i % 4 === 0) key(ch[[0, 2, 1, 3][i / 4]] + (i === 8 ? 12 : 0), 0.075, rnd(i, 0.02)); if (bar % 2 && i === 10) key(ch[2] + 12, 0.045);
      const tune = [[0, 76, 6, 74], [0, 74, 10, 71], [0, 71, 6, 72], [4, 72, 12, 69], [0, 72, 6, 76], [0, 79, 10, 76], [0, 74, 8, 72], [0, 71]][bar % 8]; if (bar >= 4) for (let q = 0; q < tune.length; q += 2) if (tune[q] === i) key(tune[q + 1], 0.085, 0.01);
    } else if (kit === 'chill') { if (i === 0 || i === 10 || (i === 7 && bar % 2)) this.drum('kick', at, 0.75); if (i === 4 || i === 12) this.drum('snare', at, 0.55); if (i % 2 === 0 || rnd(3, 1) > 0.7) this.drum('hat', at, 0.6); if (i === 0 || i === 6) for (const m of ch) this.synth(mtof(m + 12), dt * (i ? 8 : 5.5), 0.055, 'triangle', 900, 500, at + rnd(m, 0.02), 0.5, 5); if (i === 0 || i === 10) this.synth(mtof(root), dt * 5, 0.26, 'sine', 500, 200, at); if (rnd(9, 1) > 0.72 && bar % 4 !== 3) this.synth(mtof(ch[(i * 7 + bar) % 4] + 24), dt * 3, 0.055, 'sine', 3000, 1200, at, 1); }
    else { if (i % 4 === 0) this.drum('kick', at, 1.1); if (i % 4 === 2) this.drum('open', at, 1); if (i === 4 || i === 12) this.drum('snare', at, 0.7); this.drum('hat', at, 0.35 + rnd(1, 0.3)); const p = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0]; if (p[i]) this.synth(mtof(root + (i === 11 ? 3 : i === 14 ? 12 : 0)), dt * 1.5, 0.24, 'sawtooth', 1500, 140, at); if (i === 3 || i === 6 || i === 11) for (const m of ch) this.synth(mtof(m + 12), dt * 1.4, 0.04, 'sawtooth', 2400, 500, at, 0.6, 8); }
  }
}

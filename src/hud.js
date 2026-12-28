// Heads-up display: minimap, bars, markers, subtitles, and the pause sheet's big map.
import * as THREE from 'three';
import { WORLD, HALF } from './lib.js';
import { heightAt, CITY, NEST } from './terrain.js';
import { districtOf, roadX, roadZ } from './city.js';
import { clamp, TAU } from './util.js';
const $ = (id) => document.getElementById(id);
export const TINT = { Mags: '#ffc53d', River: '#3fe0cd', Sol: '#ffa552', Juno: '#ff9cc0' }, BLIP = { river: ['#3fe0cd', 'R'], sol: ['#ffa552', 'S'], juno: ['#ff9cc0', 'J'] };
export const KEYS = [['W A S D', 'Up, down and turn'], ['Space', 'Rush, or take off'], ['Shift', 'Dive. Start high for a thunder dive'], ['E', 'Steal things, lift people, let go'], ['F', 'Drop a splat'], ['Q', 'Barrel roll'], ['X', 'Land'], ['C', 'Eagle eye, slows time'], ['G R M T', 'Screech, radio, map, pass time']];

export class Hud {
  // The controls list, written for whichever way of steering is on
  keys(mouse) { const L = mouse ? [['Mouse', 'Point where you want to go'], KEYS[1], KEYS[2], ['Click', 'Steal things, lift people, let go'], ['Right-click', 'Drop a splat'], ...KEYS.slice(5)] : KEYS, draw = (l) => l.map(([a, b]) => `<dt>${(a === 'Right-click' ? [a] : a.split(' ')).map((q) => `<kbd>${q}</kbd>`).join('')}</dt><dd>${b}</dd>`).join(''); $('keys').innerHTML = draw(L.slice(0, 5)); $('keys2').innerHTML = draw(L); }

  constructor() {
    this.el = {}; for (const id of ['mini', 'jobName', 'jobText', 'cash', 'carry', 'spd', 'alt', 'clock', 'place', 'radio', 'feed', 'says', 'hint', 'mark', 'lock', 'banner', 'big']) this.el[id] = $(id);
    this.c = this.el.mini.getContext('2d'); this.txt = {}; this.v = new THREE.Vector3(); this.queue = []; this.sayT = 0; this.shown = 0;
    this.keys(false);
  }
  paintMap() {
    const N = 768, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), im = x.createImageData(N, N), d = im.data, s = WORLD / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const X = (i + 0.5) * s - HALF, Z = (j + 0.5) * s - HALF, h = heightAt(X, Z), o = (j * N + i) * 4, sh = clamp(0.5 + (heightAt(X - s, Z - s) - h) * -0.022, 0.25, 0.85); let c; if (h < 0) { const k = clamp(-h / 26); c = [60 - 38 * k, 160 - 72 * k, 172 - 50 * k]; } else if (h < 4) c = [238, 206, 150]; else if (h < 420) { const k = h / 420; c = [(122 + 60 * k) * (0.6 + sh * 0.8), (140 + 10 * k) * (0.6 + sh * 0.8), (78 + 30 * k) * (0.6 + sh * 0.8)]; } else { const k = clamp((h - 420) / 250); c = [(182 + 60 * k) * (0.55 + sh * 0.8), (150 + 90 * k) * (0.55 + sh * 0.8), (108 + 138 * k) * (0.55 + sh * 0.8)]; } d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
    x.putImageData(im, 0, 0); const q = (w) => (w + HALF) / s, C = { downtown: '#5e4c5e', midtown: '#7b6468', shore: '#e98f8a', roost: '#b0917a', park: '#7d9a4c', harbor: '#8a7f78' }; for (let i = 0; i < CITY.nx; i++) for (let j = 0; j < CITY.nz; j++) { x.fillStyle = C[districtOf(i, j)]; x.fillRect(q(roadX(i)), q(roadZ(j)), 110 / s, 110 / s); } x.strokeStyle = '#f7e3bd'; x.lineWidth = 1.5; x.beginPath(); for (let i = 0; i <= CITY.nx; i++) { x.moveTo(q(roadX(i)), q(CITY.z0)); x.lineTo(q(roadX(i)), q(CITY.z1)); } for (let j = 0; j <= CITY.nz; j++) { x.moveTo(q(CITY.x0), q(roadZ(j))); x.lineTo(q(CITY.x1), q(roadZ(j))); } x.moveTo(q(-1000), q(-1300)); x.lineTo(q(-1960), q(-1300)); x.moveTo(q(-1000), q(165)); x.lineTo(q(-1330), q(165)); x.stroke(); this.map = cv; this.ms = s;
  }
  set(id, v) { if (this.txt[id] !== v) { this.txt[id] = v; this.el[id].textContent = v; } }
  feed(t, k = '') { const d = document.createElement('div'); d.className = k; d.textContent = t; this.el.feed.append(d); while (this.el.feed.children.length > 3) this.el.feed.firstChild.remove(); setTimeout(() => d.remove(), 2000); }
  say(lines) { this.queue.push(...lines); }
  hush() { this.queue.length = 0; this.sayT = 0; }
  speak(name, text) { this.el.says.replaceChildren(Object.assign(document.createElement('b'), { textContent: name, style: `color:${TINT[name] || '#ffc53d'}` }), document.createTextNode(` ${text}`)); }
  line(name, text) { this.sayT = 0; if (name) this.speak(name, text); else this.el.says.textContent = ''; } // cutscene subtitles
  banner(a, b, k) { const e = this.el.banner; e.children[0].textContent = a; e.children[0].style.fontSize = a.length > 16 ? `clamp(30px, ${(150 / a.length).toFixed(1)}vw, 92px)` : ''; e.children[1].textContent = b; e.className = `on ${k}`; clearTimeout(this.bt); this.bt = setTimeout(() => { e.className = k; }, 3800); }
  flash(id, t, ms = 3200) { const e = this.el[id]; e.textContent = t; e.classList.add('on'); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove('on'), ms); }
  hint(html) { if (this.txt.hint !== html) { this.txt.hint = html; this.el.hint.innerHTML = html; } }

  update(dt, g) {
    const p = g.player; this.shown += (g.save.cash - this.shown) * Math.min(1, dt * 6); if (Math.abs(g.save.cash - this.shown) < 1) this.shown = g.save.cash; this.set('cash', `$${Math.round(this.shown).toLocaleString('en-US')}`); this.set('carry', g.carry.length ? `Carrying ${g.carry.length} · $${g.carryValue.toLocaleString('en-US')}` : '');
    this.set('spd', String(Math.round(p.speed * 3.6))); this.set('alt', String(Math.max(0, Math.round(p.pos.y)))); this.set('clock', g.sky.clock); this.set('jobName', g.job.name || ''); this.set('jobText', g.job.text || '');
    if (g.state !== 'scene') this.sayT -= dt; if (this.sayT <= 0 && g.state !== 'scene') { const l = this.queue.shift(); if (l) { const i = l.indexOf(':'); this.speak(l.slice(0, i), l.slice(i + 1).trim()); this.sayT = 1.6 + l.length * 0.052; } else if (this.txt.s !== 0) this.el.says.textContent = ''; }
    this.marker(this.el.mark, g.goal, g.camera, true, g.goal && `${Math.round(g.goal.distanceTo(p.pos))} m`); const t = p.perched || g.state !== 'play' ? null : p.target; this.marker(this.el.lock, t && this.v2(t), g.camera, false, t && (g.LOOT[t.kind].v ? `${g.LOOT[t.kind].name}  $${g.LOOT[t.kind].v}` : g.LOOT[t.kind].name)); this.el.lock.classList.toggle('hot', !!t && !!p.lock); this.mini(g);
  }
  v2(t) { return (this.tv || (this.tv = new THREE.Vector3())).set(t.x, t.y, t.z); }
  marker(el, pos, cam, clampEdge, text) {
    if (!pos) { el.style.display = 'none'; return; } const v = this.v.copy(pos).project(cam), W = innerWidth, H = innerHeight; let x = v.x, y = v.y; const behind = v.z > 1; if (behind) { x = -x; y = -y; } const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.84; if (off) { if (!clampEdge) { el.style.display = 'none'; return; } const k = Math.min(0.92 / Math.max(1e-3, Math.abs(x)), 0.84 / Math.max(1e-3, Math.abs(y))); if (behind || k < 1) { x *= k; y *= k; } } el.style.display = 'block'; el.style.transform = `translate(${((x * 0.5 + 0.5) * W).toFixed(1)}px,${((-y * 0.5 + 0.5) * H).toFixed(1)}px)`; if (el.tx !== text) { el.tx = text; el.lastElementChild.textContent = text; }
  }
  blips(g, dot) {
    for (const f of g.fences) dot(f.x, f.z, '#35d6c4', '$'); dot(NEST.x, NEST.z, '#fff3dc', 'N'); if (!g.active) for (const d of g.play.dares) dot(d.at.x, d.at.z, ['#ff5fa2', '#e0955a', '#cfd9e6', '#ffc53d'][g.save.medals[d.id] || 0], '!'); g.feathers.forEach((f, i) => { if (!g.save.feathers.includes(i) && f.distanceTo(g.player.pos) < 420) dot(f.x, f.z, '#ffe27a', ''); }); for (const k in g.mates) { const m = g.mates[k]; if (m.mode !== 'off' && (g.metIt(k) || m.mode !== 'perch')) dot(m.pos.x, m.pos.z, ...BLIP[k]); } if (g.nextJob) { const q = g.placeOf(g.nextJob); dot(q.x, q.z, '#ffc53d', 'M'); } if (g.way) dot(g.way.x, g.way.z, '#ff8fd0', ''); if (g.goal) dot(g.goal.x, g.goal.z, '#ffc53d', '');
  }
  mini(g) {
    const c = this.c, S = 440, R = 178, m = S / 2, p = g.player.pos, z = 0.62 - clamp(g.player.speed / 90) * 0.22, a = g.camYaw; c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(m, m, R, 0, TAU); c.clip(); c.fillStyle = '#164a66'; c.fillRect(0, 0, S, S); c.translate(m, m); c.rotate(a - Math.PI); c.scale(z * this.ms, z * this.ms); c.drawImage(this.map, -(p.x + HALF) / this.ms, -(p.z + HALF) / this.ms); c.restore();
    const ca = Math.cos(a - Math.PI), sa = Math.sin(a - Math.PI), dot = (x, zz, col, t) => { let dx = (x - p.x) * z, dy = (zz - p.z) * z, X = dx * ca - dy * sa, Y = dx * sa + dy * ca; const l = Math.hypot(X, Y); if (l > R - 14) { if (!t && col !== '#ffc53d' && col !== '#ff8fd0') return; X *= (R - 14) / l; Y *= (R - 14) / l; } c.beginPath(); c.arc(m + X, m + Y, t ? 15 : 9, 0, TAU); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = '#2a1016'; c.stroke(); if (t) { c.fillStyle = '#2a1016'; c.font = '700 21px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, m + X, m + Y + 1); } }; this.blips(g, dot);
    c.save(); c.translate(m, m); c.rotate(a - g.player.yaw); c.beginPath(); c.moveTo(0, -20); c.quadraticCurveTo(6, -4, 27, 3); c.quadraticCurveTo(10, 5, 5, 8); c.lineTo(7, 19); c.lineTo(-7, 19); c.lineTo(-5, 8); c.quadraticCurveTo(-10, 5, -27, 3); c.quadraticCurveTo(-6, -4, 0, -20); c.fillStyle = '#fff3dc'; c.strokeStyle = '#2a1016'; c.lineWidth = 4; c.stroke(); c.fill(); c.restore();
    const arc = (r, f, a0, a1, col) => { c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.arc(m, m, r, a0, a1, a1 < a0); c.strokeStyle = 'rgba(42,16,22,.6)'; c.stroke(); if (f > 0.01) { c.beginPath(); c.arc(m, m, r, a0, a0 + (a1 - a0) * f, a1 < a0); c.strokeStyle = col; c.stroke(); } }; arc(196, g.focus, Math.PI * 0.72, Math.PI * 0.28, '#ffc53d');
    { let X = -sa * -(R - 2) * -1, Y = -ca * (R - 2); X = sa * (R - 2); c.fillStyle = '#fff3dc'; c.strokeStyle = '#2a1016'; c.lineWidth = 5; c.font = '700 28px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText('N', m + X, m + Y); c.fillText('N', m + X, m + Y); }
  }
  bigMap(g) { const cv = this.el.big, c = cv.getContext('2d'), S = 900, k = S / WORLD, q = (w) => (w + HALF) * k; c.drawImage(this.map, 0, 0, S, S); const dot = (x, z, col, t) => { c.beginPath(); c.arc(q(x), q(z), t ? 14 : 8, 0, TAU); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = '#2a1016'; c.stroke(); if (t) { c.fillStyle = '#2a1016'; c.font = '700 19px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, q(x), q(z) + 1); } }; c.font = '700 27px "Oleo Script", Georgia, serif'; c.textAlign = 'center'; c.lineWidth = 6; c.strokeStyle = 'rgba(42,16,22,.75)'; c.fillStyle = '#fff3dc'; for (const [t, x, z] of [['Downtown', -120, -760], ['Plover Park', -120, 330], ['Neon Shore', -1500, -500], ['Little Roost', 560, 760], ['Gullet Harbor', -300, 1420], ['Lantern Key', -2150, -960], ['Mount Talon', 2650, -960], ['Hollow Meadows', 1500, 1350], ['The Aerie', 1640, -190], ['The Keys', -2300, 1800], ['Sundown Bay', -2000, 200]]) { c.strokeText(t, q(x), q(z)); c.fillText(t, q(x), q(z)); } this.blips(g, dot); const p = g.player.pos; dot(p.x, p.z, '#ff5d4a', ''); }
}

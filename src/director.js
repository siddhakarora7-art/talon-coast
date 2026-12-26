// Cutscenes: beats with a camera, a line, body language and sometimes a question for the player.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth } from './util.js';
import { heightAt } from './terrain.js';
const V3 = THREE.Vector3, $ = (id) => document.getElementById(id);
export const WHO = { Mags: 'mags', River: 'river', Sol: 'sol', Juno: 'juno', You: 'you' };

export class Director {
  constructor(game) { this.g = game; this.on = false; this.fade = 0; this.c = { pos: new V3(), look: new V3(), fov: 40, dof: 0, at: 5 }; this.a = new V3(); this.b = new V3(); this.v = new V3(); this.d = new V3(); this.p = new V3(); this.box = $('choose'); this.cap = $('says'); this.t = 0; this.key = new THREE.PointLight(0xffdcb4, 0, 16, 1.6); game.scene?.add(this.key); $('skip').addEventListener('click', () => this.skip()); $('view').addEventListener('click', () => { if (this.on) this.tap = true; }); }

  /** beats: [{ say, shot, d, act, run, ask, each, title }]; o: { hour, setup, end, soft, side, view } */
  play(beats, o = {}) {
    const g = this.g; this.beats = beats.slice(); this.o = o; this.i = -1; this.on = true; this.wait = null; this.leaving = false; this.side = o.side || 1; this.lastShot = ''; g.state = 'scene'; g.hud.hush(); g.job = { name: '', text: '' }; this.tap = false; $('skip').hidden = !!o.noskip; document.body.classList.add('scene'); this.last = null; g.hud.hint(''); g.hud.el.banner.className = ''; g.hud.el.feed.replaceChildren();
    const go = () => { o.setup?.(); if (o.hour != null) { g.sky.hour = o.hour; g.sky.envAt = -1; g.sky.frame = 0; } this.next(); this.fade = o.soft ? 0 : 1; this.fadeTo = 0; this.arm = null; };
    if (o.soft) go(); else { this.fadeTo = 1; this.arm = go; if (o.now) { this.fade = 1; } }
  }
  who(k) { const g = this.g; if (k === 'you') return { pos: g.player.pos, head: this.v.copy(g.player.pos).setY(g.player.pos.y + (g.player.perched ? 0.80 : 0.10)).clone(), e: g.eagle }; if (k === 'mags') return { pos: g.mags.pos, head: g.mags.headPos.clone(), m: g.mags }; const m = g.mates[k]; return { pos: m.pos, head: m.head.clone(), e: m.e, mate: m }; }

  next() {
    const b = this.beat = this.beats[++this.i], g = this.g; if (!b) { this.leave(); return; } this.t = 0; this.tap = false; b.run?.(g);
    if (b.act) for (const k in b.act) { const q = this.who(k), [n, s] = [].concat(b.act[k]); if (n === 'screech') { q.e.screech(); g.audio.screech(); } else q.e?.gesture(n, 0, s || 1); }
    let sp = null; if (b.say) { const i = b.say.indexOf(':'), name = b.say.slice(0, i); sp = WHO[name]; g.hud.line(name, b.say.slice(i + 1).trim()); this.len = Math.max(2.3, 1.35 + b.say.length * 0.056); const q = sp && this.who(sp); if (q?.e) q.e.talk = this.len * 0.72; if (q?.m) q.m.talk = this.len * 0.72; g.audio.voice?.(sp); } else { if (!b.keep) g.hud.line(); this.len = b.d ?? 2.5; } if (b.d) this.len = Math.max(this.len, b.d); if (b.title) g.hud.banner(b.title[0], b.title[1], 'chapter'); else if (g.hud.el.banner.className === 'on chapter') g.hud.el.banner.className = 'chapter';
    const shot = b.shot || (sp && this.last !== sp ? (sp === 'you' || this.i % 4 !== 3 ? `on:${sp}` : 'two') : this.lastShot ? null : 'two'); if (sp) this.last = sp; if (shot) this.cut(shot); if (b.ask) this.ask(b.ask);
  }

  // ---------- cameras ----------
  cut(s) {
    const g = this.g, c = this.c, from = c.pos.clone(); this.lastShot = s; g.pipe.cut = true; this.s0 = this.g.t; this.cam = null; if (typeof s === 'function') { this.cam = s; return; } if (typeof s === 'object') { c.pos.copy(s.pos); c.look.copy(s.look); c.fov = s.fov || 40; c.dof = s.dof || 0; c.at = s.at || c.pos.distanceTo(c.look); this.push = s.push ?? 0.05; this.slide = s.slide || 0; this.base = c.pos.clone(); return; }
    const [k, w, o] = s.split(':'), other = o || (w && w !== 'you' ? 'you' : this.o.with || 'mags'), A = this.who(w || 'you'), B = this.who(w ? other : this.o.with || 'mags'), f = this.o.view || this.a.set(-1, 0, 0); const F = new V3().copy(f).setY(0).normalize(), axis = new V3().subVectors(B.head, A.head).setY(0), sep = Math.max(0.6, axis.length()); axis.normalize(); const P = new V3(axis.z, 0, -axis.x); if (P.dot(F) < 0) P.negate(); const mid = new V3().addVectors(A.head, B.head).multiplyScalar(0.5); c.dof = 1; this.push = 0.045; this.slide = 0.05;
    const small = w === 'mags' ? 0.62 : 1;
    if (k === 'on') { c.pos.copy(A.head).addScaledVector(P, 1.75 * small).addScaledVector(axis, 1.15 * small); c.pos.y += 0.06; c.look.copy(A.head).addScaledVector(axis, 0.10); c.look.y -= 0.10 * small; c.fov = 27; c.dof = small < 1 ? 0.45 : 0.7; }
    else if (k === 'over') { c.pos.copy(B.head).addScaledVector(axis, 0.95).addScaledVector(P, 1.02); c.pos.y += 0.22; c.look.copy(A.head).addScaledVector(P, 0.10); c.look.y -= 0.10; c.fov = 27; c.dof = 0.7; }
    else if (k === 'two') { c.pos.copy(mid).addScaledVector(P, sep * 0.9 + 2.1).addScaledVector(axis, 0.35); c.pos.y += 0.02; c.look.copy(mid); c.look.y -= 0.20; c.fov = 33; c.dof = 0.8; }
    else if (k === 'low') { c.pos.copy(mid).addScaledVector(P, sep * 0.6 + 1.9).addScaledVector(axis, -0.5); c.pos.y -= 0.55; c.look.copy(mid); c.look.y += 0.18; c.fov = 40; c.dof = 0.6; }
    else if (k === 'view') { c.pos.copy(mid).addScaledVector(F, -3.3).addScaledVector(axis, 0.3); c.pos.y += 0.42; c.look.copy(mid).addScaledVector(F, 12); c.look.y += 0.15; c.fov = 42; c.dof = 0; this.push = 0.02; }
    else { c.pos.copy(mid).addScaledVector(P, 9).addScaledVector(axis, 3.5); c.pos.y += 2.2; c.look.copy(mid); c.look.y += 0.4; c.fov = 40; c.dof = 0.25; this.push = 0.06; this.slide = 0.4; }
    // Do not film through walls or the hillside
    const dir = this.d.subVectors(c.pos, c.look), L = dir.length(); dir.normalize(); const hit = g.solids.ray(c.look, dir, L + 0.3); if (hit < L + 0.2 && hit > 0.6) c.pos.copy(c.look).addScaledVector(dir, hit - 0.3); const gy = Math.max(heightAt(c.pos.x, c.pos.z), 0) + 0.24; if (c.pos.y < gy) c.pos.y = gy; c.at = c.pos.distanceTo(k === 'on' || k === 'over' ? A.head : mid); this.base = c.pos.clone(); this.perp = axis; 
  }
  camera(cam, dt) {
    const c = this.c, t = this.g.t - (this.s0 || 0); if (this.cam) { this.cam(t, c, dt); } else if (this.base) { const k = 1 - Math.exp(-t * 0.22); this.d.subVectors(c.look, this.base); c.pos.copy(this.base).addScaledVector(this.d, k * this.push * 2.4); if (this.perp) c.pos.addScaledVector(this.perp, k * this.slide * 2); }
    { const h = this.g.sky.hour, dk = Math.max(this.o.key || 0, (this.o.storm || 0) * 0.8, smooth(17.95, 19.2, h), smooth(7.6, 6.2, h)); this.d.subVectors(c.look, c.pos); const D = Math.min(this.d.length(), 7); this.d.normalize(); this.key.position.copy(c.pos).addScaledVector(this.d, D * 0.25); this.key.position.y += 0.5 + D * 0.35; this.key.position.x += this.d.z * D * 0.45; this.key.position.z -= this.d.x * D * 0.45; this.key.intensity = dk * (0.55 + D * D * 0.42); } const T = this.g.t; cam.position.copy(c.pos); cam.position.x += Math.sin(T * 0.9) * 0.006 + Math.sin(T * 2.3) * 0.002; cam.position.y += Math.sin(T * 1.13 + 1) * 0.007; cam.up.set(0, 1, 0); cam.lookAt(c.look); if (c.roll) cam.rotateZ(c.roll); { const as = innerWidth / innerHeight; cam.fov = as > 1.15 ? c.fov : Math.min(84, 114.59 * Math.atan((Math.tan(c.fov * 0.008727) * 1.2) / as)); } const L = this.g.pipe.look; L.dof = c.dof; L.dofAt = c.at;
  }

  // ---------- choices ----------
  ask(list) { this.wait = list; this.box.replaceChildren(...list.map((q, i) => { const b = document.createElement('button'); const k = document.createElement('kbd'); k.textContent = i + 1; b.append(k, document.createTextNode(q.t)); b.addEventListener('click', () => this.pick(i)); return b; })); this.box.hidden = false; }
  pick(i) {
    const q = this.wait?.[i]; if (!q || !this.on) return; this.wait = null; this.box.hidden = true; const g = this.g; g.audio.tone?.(520, 780, 0.12, 0.08, 'triangle'); if (q.bond) { for (const k in q.bond) { const n = q.bond[k]; if (!n) continue; g.save.bond[k] = (g.save.bond[k] || 0) + n; g.toast(`${WHOSE[k]} ${n > 1 ? 'will remember that' : 'liked that'}`, '', 'good'); } g.store(); } q.run?.(g); if (q.then) this.beats.splice(this.i + 1, 0, ...[].concat(q.then).map((b) => (typeof b === 'string' ? { say: b } : b))); $('view').focus(); this.next();
  }

  skip() { if (!this.on || this.arm || this.leaving) return; if (this.o.noskip) return; // jump ahead to the next question, or the end
    let i = this.i; if (this.wait) return; while (++i < this.beats.length) { const b = this.beats[i]; if (b.ask || b.must) break; if (b.run) b.run(this.g); } this.i = i - 1; this.next(); }
  leave() { if (this.o.soft || this.o.cutOut) { this.finish(); return; } this.leaving = true; this.fadeTo = 1; }
  finish() { const g = this.g, o = this.o; this.on = false; this.leaving = false; this.beat = null; this.key.intensity = 0; document.body.classList.remove('scene'); g.hud.line(); this.box.hidden = true; g.pipe.look.dof = 0; g.pipe.cut = true; g.state = 'play'; g.player.lookAt = null; for (const q in g.once) delete g.once[q]; g.player.crouch = 0; g.camYaw = g.player.yaw; g.camPitch = 0; g.orbX = g.orbY = 0; this.fadeTo = 0; o.end?.(g); }

  update(real, dt) {
    const rate = 1 / 0.38; if (this.fadeTo != null) { this.fade = this.fadeTo > this.fade ? Math.min(1, this.fade + real * rate) : Math.max(0, this.fade - real * rate * 0.75); } if (!this.on) return; const o = this.g.once;
    if (this.arm) { if (this.fade >= 1) this.arm(); return; } if (this.leaving) { if (this.fade >= 1) this.finish(); return; }
    const b = this.beat; if (!b) return; this.t += real; const adv = this.tap || o.Space || o.KeyE || o.Mouse0; if (this.wait) { for (let i = 0; i < 3; i++) if (o[`Digit${i + 1}`] || o[`Numpad${i + 1}`]) { for (const q in o) delete o[q]; this.pick(i); return; } } const sk = o.Enter; for (const q in o) delete o[q]; this.tap = false;
    if (b.each) { const r = b.each(this.t, dt, adv, this); if (r === true) { this.next(); return; } if (b.hold) return; } if (this.wait) return; if (sk) { this.skip(); return; } if (this.t > this.len || (adv && this.t > 0.35 && !b.hold)) this.next();
  }
}
const WHOSE = { river: 'River', sol: 'Sol', juno: 'Juno' };
export { smooth, lerp, clamp, damp };

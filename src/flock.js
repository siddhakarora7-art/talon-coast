// The other birds: three eagles with minds of their own, Mags the magpie, the egg and chick, and an old fishing net.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, wrapAngle, rng, TAU } from './util.js';
import { box, cyl, merge, propMat, patch } from './lib.js';
import { heightAt } from './terrain.js';
import { Eagle } from './eagle.js';
const V3 = THREE.Vector3;

export const CAST = {
  river: { name: 'River', scale: 1.34, line: 'A thief at the bay. Laughs first, steals second.' },
  sol: { name: 'Sol', scale: 1.36, line: 'Lives above the snow line. Counts wingbeats.' },
  juno: { name: 'Juno', scale: 1.40, line: 'Owns downtown, according to Juno.' },
};

export class Mate {
  constructor(scene, id) {
    Object.assign(this, { id, name: CAST[id].name, scene, pos: new V3(0, -900, 0), vel: new V3(), yaw: 0, pitch: 0, bank: 0, mode: 'off', off: new V3(4, 1, 1.5), t: Math.random() * 9, v: new V3(), w: new V3(), turn: 0, flapK: 0 });
    this.e = new Eagle(scene, id); this.e.root.scale.setScalar(CAST[id].scale); this.e.root.rotation.order = 'YXZ'; this.e.root.visible = false;
    this.a = { flap: 0, rate: 2.7, tuck: 0, fold: 0, bank: 0, pitch: 0, yaw: 0, legs: 0, grip: 0, stand: 0, brake: 0, headYaw: 0, headPitch: 0, fan: 0.25, load: 0, walk: 0, crouch: 0, level: 0, speed: 0 };
  }
  get speed() { return this.vel.length(); }
  get head() { return (this.v2 ||= new V3()).copy(this.pos).setY(this.pos.y + (this.mode === 'perch' ? 0.80 : 0.12)); }
  hide() { this.mode = 'off'; this.e.root.visible = false; this.look = null; }
  perch(x, y, z, yaw, snap = true) { this.mode = 'perch'; this.pos.set(x, y, z); this.yaw = yaw; this.vel.set(0, 0, 0); this.pitch = this.bank = 0; this.e.root.visible = true; if (snap) { const S = this.e.s; S.fold.x = S.stand.x = 1; S.fold.v = S.stand.v = 0; for (const k of ['amp', 'legs', 'brake', 'tuck', 'bank']) S[k].x = S[k].v = 0; } }
  /** Fly in formation: off is right, up, forward in metres */
  follow(right = 4, up = 1, fwd = 1.5) { this.off.set(right, up, fwd); if (this.mode !== 'follow') { this.mode = 'follow'; this.e.root.visible = true; } }
  path(points, speed, end, closed = false) { this.mode = 'path'; this.curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal'); this.curve.arcLengthDivisions = 500; this.len = this.curve.getLength(); this.s = 0; this.pace = speed; this.end = end; this.e.root.visible = true; this.pos.copy(points[0]); }
  puppet(fn) { this.mode = 'puppet'; this.fn = fn; this.e.root.visible = true; }

  update(dt, g) {
    if (this.mode === 'off') return; this.t += dt; const P = g.player, { pos, vel, a } = this, y0 = this.yaw;
    if (this.mode === 'perch') this.stand(dt, g);
    else if (this.mode === 'puppet') this.fn(dt, this);
    else {
      if (this.mode === 'follow') this.keep(dt, g, P); else this.along(dt, g);
      const sp = vel.length(); if (sp > 1) { const yaw = Math.atan2(vel.x, vel.z), dy = wrapAngle(yaw - this.yaw); this.yaw += dy * (1 - Math.exp(-7 * dt)); this.pitch = damp(this.pitch, Math.asin(clamp(vel.y / sp, -1, 1)) * (this.landing ? 0.2 : 1), 6, dt); }
      this.turn = damp(this.turn, -wrapAngle(this.yaw - y0) / Math.max(dt, 0.004), 5, dt); this.bank = damp(this.bank, clamp(this.turn * 0.66, -1.2, 1.2), 5, dt);
      // A tired eagle does not beat all day: a few strokes, then a glide
      const climb = vel.y * 0.10 + (this.acc || 0) * 0.07 + smooth(20, 13, sp) * 0.8, beat = Math.sin(this.t * 0.9) > 0.15 ? 0.75 : 0; this.flapK = damp(this.flapK, clamp(climb > 0.25 ? 0.7 + climb * 0.4 : this.pitch < -0.25 ? 0 : beat), 4, dt); const dive = this.pitch < -0.55 || sp > 58;
      Object.assign(a, { flap: this.landing ? 0.85 : dive ? 0 : this.flapK, rate: this.landing ? 3.3 : lerp(3.0, 2.3, clamp(sp / 45)), tuck: dive ? smooth(40, 62, sp) : smooth(40, 70, sp) * 0.5, fold: 0, stand: 0, brake: this.landing ? 1 : 0, legs: this.landing ? 0.65 : this.legsT > 0 ? 1 : 0, grip: this.carrying ? 1 : 0, bank: clamp(this.turn * 0.7, -1, 1), pitch: clamp(vel.y * 0.03, -1, 1), yaw: clamp(-this.turn * 0.5, -1, 1), fan: this.landing ? 1 : 0.28 + Math.abs(this.turn) * 0.3, load: clamp(Math.abs(this.turn) * sp * 0.012), level: -this.bank * 0.72, walk: 0, crouch: 0, headPitch: 0.04, speed: sp });
      const to = this.look || (this.mode === 'follow' && P.pos); a.headYaw = to && Math.sin(this.t * 0.6) > -0.2 ? clamp(wrapAngle(Math.atan2(to.x - pos.x, to.z - pos.z) - this.yaw), -0.95, 0.95) * 0.8 : clamp(-this.turn * 0.3, -0.7, 0.7);
    }
    const r = this.e.root; r.position.copy(pos); if (!this.free) r.rotation.set(-this.pitch, this.yaw, this.bank); const far = pos.distanceTo(g.camera.position); r.visible = far < 420; if (far < 260 || (g.tick & 7) === 0) this.e.update(far < 260 ? dt : dt * 8, a);
    if (g.audio && a.flap > 0.3 && this.e.phase < (this.lp || 0) && far < 40) g.audio.flap(a.flap * 0.28); this.lp = this.e.phase;
  }

  stand(dt, g) {
    const { a, pos } = this; let hy = 0, hp = 0; if (this.look) { const L = this.look, dx = L.x - pos.x, dz = L.z - pos.z, h = Math.hypot(dx, dz), w = wrapAngle(Math.atan2(dx, dz) - this.yaw); hy = clamp(w, -1.15, 1.15); hp = clamp(-Math.atan2(L.y - (pos.y + 0.7), Math.max(h, 0.5)), -0.5, 0.7); if (this.turnTo && Math.abs(w) > 0.5) this.yaw += w * dt * 1.6; }
    this.turnTo && !this.look && (this.yaw += wrapAngle(this.turnTo - this.yaw) * dt * 3);
    Object.assign(a, { flap: 0, tuck: 0, fold: 1, stand: 1, brake: 0, legs: 0, grip: 0, bank: 0, pitch: 0, yaw: 0, fan: 0.12, load: 0, level: 0, headYaw: hy, headPitch: hp, walk: 0, crouch: this.crouch || 0, speed: 0 }); this.pitch = damp(this.pitch, 0, 9, dt); this.bank = damp(this.bank, 0, 9, dt);
    if (this.buddy && !g.player.perched && g.state === 'play') { this.wait = (this.wait || 0) + dt; this.crouch = this.wait > 0.25 ? 1 : 0; if (this.wait > 0.5) { this.wait = this.crouch = 0; this.mode = 'follow'; this.landing = false; this.vel.copy(g.player.vel).multiplyScalar(0.7); this.vel.y = 6; this.pos.y += 0.4; } } else this.wait = 0;
  }

  keep(dt, g, P) {
    const { pos, vel, off, v, w } = this, y = P.yaw, right = off.x + Math.sin(this.t * 0.37) * 0.9, up = off.y + Math.sin(this.t * 0.53) * 0.6, fwd = off.z + Math.sin(this.t * 0.29) * 1.4; let want;
    this.landing = false;
    if (P.perched && g.state !== 'down') {
      const sp = this.spot(g, P); v.copy(sp).sub(pos); const h = Math.hypot(v.x, v.z); this.landing = h < 26 && pos.y < sp.y + 24; if (h < 0.7 && Math.abs(v.y) < 0.9) { this.perch(sp.x, sp.y, sp.z, this.yaw, false); this.turnTo = P.yaw; this.look = null; g.audio.flap(0.5); return; }
      want = w.copy(v); want.y += h * 0.22; want.setLength(clamp(want.length() * 1.15, 2.2, 26)); vel.lerp(want, 1 - Math.exp(-(this.landing ? 3.4 : 2) * dt)); this.acc = 0;
    } else {
      v.set(P.pos.x - Math.cos(y) * right + Math.sin(y) * fwd, P.pos.y + up, P.pos.z + Math.sin(y) * right + Math.cos(y) * fwd).sub(pos); const d = v.length(); if (d > 420) { pos.set(P.pos.x - Math.sin(y) * 70, P.pos.y + 14, P.pos.z - Math.cos(y) * 70); vel.copy(P.vel); return; }
      want = w.copy(P.vel).addScaledVector(v, 1.25); const top = P.speed + 9 + d * 0.5, l = want.length(); if (l > top) want.multiplyScalar(top / l); if (l < 9) want.setLength(9); const s0 = vel.length(); vel.lerp(want, 1 - Math.exp(-2.6 * dt)); this.acc = (vel.length() - s0) / Math.max(dt, 0.004);
    }
    pos.addScaledVector(vel, dt); this.clear(dt, g);
  }
  spot(g, P) { const s = this.sp || (this.sp = new V3()); let best = 1e9; for (const [r, f] of [[1.5, 0.1], [-1.5, 0.1], [1.2, -1.1], [-1.2, -1.1], [0, 1.7], [0, -1.7]]) { const x = P.pos.x - Math.cos(P.yaw) * r + Math.sin(P.yaw) * f, z = P.pos.z + Math.sin(P.yaw) * r + Math.cos(P.yaw) * f, y = g.solids.floor(x, z, P.pos.y + 0.8), c = Math.abs(y - P.pos.y) * 4 + Math.abs(r - 1.5) * 0.02; if (c < best) { best = c; s.set(x, y, z); } } return s; }
  clear(dt, g) { const { pos, vel } = this, f = Math.max(0, heightAt(pos.x, pos.z)) + (this.landing ? 0 : 2.2); if (pos.y < f) { pos.y = f; vel.y = Math.max(vel.y, 1); } if (!this.landing && g.solids.inside(pos.x, pos.y, pos.z, 0.9)) { pos.y += 34 * dt; vel.y = Math.max(vel.y, 12); } }
  along(dt, g) {
    this.s += (typeof this.pace === 'function' ? this.pace(this, g) : this.pace) * dt; let u = this.s / this.len; if (u >= 1) { if (this.curve.closed) { this.s -= this.len; u = this.s / this.len; } else { const f = this.end; this.end = null; this.s = this.len; u = 1; if (f) { f(this); if (this.mode !== 'path') return; } } }
    const q = this.v, n = this.w; this.curve.getPointAt(u, q); this.curve.getTangentAt(u, n); const s0 = this.vel.length(), sp = typeof this.pace === 'function' ? this.pace(this, g) : this.pace; this.pos.copy(q); this.vel.copy(n).multiplyScalar(sp); this.acc = (sp - s0) / Math.max(dt, 0.004) * 0.2; this.landing = !!this.ghost && u > 0.80; if (this.side) { const y = Math.atan2(n.x, n.z); this.pos.x -= Math.cos(y) * this.side; this.pos.z += Math.sin(y) * this.side; } if (!this.ghost) { const f = Math.max(0, heightAt(q.x, q.z)) + 2; if (this.pos.y < f) this.pos.y = f; }
  }
}

// Overlapping contour feathers laid over an ellipsoid, all combed the same way
const PLUME = (() => { const p = [], c = [], id = [], R = [[0, 0.30, 0], [0.30, 0.46, 0.05], [0.66, 0.44, 0.07], [0.90, 0.24, 0.05], [1, 0, 0.02]]; R.forEach(([y, w, z], i) => { p.push(-w, y, 0, 0, y, z, w, y, 0); const s = 0.55 + y * 0.55; c.push(s * 0.9, s * 0.9, s * 0.9, s, s, s, s * 0.9, s * 0.9, s * 0.9); if (i) { const a = (i - 1) * 3, b = i * 3; id.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(id); g.computeVertexNormals(); return g; })();
let plumeMat; const plumes = (parent, list) => { plumeMat ||= patch(new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0.05, side: THREE.DoubleSide, vertexColors: true }), { fEmissive: 'totalEmissiveRadiance += vec3(0.008, 0.030, 0.060) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0) * 2.0;' }); const m = new THREE.InstancedMesh(PLUME, plumeMat, list.length), o = new THREE.Matrix4(), c = new THREE.Color(); list.forEach((q, i) => { m.setMatrixAt(i, o.makeBasis(q.X.multiplyScalar(q.w), q.Y.multiplyScalar(q.l), q.Z.multiplyScalar(q.l)).setPosition(q.p)); m.setColorAt(i, c.set(q.c)); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; };
const coat = (out, r, [cx, cy, cz], [sx, sy, sz], rx, n, len, paint, comb = [0, -0.42, -1]) => { const R = new THREE.Matrix4().makeRotationX(rx), N = new V3(), P = new V3(), D = new V3(...comb).normalize(); for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996; P.set(Math.cos(a) * q, y, Math.sin(a) * q); N.set(P.x / sx, P.y / sy, P.z / sz).normalize().transformDirection(R); P.multiply(new V3(sx, sy, sz)).applyMatrix4(R).add(new V3(cx, cy, cz)); const Y = D.clone().addScaledVector(N, -D.dot(N)); if (Y.lengthSq() < 0.02) continue; Y.normalize().addScaledVector(N, 0.16).normalize(); Y.x += r.range(-0.12, 0.12); Y.normalize(); const X = new V3().crossVectors(Y, N).normalize(), Z = new V3().crossVectors(X, Y), c = paint(P, r()); if (c == null) continue; const l = len * r.range(0.85, 1.2); out.push({ p: P.clone().addScaledVector(N, -0.002), X, Y, Z, l, w: l * 0.95, c }); } return out; };
const quill = (p, dir, up, l, w, c) => { const Y = new V3(...dir).normalize(), X = new V3().crossVectors(Y, new V3(...up)).normalize(), Z = new V3().crossVectors(X, Y); return { p: new V3(...p), X, Y, Z, l, w, c }; };

// Mags: black, white and permanently unimpressed
export class Magpie {
  constructor(scene) {
    const k = 0x0c0e14, wht = 0xf4f2ec, blue = 0x16406a, m = propMat({ rough: 0.42, metal: 0.12 }, { fEmissive: 'totalEmissiveRadiance += vec3(0.010, 0.030, 0.055) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0) * 2.0;' }), S = (x, y, z, sx, sy, sz, c, r = 0) => ({ g: new THREE.SphereGeometry(1, 20, 14), c, m: new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r, 0, 0)), new V3(sx, sy, sz)) });
    const mk = (p, parent) => { const q = new THREE.Mesh(merge(p), m); q.castShadow = q.receiveShadow = true; parent.add(q); return q; }, grp = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.order = 'YXZ'; parent.add(q); return q; };
    this.root = grp(0, 0, 0, scene); this.body = grp(0, 0.235, 0, this.root); mk([S(0, 0, 0, 0.082, 0.086, 0.144, k, -0.5), S(0, 0.070, 0.090, 0.058, 0.068, 0.064, k, -0.5)], this.body);
    const rq = rng(41), ink = (t) => [0x0b0d13, 0x10131c, 0x0d1220][(t * 3) | 0], bib = (p, t) => (p.y < 0.030 - p.z * 0.28 + (t - 0.5) * 0.02 && p.z > -0.11 ? (t > 0.5 ? 0xf6f3ec : 0xe6e2d8) : ink(t));
    plumes(this.body, coat(coat([], rq, [0, 0, 0], [0.086, 0.090, 0.148], -0.5, 640, 0.032, bib, [0, -0.85, -0.75]), rq, [0, 0.072, 0.092], [0.062, 0.072, 0.068], -0.5, 420, 0.023, (p, t) => ink(t), [0, -1, -0.45]));
    this.tail = grp(0, -0.035, -0.115, this.body); plumes(this.tail, [-3, -2, -1, 0, 1, 2, 3].map((i) => quill([i * 0.007, -Math.abs(i) * 0.005, 0.02], [i * 0.045, 0, -1], [0, 1, 0], 0.40 - Math.abs(i) * 0.055, 0.050, i % 2 ? 0x175a78 : 0x146a5c)));
    this.head = grp(0, 0.115, 0.115, this.body); plumes(this.head, coat([], rq, [0, 0.028, 0.012], [0.054, 0.052, 0.061], 0, 330, 0.021, (p, t) => (p.z > 0.060 || (Math.abs(p.x) > 0.034 && p.z > 0.020 && Math.abs(p.y - 0.040) < 0.016) ? null : ink(t)), [0, -0.1, -1])); mk([S(0, 0.028, 0.012, 0.0535, 0.0515, 0.060, k), { g: new THREE.ConeGeometry(0.019, 0.095, 10).rotateX(Math.PI / 2).scale(0.8, 1, 1), c: 0x17181c, m: new THREE.Matrix4().makeTranslation(0, 0.022, 0.108) }], this.head); const eye = [-1, 1].map((s) => S(s * 0.044, 0.040, 0.038, 0.0115, 0.0125, 0.0125, 0x2a1408)), gl = [-1, 1].map((s) => S(s * 0.053, 0.046, 0.043, 0.003, 0.003, 0.003, 0xffffff)); gl.forEach((q) => { q.e = 0.8; }); mk([...eye, ...gl], this.head);
    this.jaw = grp(0, 0.014, 0.060, this.head); mk([{ g: new THREE.ConeGeometry(0.014, 0.075, 8).rotateX(Math.PI / 2).scale(0.8, 0.6, 1), c: 0x1d1e22, m: new THREE.Matrix4().makeTranslation(0, -0.004, 0.036) }], this.jaw);
    this.wings = [-1, 1].map((s) => { const w = grp(s * 0.078, 0.035, 0.045, this.body); mk([S(s * 0.004, -0.012, -0.040, 0.015, 0.050, 0.100, k, -0.32)], w); const fl = []; for (let i = 0; i < 9; i++) fl.push(quill([s * (0.012 + i * 0.0008), -0.052 + i * 0.0085, -0.050 - i * 0.004], [s * 0.05, -0.34 + i * 0.012, -1], [s, 0.15, 0], 0.150 + i * 0.010, 0.040, i > 6 ? 0x15182a : i % 2 ? 0x1b5f9a : 0x16508a));
      plumes(w, coat(fl, rq, [s * 0.006, -0.010, -0.034], [0.019, 0.054, 0.098], -0.32, 260, 0.028, (p, t) => (p.y > -0.006 && p.z > -0.060 ? 0xf6f3ec : ink(t)), [0, -0.55, -1])); return w; });
    mk([-1, 1].flatMap((s) => [cyl(0.007, 0.006, 0.13, s * 0.034, 0.075, 0.005, 0x17181c, 0, 6), ...[-0.5, 0, 0.5].map((a) => box(0.008, 0.008, 0.05, s * 0.034 + Math.sin(a) * 0.02, 0.006, 0.022, 0x17181c, 0, a)), box(0.008, 0.008, 0.035, s * 0.034, 0.006, -0.018, 0x17181c)]), this.root);
    this.root.scale.setScalar(1.45); this.root.visible = false; this.t = 0; this.talk = 0; this.hop = 0; this.next = 2; this.lookAt = null; this.sy = 0; this.base = new V3(); this.wy = 0;
  }
  at(x, y, z, yaw) { this.base.set(x, y, z); this.yaw = yaw; this.root.visible = true; this.from = null; }
  hide() { this.root.visible = false; this.lookAt = null; }
  get pos() { return this.base; }
  get headPos() { return (this.hv ||= new V3()).copy(this.base).setY(this.base.y + 0.52); }
  update(dt) {
    if (!this.root.visible) return; const T = this.t += dt; this.talk = Math.max(0, this.talk - dt); this.next -= dt; if (this.next < 0) { this.next = 1.2 + ((T * 3.3) % 2.6); this.sy = [(-0.7), 0, 0.5, 0, 0.9, -0.3][Math.floor(T * 5) % 6]; this.sr = [0, 0.35, -0.3, 0][Math.floor(T * 7) % 4]; if (Math.floor(T * 3) % 3 === 0) this.hop = 1; }
    this.hop = Math.max(0, this.hop - dt * 3.6); const h = Math.sin(this.hop * Math.PI), tk = this.talk > 0; let hy = this.sy, hp = 0; if (this.lookAt) { hy = clamp(wrapAngle(Math.atan2(this.lookAt.x - this.base.x, this.lookAt.z - this.base.z) - this.yaw), -1.3, 1.3) + this.sy * 0.15; hp = clamp(-Math.atan2(this.lookAt.y - this.base.y - 0.45, 1.5), -0.5, 0.5); }
    this.root.position.copy(this.base).setY(this.base.y + h * 0.10); this.root.rotation.y = this.yaw + Math.sin(T * 0.7) * 0.06; this.body.rotation.x = -0.10 + h * 0.25 + (tk ? Math.sin(T * 9) * 0.05 : Math.sin(T * 1.7) * 0.02); this.head.rotation.set(damp(this.head.rotation.x, hp + (tk ? Math.sin(T * 7.3) * 0.12 : 0), 14, dt), damp(this.head.rotation.y, hy, 14, dt), damp(this.head.rotation.z, this.sr || 0, 12, dt)); this.jaw.rotation.x = tk ? Math.max(0, Math.sin(T * 19)) * 0.5 : 0.03; this.tail.rotation.x = 0.30 + h * 0.5 + (tk ? Math.sin(T * 8) * 0.10 : Math.sin(T * 1.1) * 0.05); this.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (h * 0.7 + (tk && Math.sin(T * 2.1) > 0.86 ? 0.5 : 0)); });
  }
}

// The egg and what comes out of it
export class Family {
  constructor(scene) {
    this.egg = new THREE.Mesh(new THREE.SphereGeometry(0.16, 30, 22), patch(new THREE.MeshStandardMaterial({ color: 0xf3e8d2, roughness: 0.42 }), { vPars: 'varying vec3 vE;', vMain: 'transformed.y *= 1.0 + 0.32 * smoothstep(-0.16, 0.16, position.y); transformed.xz *= 1.0 - 0.12 * smoothstep(0.0, 0.16, position.y); vE = position;', fPars: 'varying vec3 vE;', fColor: 'float sp = texture2D(uNoiseTex, vE.xy * 2.6 + vE.z * 1.7).g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.28, 0.16), smoothstep(0.60, 0.72, sp) * 0.75);' })); this.egg.castShadow = this.egg.receiveShadow = true; this.egg.rotation.set(0.5, 0, 0.35); this.egg.visible = false; scene.add(this.egg);
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; scene.add(g); this.chick = g; g.visible = false;
    // Down is drawn as stacked shells, so it reads as soft fluff even in a close-up
    const N = 22, ball = new THREE.SphereGeometry(1, 40, 28), furs = {}, fur = (dens, face) => (furs[dens + ':' + face] ||= patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { uniforms: { uFace: { value: face } }, defines: { SHELLS: N.toFixed(1), DENS: dens.toFixed(1) },
      vPars: 'varying vec3 vDir; varying float vS;', vMain: 'vDir = position; vS = float(gl_InstanceID) / (SHELLS - 1.0); transformed.y -= vS * vS * 0.07;',
      fPars: `varying vec3 vDir; varying float vS; uniform float uFace;
        float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`,
      fColor: `{ vec3 d = normalize(vDir), q = d * DENS + 40.0, id = floor(q); float h = 0.45 + 0.55 * h31(id), mask = uFace * (1.0 - smoothstep(0.30, 0.62, length(vec2(abs(d.x) - 0.36, d.y - 0.06)))) * step(0.0, d.z); mask = max(mask, uFace * smoothstep(0.80, 0.97, d.z)); h *= 1.0 - 0.80 * mask;
        if (vS > 0.01 && (vS > h || length(fract(q) - 0.5) > 0.62 * (1.0 - vS / h) + 0.10)) discard;
        float tone = h31(id + 7.0); diffuseColor.rgb *= mix(0.50, 1.06, vS) * mix(0.86, 1.08, tone); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.38, 0.35), mask * 0.40); }` }));
    const fuzz = (parent, rx, ry, rz, col, dens = 26, face = 0, len = 0.034) => { const m = new THREE.InstancedMesh(ball, fur(dens, face), N), o = new THREE.Object3D(), c = new THREE.Color(col); for (let i = 0; i < N; i++) { const e = (i / (N - 1)) * len; o.scale.set(rx * 0.94 + e, ry * 0.94 + e, rz * 0.94 + e); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); } m.receiveShadow = true; const core = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); core.scale.set(rx, ry, rz); core.castShadow = true; parent.add(m, core); };
    fuzz(g, 0.140, 0.150, 0.152, 0xd6cdc2, 26); const h = this.chickHead = new THREE.Group(); h.position.set(0, 0.192, 0.058); h.rotation.order = 'YXZ'; g.add(h); fuzz(h, 0.104, 0.098, 0.102, 0xe9e2d8, 24, 1, 0.026);
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x120c09, roughness: 0.05, clearcoat: 1 }), shine = new THREE.MeshBasicMaterial({ color: 0xffffff }), bk = new THREE.MeshStandardMaterial({ color: 0x2e2b2b, roughness: 0.32, side: THREE.DoubleSide }), gape = new THREE.MeshStandardMaterial({ color: 0xf0b040, roughness: 0.5 });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0255, 22, 16), dark); e.position.set(s * 0.058, 0.012, 0.082); h.add(e); const hl = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 8), shine); hl.position.set(s * 0.066, 0.023, 0.103); h.add(hl); const cn = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8).scale(1, 0.6, 1.5), gape); cn.position.set(s * 0.017, -0.026, 0.104); h.add(cn); const st = new THREE.Group(); st.position.set(s * 0.128, 0.02, 0.01); g.add(st); fuzz(st, 0.030, 0.066, 0.076, 0xd6cdc2, 15, 0, 0.022); (this.stubs ||= []).push(st); }
    for (const s of [-1, 1]) { const ft = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 8).scale(1, 0.45, 1.6), gape); ft.position.set(s * 0.062, -0.140, 0.085); g.add(ft); }
    // Hooked little beak
    const hook = (r0, L, bend, seg = 9) => { const P0 = [], ix = []; for (let i = 0; i <= seg; i++) { const t = i / seg, r1 = r0 * Math.pow(1 - t, 0.62) + 0.0008, y = -bend * t * t, z = L * Math.sin(t * 1.35) / Math.sin(1.35); for (let j = 0; j < 12; j++) { const a = (j / 12) * 6.28318; P0.push(Math.cos(a) * r1 * 0.80, y + Math.sin(a) * r1, z); } } for (let i = 0; i < seg; i++) for (let j = 0; j < 12; j++) { const a0 = i * 12 + j, b0 = i * 12 + ((j + 1) % 12); ix.push(a0, b0, a0 + 12, b0, b0 + 12, a0 + 12); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); q.setIndex(ix); q.computeVertexNormals(); return q; };
    const up = new THREE.Mesh(hook(0.024, 0.056, 0.030), bk); up.position.set(0, -0.010, 0.096); h.add(up); this.cj = new THREE.Group(); this.cj.position.set(0, -0.026, 0.094); h.add(this.cj); const lo = new THREE.Mesh(hook(0.015, 0.040, 0.004), bk); this.cj.add(lo); const tg = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 8).scale(0.9, 0.5, 2.2), new THREE.MeshStandardMaterial({ color: 0xe8707a, roughness: 0.4 })); tg.position.set(0, 0.008, 0.014); this.cj.add(tg); this.t = 0; this.cheep = 0;
  }
  place(x, y, z, yaw = 0) { this.at = new V3(x, y, z); this.egg.position.set(x, y + 0.12, z); this.chick.position.set(x, y + 0.13, z); this.chick.rotation.y = yaw; }
  update(dt) { const T = this.t += dt; if (this.egg.visible) this.egg.rotation.z = 0.35 + (this.rock ? Math.sin(T * 9) * 0.10 * Math.max(0, Math.sin(T * 1.6)) : 0); if (!this.chick.visible) return; this.cheep = Math.max(0, this.cheep - dt); const c = this.cheep > 0 ? 1 : 0, q = Math.sin(T * 13); this.chick.position.y = this.at.y + 0.13 + Math.abs(Math.sin(T * 3.1)) * 0.012 + c * Math.abs(q) * 0.02; this.chick.rotation.z = Math.sin(T * 1.7) * 0.07; this.chickHead.rotation.set(-0.25 * c + Math.sin(T * 1.3) * 0.12, Math.sin(T * 0.9) * 0.45, Math.sin(T * 1.1) * 0.12); this.cj.rotation.x = c * (0.35 + 0.35 * q); this.stubs.forEach((s, i) => { s.rotation.z = (i ? 1 : -1) * (0.15 + c * (0.5 + 0.4 * Math.sin(T * 24))); }); }
}

/** An old fishing net, washed up by the storm with somebody in it. Three ropes hold it down. */
export class Tangle {
  constructor(scene) {
    const rope = 0xb79a6a, net = 0x4f8f86, wood = 0x7a6552, mat = propMat({ rough: 0.9 }), tube = (pts, r, c, n = 10) => ({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 5), c }), at = (th, ph, k = 1) => { const w = 1 + 0.07 * Math.sin(th * 3 + ph * 4) + 0.05 * Math.sin(th * 7 - ph * 5); return new V3(Math.sin(ph) * Math.cos(th) * 1.45 * w * k, 0.06 + Math.cos(ph) * 1.62 * w * k, Math.sin(ph) * Math.sin(th) * 1.45 * w * k); };
    const base = [cyl(0.10, 0.17, 5.6, -0.5, 0.75, -1.35, wood, 0, 10, 0.12, 1.32), cyl(0.05, 0.08, 2.6, 1.3, 0.5, -1.2, wood, 0, 8, 0.7, -0.75), cyl(0.06, 0.09, 3.2, -1.9, 0.35, 0.8, wood, 0, 8, 1.1, 0.5)]; for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 1.6 + (i % 5) * 0.42; base.push(cyl(0.02, 0.035, 0.7 + (i % 4) * 0.2, Math.cos(a) * d, 0.05, Math.sin(a) * d, i % 3 ? wood : 0x5d6b3c, 0, 5, 1.5, a)); }
    this.g = new THREE.Group(); const b = new THREE.Mesh(merge(base), mat); b.castShadow = b.receiveShadow = true; this.g.add(b);
    this.parts = [0, 1, 2].map((k) => { const p = [], t0 = (k * TAU) / 3 + 0.35, t1 = t0 + TAU / 3; for (let i = 0; i <= 7; i++) { const th = t0 + ((t1 - t0) * i) / 7; p.push(tube([0.12, 0.5, 0.9, 1.25, 1.6].map((ph) => at(th + Math.sin(ph * 5) * 0.05, ph)), 0.011, net, 12)); } for (let j = 1; j <= 7; j++) { const ph = 0.12 + (j / 7) * 1.48; p.push(tube([0, 0.25, 0.5, 0.75, 1].map((q) => at(t0 + (t1 - t0) * q, ph + Math.sin(q * 9 + j) * 0.03)), 0.011, net, 12)); }
      const m = (t0 + t1) / 2, top = at(m, 0.75, 1.03), foot = new V3(Math.cos(m) * 2.7, 0.08, Math.sin(m) * 2.7), mid = top.clone().lerp(foot, 0.5); mid.y -= 0.12; p.push(tube([at(m, 0.1, 1.04), top, mid, foot], 0.036, rope, 16), cyl(0.06, 0.08, 0.5, foot.x, 0.12, foot.z, wood, 0, 7)); for (const [q, c] of [[0.35, 0xff7a2a], [0.8, 0xfff0d8]]) { const f = at(t0 + (t1 - t0) * q, 1.35, 1.06); p.push({ g: new THREE.SphereGeometry(0.13, 14, 10).translate(f.x, f.y, f.z), c }); }
      const mesh = new THREE.Mesh(merge(p), mat); mesh.castShadow = true; mesh.userData = { hold: top.clone(), v: null }; this.g.add(mesh); return mesh; });
    this.g.visible = false; scene.add(this.g); this.jolt = 0; this.pos = new V3();
  }
  at(x, y, z) { this.pos.set(x, y, z); this.g.position.copy(this.pos); this.g.visible = true; this.g.rotation.set(0, 0, 0); for (const m of this.parts) { m.visible = true; m.userData.v = null; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); } }
  hold(k) { return this.parts[k].userData.hold.clone().add(this.pos); }
  snap(k) { const m = this.parts[k], h = m.userData.hold; m.userData.v = new V3(h.x * 3.2, 6.5, h.z * 3.2); this.jolt = 1; }
  hide() { this.g.visible = false; }
  update(dt) { if (!this.g.visible) return; this.jolt = Math.max(0, this.jolt - dt * 2); for (const m of this.parts) { const v = m.userData.v; if (!v) { m.rotation.z = Math.sin(this.jolt * 30) * this.jolt * 0.06; continue; } v.y -= 13 * dt; m.position.addScaledVector(v, dt); m.rotation.x += dt * 1.8; m.rotation.z += dt * 1.3; if (m.position.y < -14) m.visible = false; } }
}

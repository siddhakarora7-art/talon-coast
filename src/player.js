// Flight: hold nothing and the eagle cruises level. Tap once to swoop on something, tap once to land. Walls and hills are steered around.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, wrapAngle, TAU } from './util.js';
import { heightAt } from './terrain.js';
const V3 = THREE.Vector3, D = Math.PI / 180, CRUISE = 34, FAST = 62, RUSH = 98, TOP = 126;
const WANTED = new Set(['lock', 'stick', 'egg', 'parcel']); // story items can be locked on to from any side

export class Player {
  constructor(eagle, solids, fx, audio) {
    Object.assign(this, { eagle, solids, fx, audio }); this.pos = new V3(); this.vel = new V3(); this.dir = new V3(0, 0, 1); this.yaw = -Math.PI / 2; this.pitch = 0; this.bank = 0; this.speed = 0; this.perched = true; this.rolling = 0; this.rollDir = 1; this.striking = false; this.pull = 0; this.walk = 0; this.takeoff = 0; this.crouch = 0; this.target = null; this.near = 0; this.passenger = null; this.rushing = false; this.lock = null; this.lockT = 0; this.landing = null; this.bumpT = 0; this.beat = 0;
    this.a = { flap: 0, rate: 2.6, tuck: 0, fold: 1, bank: 0, pitch: 0, yaw: 0, legs: 0, grip: 0, stand: 1, brake: 0, headYaw: 0, headPitch: 0, fan: 0.2, load: 0, walk: 0, crouch: 0, level: 0 }; this.v = new V3(); this.w = new V3(); eagle.root.rotation.order = 'YXZ'; this.lastPhase = 0;
  }
  place(x, y, z, yaw) { this.pos.set(x, y, z); this.yaw = yaw; this.pitch = this.bank = this.speed = 0; this.perched = true; this.vel.set(0, 0, 0); this.takeoff = 0; this.lock = this.landing = null; this.go = false; }
  launch() { this.perched = false; this.go = false; this.takeoff = 0.9; this.speed = 15; this.pitch = 34 * D; this.pos.y += 0.5; this.crouch = 0; this.audio.flap(1.4); this.fx.burst(this.pos, 10, 2.5, { life: 1.1, s0: 0.2, s1: 1.0, c: [0.8, 0.72, 0.6], a: 0.3, drag: 2 }); }

  score(g) { // lower is better; Infinity means out of reach
    const special = WANTED.has(g.kind), who = g.kind === 'person'; if (who && this.noRides) return Infinity; if (g.d > (special ? 170 : who ? 70 : 105)) return Infinity; const v = this.v.set(g.x - this.pos.x, g.y - this.pos.y, g.z - this.pos.z), l = v.length() || 1, dot = v.dot(this.dir) / l; if (!special && dot < (l < 10 ? -0.3 : 0.22)) return Infinity; let s = l * (1.75 - dot); if (this.target && g.src === this.target.src) s *= 0.65; if (special) s *= 0.4; if (who) s *= 1.7; return s;
  }
  pick(life) { let best = null, bs = Infinity; for (const g of life.grab) { const s = this.score(g); if (s < bs) { bs = s; best = g; } } this.target = best; return best; }
  clear(x, y, z) { const v = this.w.set(x - this.pos.x, y - this.pos.y, z - this.pos.z), l = v.length(); return l < 3 || this.solids.ray(this.pos, v.divideScalar(l), l) > l - 1.6; }
  acquire(life) { // the best thing with nothing in the way
    const l = life.grab.map((g) => [this.score(g), g]).filter((q) => q[0] < Infinity).sort((a, b) => a[0] - b[0]).slice(0, 5); return (l.find(([, g]) => WANTED.has(g.kind) || this.clear(g.x, g.y + 0.6, g.z)) || [])[1] || null;
  }

  /** Where one tap of the land key takes you: a story spot if one is close, otherwise the first flat, open place ahead */
  findLanding(game) {
    const { pos } = this, S = this.solids, spots = [game.active && game.step?.land, game.city.landmarks.nest, ...game.fences].filter(Boolean); let best = null, bd = 190; for (const q of spots) { const d = Math.hypot(q.x - pos.x, q.z - pos.z), y = S.floor(q.x, q.z, q.y > 1 ? q.y + 1.5 : 2000); if (d < bd && pos.y > y - 12) { bd = d; best = new V3(q.x, y, q.z); } } if (best) return best;
    const at = (d, an) => { const x = pos.x + Math.sin(this.yaw + an) * d, z = pos.z + Math.cos(this.yaw + an) * d, y = S.floor(x, z, pos.y + 1), h = heightAt(x, z); if (y < 0.35 || y > pos.y + 3) return null; if (y - h < 0.4 && Math.abs(heightAt(x + 1.5, z) - heightAt(x - 1.5, z)) + Math.abs(heightAt(x, z + 1.5) - heightAt(x, z - 1.5)) > 3.4) return null; for (const [a, b] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) if (Math.abs(S.floor(x + a, z + b, y + 1.2) - y) > 0.9) return null; return this.clear(x, y + 1.1, z) ? new V3(x, y, z) : null; };
    const near = 14 + Math.max(0, pos.y - Math.max(0, heightAt(pos.x, pos.z))) * 0.75; for (let d = near; d < near + 190; d += 9) for (const an of [0, 0.2, -0.2, 0.45, -0.45, 0.8, -0.8]) { const q = at(d, an); if (q) return q; } return null;
  }

  update(dt, inp, life, game) {
    const { pos, dir, a } = this; this.rolling = Math.max(0, this.rolling - dt); this.pull = Math.max(0, this.pull - dt); this.takeoff = Math.max(0, this.takeoff - dt); this.near = Math.max(0, this.near - dt); this.bumpT = Math.max(0, this.bumpT - dt);
    if (this.puppet) { this.striking = false; this.target = this.lock = this.landing = null; this.puppet(dt, this); if (!this.free) this.dir.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); this.vel.copy(this.dir).multiplyScalar(this.speed); } else if (this.perched) { this.rushing = false; this.ground(dt, inp, game); } else this.fly(dt, inp, life, game);
    const e = this.eagle, r = e.root; r.position.copy(pos); const roll = this.rolling > 0 ? this.rollDir * smooth(0, 1, 1 - this.rolling / 0.7) * TAU : 0; if (!this.free) { // the air is never still: small slips, dips and rolls the eagle keeps correcting
      const T = this.airT = (this.airT || 0) + dt, k = this.airK = damp(this.airK || 0, this.perched || this.puppet ? 0 : this.lock || this.landing ? 0.35 : 1, 2.5, dt), h = 0.55 + clamp(this.speed / 70) * 0.6, slow = this.perched ? 0 : smooth(26, 11, this.speed) * 0.20;
      r.rotation.set(-this.pitch - slow * k + k * h * (Math.sin(T * 1.13) * 0.020 + Math.sin(T * 2.71 + 1) * 0.011), this.yaw + k * h * (Math.sin(T * 0.83 + 2) * 0.020 + Math.sin(T * 1.97) * 0.009), this.bank + roll + k * h * (Math.sin(T * 0.97 + 4) * 0.050 + Math.sin(T * 2.23) * 0.026)); r.position.y += k * h * (Math.sin(T * 1.31) * 0.05 + Math.sin(T * 0.61) * 0.07); }
    e.update(dt, a); if (a.flap > 0.25 && !this.perched && e.phase < this.lastPhase) this.audio.flap(clamp(a.flap) * 0.8); this.lastPhase = e.phase;
  }

  ground(dt, inp, game) {
    const { a, pos } = this; this.lock = this.landing = null; this.target = null; this.yaw -= inp.x * 2.6 * dt; const fwd = inp.y > 0.1 ? inp.y : inp.y < -0.1 ? inp.y * 0.5 : 0; this.walk = damp(this.walk, fwd, 9, dt); if (Math.abs(this.walk) > 0.03) { const nx = pos.x + Math.sin(this.yaw) * this.walk * 3.0 * dt, nz = pos.z + Math.cos(this.yaw) * this.walk * 3.0 * dt; if (!this.solids.inside(nx, pos.y + 0.6, nz, 0.25) && heightAt(nx, nz) - pos.y < 0.7) { pos.x = nx; pos.z = nz; } }
    const f = this.solids.floor(pos.x, pos.z, pos.y); if (pos.y - f > 1.2) { this.perched = false; this.speed = 12; this.pitch = -0.2; return; } pos.y = damp(pos.y, f, 18, dt); this.pitch = damp(this.pitch, 0, 9, dt); this.bank = damp(this.bank, 0, 9, dt); this.speed = 0; this.vel.set(0, 0, 0);
    this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); if (inp.flapTap || inp.flap || inp.boost) this.go = true; if (this.go) this.crouch += dt; Object.assign(a, { flap: 0, tuck: 0, fold: 1, bank: 0, pitch: 0, yaw: 0, legs: 0, grip: 0, stand: 1, brake: 0, fan: 0.12, load: 0, walk: clamp(Math.abs(this.walk) * 1.3), crouch: this.go ? 1 : 0, headYaw: clamp(-inp.x * 0.7, -0.8, 0.8), headPitch: 0, level: 0 }); const L = this.lookAt?.(); if (L) { const dx = L.x - pos.x, dz = L.z - pos.z, h = Math.hypot(dx, dz); a.headYaw = clamp(wrapAngle(Math.atan2(dx, dz) - this.yaw), -1.15, 1.15); a.headPitch = clamp(-Math.atan2(L.y - pos.y - 0.7, Math.max(h, 0.5)), -0.5, 0.7); } if (this.crouch > 0.12) this.launch();
  }

  fly(dt, inp, life, game) {
    const { a, pos, dir } = this; let ix = inp.x, iy = inp.y, dive = inp.boost; const flap = inp.flap || this.takeoff > 0, alt = pos.y - Math.max(0, heightAt(pos.x, pos.z)), busy = Math.abs(ix) > 0.55 || Math.abs(iy) > 0.55;

    // Land: one tap picks the spot and flies you down. Tap again, flap or steer hard to change your mind
    if (inp.land) { if (this.landing) this.landing = null; else { this.landing = this.findLanding(game); this.landT = 0; this.lock = null; if (!this.landing) game.toast('No room to land here', 'land'); } }
    if (this.landing && (this.landT += dt) > 0.6 && (inp.flapTap || dive || this.landT > 22 || (busy && (this.busyT = (this.busyT || 0) + dt) > 0.35))) this.landing = null; if (!busy) this.busyT = 0;

    // Swoop: one tap locks on, and the eagle does the rest. With somebody in your feet, the same tap lets go
    if (this.passenger && inp.grabTap) { game.play.release(); this.pull = 0.25; inp.grab = false; }
    this.noRides = !!this.passenger || !game.play.rides;
    if (!this.lock && inp.grab && this.pull <= 0 && !this.passenger) { const q = this.acquire(life); if (q) { this.lock = q.src; this.lockT = 0; this.landing = null; } }
    let tg = null; if (this.lock) { tg = life.grab.find((g) => g.src === this.lock) || null; this.lockT += dt; if (!tg || this.lockT > 9 || dive || (busy && this.lockT > 0.7 && !inp.grab)) { this.lock = null; tg = null; } } if (tg) this.target = tg; else tg = this.pick(life); const strike = this.striking = !!this.lock || (!!inp.grab && this.pull <= 0);
    let auto = null; // { yaw error, pitch, speed }
    if (this.lock) { const t = clamp(tg.d / Math.max(16, this.speed), 0, 1.4), v = this.v.set(tg.x - pos.x, tg.y + 0.25 - pos.y, tg.z - pos.z); if (tg.src?.v?.isVector3) v.addScaledVector(tg.src.v, t * 0.9); const h = Math.hypot(v.x, v.z), e = wrapAngle(Math.atan2(v.x, v.z) - this.yaw), off = Math.abs(e); auto = { e, p: off > 1.1 ? clamp((tg.y + 5 - pos.y) * 0.12, -0.7, 0.12) : clamp(Math.atan2(v.y, h), -1.25, 0.7), v: clamp(30 + tg.d * 0.55, 30, 72) * (off > 0.7 ? (tg.d < 30 ? 0.36 : 0.52) : 1), k: 9 }; if (tg.d < (tg.r || 2.3) + (off > 0.9 ? 2.6 : 1.3) + Math.max(0, this.lockT - 2.2) * 1.2 + this.speed * dt) { tg.take(); this.pull = 0.42; this.speed += 7; this.lock = null; this.onGrab(tg); auto = null; } }
    else if (this.landing) { const L = this.landing, dx = L.x - pos.x, dz = L.z - pos.z, h = Math.hypot(dx, dz), e = wrapAngle(Math.atan2(dx, dz) - this.yaw), off = Math.abs(e), up = L.y + 0.1 + clamp(h * 0.34, 0, 46), far = Math.hypot(h, pos.y - L.y); auto = { e: h < 5 ? e * 0.5 : e, p: clamp(Math.atan2(up - pos.y, Math.max(3, h * 0.6)), -1.25, 0.6), v: clamp(5.4 + far * 0.6, 5.4, 50) * (off > 0.7 && h > 8 ? 0.55 : 1), k: 6, flare: smooth(20, 6, h) }; if (h < 1.7 + this.speed * dt * 1.5 && pos.y - L.y < 2.6) { this.touch(L.y, game); return; } }

    if (inp.roll && this.rolling <= 0) { this.rolling = 0.7; this.rollDir = ix < -0.1 ? -1 : 1; this.speed = Math.min(TOP, this.speed + 5); this.audio.flap(1.2); }

    // A dive looks for the crowd below and bends towards the middle of it
    this.diveX = 0; if (dive && alt > 25 && !this.lock) { if ((this.crowdT = (this.crowdT || 0) - dt) <= 0) { this.crowdT = 0.15; const L = alt / 1.9, x = pos.x + Math.sin(this.yaw) * L, z = pos.z + Math.cos(this.yaw) * L; const near = life.peds.filter((q) => !q.dead && q.mode !== 'held' && q.mode !== 'fall' && Math.hypot(q.p.x - x, q.p.z - z) < 45 + alt * 0.38); let best = 5; this.crowd = null; for (const c of near) { let n = 0, sx = 0, sz = 0; for (const q of near) if (Math.hypot(q.p.x - c.p.x, q.p.z - c.p.z) < 26) { const w = q.item ? 2 : 0.6; n += w; sx += q.p.x * w; sz += q.p.z * w; } if (n > best) { best = n; this.crowd = [sx / n, sz / n]; } } } const C = this.crowd; if (C) { const dx = C[0] - pos.x, dz = C[1] - pos.z, h = Math.hypot(dx, dz); if (Math.abs(ix) < 0.3) this.diveX = -clamp(wrapAngle(Math.atan2(dx, dz) - this.yaw) * 2.2, -0.7, 0.7) * smooth(8, 40, h); this.diveP = clamp(-Math.atan2(alt, Math.max(4, h - alt * 0.12)), -76 * D, -34 * D); } else this.diveP = undefined; } else if (!dive) { this.crowd = null; this.diveP = undefined; }

    // Look ahead and lean away from walls and hillsides, so a mistake is a swerve and not a crash
    let lift = -9, veer = 0; if (this.takeoff <= 0) {
      const t = 0.62, reach = 8 + this.speed * t; if (!this.lock && !this.landing) { const hit = this.solids.ray(pos, dir, reach); if (hit < reach) { const c = Math.cos(this.pitch), side = (s) => this.solids.ray(pos, this.w.set(Math.sin(this.yaw - s) * c, dir.y, Math.cos(this.yaw - s) * c), reach * 1.2); if (!this.dodge) { const r = side(0.42), l = side(-0.42); this.dodge = Math.abs(ix) > 0.3 ? Math.sign(ix) : r >= l ? 1 : -1; } veer = this.dodge * smooth(reach, reach * 0.35, hit) * 2.0; } else this.dodge = 0; }
      const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw); let need = -9; const aim = this.lock && tg ? Math.hypot(tg.x - pos.x, tg.z - pos.z) : 1e9; for (const q of dive ? [0.12, 0.27, 0.44] : [0.3, 0.7, 1.2]) { const d = Math.max(4, Math.min(this.speed * q, aim)), g = Math.max(heightAt(pos.x + hx * d, pos.z + hz * d), 0) + 1.6; need = Math.max(need, Math.atan2(g - pos.y, d)); } if (this.lock) lift = need - 0.15; else if (!this.landing) lift = need; }

    const wantP = this.pull > 0 ? (this.passenger ? 30 : 15) * D : this.takeoff > 0 ? 24 * D : dive ? (this.diveP ?? -66 * D) + iy * 24 * D : iy * 54 * D; let pt = auto ? auto.p : wantP; if (lift > -9 && pt < lift) pt = Math.min(lift + 0.05, 1.0); this.pitch = damp(this.pitch, pt, auto ? auto.k : pt > this.pitch && dive ? 9 : dive ? 4.4 : 5, dt);
    const W = 1 + 0.07 * game.play.up('wings'), rate = lerp(2.35, 1.35, clamp(this.speed / 100)) * W; this.rushing = !!inp.flap && !auto && !dive && game.play.rush > (this.rushing ? 0 : 0.06); let turn = clamp(ix + veer + (dive ? this.diveX : 0), -1.7, 1.7) * rate; if (auto) turn = -clamp(auto.e * 4.6, -3.8, 3.8); if (this.rolling > 0) { const s = this.rollDir * 15 * dt; pos.x -= Math.cos(this.yaw) * s; pos.z += Math.sin(this.yaw) * s; } this.turn = damp(this.turn || 0, turn, auto ? 8 : 7, dt); this.yaw -= this.turn * dt; this.bank = damp(this.bank, clamp(this.turn * 0.62, -1.2, 1.2) * (auto?.flare ? 1 - auto.flare : 1), 6.5, dt);

    // Speed: a comfortable cruise, faster with the wings working, and a dive you get to keep for a while
    const sp = Math.sin(this.pitch); if (auto) this.speed = damp(this.speed, auto.v, 3.4, dt); else if (dive && this.pitch < 0.05) this.speed += (9.81 * 3.9 * -sp + 11 - 0.0027 * this.speed * this.speed) * dt; else { const vt = (this.rushing ? RUSH : flap ? FAST : CRUISE) * W * (1 - Math.max(0, sp) * (this.rushing ? 0.12 : flap ? 0.22 : 0.34)), k = vt - this.speed; this.speed += ((k > 0 ? clamp(k * 1.8, 0, this.rushing ? 52 : 32) : k * 0.24) - 5.5 * sp) * dt; } this.speed = clamp(this.speed, auto ? 4 : 11, TOP * W);
    const cp = Math.cos(this.pitch); dir.set(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp); this.vel.copy(dir).multiplyScalar(this.speed);
    this.lift = 0; for (const t of game.thermals) { const d = Math.hypot(pos.x - t.x, pos.z - t.z); if (d < t.r && pos.y < t.top) this.lift = 30 * (1 - (d / t.r) ** 2) * smooth(t.top, t.top - 90, pos.y); } if (!auto) this.vel.y += this.lift; if (pos.y > 1500) this.vel.y = Math.min(this.vel.y, (1560 - pos.y) * 0.4); const edge = Math.max(Math.abs(pos.x), Math.abs(pos.z)); if (edge > 3950) { const h = Math.atan2(-pos.x, -pos.z); this.yaw += wrapAngle(h - this.yaw) * dt * 2.2; game.toast('The coast is behind you', 'edge'); }
    const n = Math.max(1, Math.ceil((this.speed * dt) / 0.9)); for (let i = 0; i < n && !this.perched; i++) { pos.addScaledVector(this.vel, dt / n); this.collide(dt / n, game); } if (this.perched) return;

    // Wing tension, flutter and head tracking all come from the flight state
    const g = clamp(Math.abs(this.turn) * this.speed * 0.012 + Math.max(0, this.pitch - (this.lp || 0)) / Math.max(dt, 0.004) * 0.10, 0, 1.3); this.lp = this.pitch; this.g = damp(this.g || 0, g, 8, dt); this.beat += dt; if (this.beat > (this.rest || 4.2)) { this.beat = 0; this.burst = 0.9 + Math.random() * 1.5; this.rest = this.burst + 1.6 + Math.random() * 3.4; this.push = 0.50 + Math.random() * 0.24; } const B = this.burst || 1.5, easy = this.beat < B ? (this.push || 0.62) * smooth(0, 0.3, this.beat) * smooth(B, B - 0.4, this.beat) : 0, flare = auto?.flare || 0;
    const fl = this.takeoff > 0 ? 1.25 : flare > 0.3 ? 0.85 * flare : flap ? 1 : this.pull > 0 ? 0.9 : dive || this.speed > CRUISE + 9 ? 0 : this.pitch > 0.2 ? 0.8 : auto ? (this.speed < 24 ? 0.6 : 0) : easy, close = strike && (tg ? tg.d < 34 : true);
    Object.assign(a, { flap: fl, rate: this.takeoff > 0 ? 3.7 : flare > 0.3 ? 3.3 : this.rushing ? 3.9 : flap ? lerp(3.3, 2.7, clamp(this.speed / 54)) : 2.3, tuck: this.rolling > 0 ? 0.75 : dive ? 1 : smooth(50, 84, this.speed) * (flap ? 0.12 : 0.5) + (this.lock && tg ? smooth(12, 40, tg.d) * 0.5 : 0), fold: 0, bank: clamp(this.turn * 0.7, -1, 1), pitch: clamp(iy * 0.8 + (this.pull > 0 ? 0.8 : 0) + flare * 0.7, -1, 1), yaw: clamp(-this.turn * 0.5, -1, 1), speed: this.speed, legs: close || this.passenger ? 1 : flare > 0 ? flare : this.takeoff > 0 ? 0.3 : 0, grip: this.pull > 0 || this.carrying || this.passenger ? 1 : 0, stand: 0, brake: flare > 0 ? flare : close && tg && tg.d < 11 ? 0.7 : 0, fan: dive ? 0 : clamp(0.28 + Math.abs(this.turn) * 0.35 + flare + (this.lift > 1 ? 0.6 : 0)), load: this.g, walk: 0, crouch: 0, level: -this.bank * 0.72, headYaw: clamp(-this.turn * 0.30 + (tg && tg.d < 60 && !auto ? clamp(this.headTo(tg), -0.7, 0.7) : 0), -0.9, 0.9), headPitch: dive ? 0.05 : close ? 0.45 : 0.05 });
    if (alt < 2.8 && heightAt(pos.x, pos.z) < 0 && this.speed > 16) { if (Math.random() < dt * 34) { this.v.set(pos.x, 0.1, pos.z); this.fx.splash(this.v, 0.5, dir); } if (Math.random() < dt * 5) this.audio.splash(); }
  }
  touch(y, game) { this.perched = true; this.landing = null; this.lock = null; this.pos.y = Math.min(this.pos.y, y + 0.9); this.walk = 0; this.audio.flap(0.6); this.fx.burst(this.pos, 8, 1.6, { life: 0.9, s0: 0.15, s1: 0.8, c: [0.8, 0.72, 0.6], a: 0.25, drag: 2 }); game.onPerch(); }
  headTo(t) { return wrapAngle(Math.atan2(t.x - this.pos.x, t.z - this.pos.z) - this.yaw); }

  collide(h, game) {
    const { pos } = this, gnd = heightAt(pos.x, pos.z), sea = gnd < 0, f0 = Math.max(gnd, 0); let floor = f0, hit = null;
    this.solids.near(pos.x, pos.z, 4, (b) => {
      const r = 0.55; if (pos.x > b.minx - r && pos.x < b.maxx + r && pos.z > b.minz - r && pos.z < b.maxz + r && pos.y > b.miny - r && pos.y < b.maxy + r) hit = b;
      if (this.speed > 26 && this.near <= 0 && pos.y < b.maxy && pos.y > b.miny) { const dx = Math.max(b.minx - pos.x, 0, pos.x - b.maxx), dz = Math.max(b.minz - pos.z, 0, pos.z - b.maxz), d = Math.hypot(dx, dz); if (d > 0.7 && d < 3.4) { this.near = 0.7; game.nearMiss(this.rolling > 0); } }
    });
    if (hit) { // brush along the wall and carry on
      const b = hit, up = b.maxy - pos.y, pen = [pos.x - b.minx, b.maxx - pos.x, pos.z - b.minz, b.maxz - pos.z], m = Math.min(...pen), k = pen.indexOf(m);
      if (up < 2.2 && up < m + 1.6) floor = Math.max(floor, b.maxy); else {
        if (k === 0) pos.x = b.minx - 0.6; else if (k === 1) pos.x = b.maxx + 0.6; else if (k === 2) pos.z = b.minz - 0.6; else pos.z = b.maxz + 0.6; const nx = k === 0 ? -1 : k === 1 ? 1 : 0, nz = k === 2 ? -1 : k === 3 ? 1 : 0, into = -(this.dir.x * nx + this.dir.z * nz);
        if (into > 0) { const vx = this.dir.x + nx * into * 1.3, vz = this.dir.z + nz * into * 1.3; this.yaw = Math.atan2(vx, vz); this.vel.x += nx * into * this.speed * 1.3; this.vel.z += nz * into * this.speed * 1.3; if (into * this.speed > 18 && this.bumpT <= 0) { this.bumpT = 0.8; this.speed *= 0.72; game.bump(clamp(into * this.speed / 50)); } } return;
      }
    }
    const cl = 0.62; if (pos.y < floor + cl) { const sink = -this.vel.y; pos.y = floor + cl; if (sink > 6) { this.speed *= 0.95; if (sea && floor === 0) { this.fx.splash(pos, 1.6, this.dir); this.audio.splash(); } else this.fx.burst(pos, 6, 2, { life: 1, s0: 0.2, s1: 1, c: [0.7, 0.6, 0.45], a: 0.3, drag: 2 }); } this.pitch = Math.max(this.pitch, 0.10); this.vel.y = Math.max(0, this.vel.y); }
  }
}

// The fun part: rush, combos, thunder dives, splats, passengers, dares, upgrades and the news.
import * as THREE from 'three';
import { clamp, lerp, damp, TAU } from './util.js';
import { heightAt, NEST } from './terrain.js';
import { roadX, roadZ } from './city.js';
import { U, propMat, merge } from './lib.js';
import { SOFT, PREMUL } from './fx.js';
import { LOOT } from './life.js';

const V3 = THREE.Vector3, P = (x, y, z) => new V3(x, y, z), R = Math.random, pick = (l) => l[(R() * l.length) | 0], $ = (id) => document.getElementById(id);
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`, AV = roadX(8), SNACKS = ['fries', 'icecream', 'hotdog'];
const COMBO_TIME = 4.6, ROOF = [1.46, 1.21, 2.15, 1.46], MEDAL = ['', 'Bronze', 'Silver', 'Gold'], PRIZE = [0, 300, 700, 1500];

export const UPS = {
  wings: { name: 'Stronger wings', text: 'Fly faster, turn harder', cost: [1500, 6000, 18000] },
  rush: { name: 'Bigger lungs', text: 'Rush fills faster, lasts longer', cost: [1200, 5000, 15000] },
  talons: { name: 'Sticky talons', text: 'Loot pays more, wider thunder', cost: [1400, 5500, 16000] },
  belly: { name: 'Bigger breakfast', text: 'One more splat each time', cost: [1000, 4500, 14000] },
};

const SAY = {
  steal: ['HEY! THAT IS MINE!', 'MY LUNCH!', 'NOT AGAIN!', 'COME BACK HERE!', 'IT HAD EXTRA CHEESE!', 'WHO RAISED YOU?!'],
  splat: ['EWWW!', 'MY HAIR!', 'WHY ME?!', 'IT IS IN MY EYE!', 'THIS IS A NEW SHIRT!'],
  car: ['MY CAR!', 'I JUST WASHED IT!', 'I CANNOT SEE!', 'SERIOUSLY?!'],
  lift: ['AAAAAAH!', 'PUT ME DOWN!', 'I CAN SEE MY HOUSE!', 'WAAAAH!', 'MUM! LOOK!'],
  land: ['AGAIN! AGAIN!', 'BEST DAY EVER!', 'FIVE STARS!', 'SAME TIME TOMORROW?'],
  sea: ['IT IS COLD!', 'WORTH IT!', 'MY PHONE WAS IN THERE!', 'WOOOO!'],
  boom: ['WHAT WAS THAT?!', 'DUCK!', 'NO, EAGLE!', 'MY SANDWICH!'],
};
const NEWS = {
  steals: { 5: 'Eagle steals fries. Owner: "They were the cheesy ones."', 25: 'Snack thefts up 900%. Experts blame "a big bird"', 100: 'Beach stalls now serve lunch inside a helmet', 300: 'Eagle has eaten better than you this year' },
  splats: { 5: 'Local car wash has its best day ever', 25: 'Weather: sunny, with a chance of eagle', 100: 'Umbrellas sold out across the city', 300: 'Artist claims splats are "his early work"' },
  rides: { 1: 'Tourist lifted by eagle, gives it five stars', 10: 'Eagle airline beats real airline on legroom', 40: 'City bus drivers "a little jealous" of eagle' },
  thunders: { 1: 'Loud bang over the coast. Sandwiches missing', 10: 'Town renames beach "Look Out"', 40: 'Thunder blames eagle for bad reputation' },
  gulls: { 5: 'Gulls hold a meeting about "that guy"', 30: 'Gulls move to a quieter coast' },
  shaves: { 20: 'Window cleaner "saw his whole life" as eagle flew by', 100: 'Tower asks eagle for some personal space' },
  golds: { 1: 'Magpie loses bet, refuses to pay', 6: 'Magpie now betting on the eagle', 12: 'Magpie bankrupt, "never happier"' },
};

const DARES = (city) => {
  const W = city.landmarks.wheel.position, B = city.landmarks.bridge;
  return [
    { id: 'lunch', kind: 'snack', name: 'Lunch rush', at: P(-1000, 26, -560), yaw: 0, time: 45, goal: [5, 10, 16], text: 'Steal snacks' },
    { id: 'paint', kind: 'splat', name: 'Fresh paint', at: P(AV, 44, roadZ(13)), yaw: Math.PI, time: 45, goal: [8, 16, 28], text: 'Splat cars and people' },
    { id: 'taxi', kind: 'taxi', name: 'Air taxi', at: P(-1010, 24, 330), yaw: Math.PI, time: 75, goal: [1, 3, 6], text: 'Drop passengers in the sea' },
    { id: 'trap1', kind: 'trap', name: 'Main Street speed trap', at: P(roadX(6), 20, roadZ(9)), yaw: 0, goal: [250, 330, 400] },
    { id: 'canyon', kind: 'sprint', name: 'Canyon run', at: P(AV, 60, roadZ(17)), yaw: Math.PI, goal: [44, 33, 26], rings: [P(AV, 40, roadZ(15)), P(AV, 28, roadZ(11.6)), P(roadX(7.2), 32, roadZ(10)), P(roadX(6), 32, roadZ(8.7)), P(roadX(6), 36, roadZ(6)), P(roadX(7.2), 40, roadZ(5)), P(roadX(8.9), 38, roadZ(5)), P(roadX(10), 32, roadZ(6.3)), P(roadX(10), 24, roadZ(9))] },
    { id: 'show', kind: 'show', name: 'Show-off', at: P(roadX(11), 70, roadZ(8)), yaw: -Math.PI / 2, time: 60, goal: [1500, 4000, 9000], text: 'Earn as much as you can' },
    { id: 'trap2', kind: 'trap', name: 'Under the bridge', at: P(B.x, 15, B.z), yaw: 0, goal: [260, 340, 410] },
    { id: 'shore', kind: 'sprint', name: 'Pier pressure', at: P(-1080, 30, 620), yaw: Math.PI, goal: [36, 27, 21], rings: [P(-1100, 14, 420), P(-1130, 5, 250), P(-1150, 3, 165), P(-1170, 8, 60), P(W.x, W.y, W.z - 60), P(W.x, W.y, W.z + 40), P(W.x - 70, 30, W.z + 150), P(-1420, 10, 60), P(-1330, 6, -160), P(-1150, 10, -330)] },
    { id: 'jam', kind: 'splat', name: 'Traffic jam', at: P(roadX(12), 40, roadZ(16)), yaw: Math.PI, time: 40, goal: [8, 15, 25], text: 'Splat cars and people' },
    { id: 'picnic', kind: 'snack', name: 'Pier picnic', at: P(-1090, 24, 165), yaw: -Math.PI / 2, time: 40, goal: [4, 8, 14], text: 'Steal snacks' },
    { id: 'drop', kind: 'sprint', name: 'The big drop', at: P(NEST.x - 60, 420, NEST.z + 60), yaw: -Math.PI / 2, goal: [32, 24, 18.5], rings: [P(1330, 330, -330), P(1120, 230, -300), P(930, 150, -250), P(760, 90, roadZ(9)), P(roadX(13), 40, roadZ(9)), P(roadX(11), 26, roadZ(9)), P(roadX(9), 24, roadZ(9))] },
    { id: 'trap3', kind: 'trap', name: 'Mountain plunge', at: P(1960, 300, -470), yaw: -Math.PI / 2, goal: [300, 380, 440] },
  ].map((d) => ({ ...d, at: d.at.setY(Math.max(d.at.y, heightAt(d.at.x, d.at.z) + 16)) }));
};

export class Play {
  constructor(g) {
    this.g = g; this.rush = 0.35; this.pot = 0; this.n = 0; this.t = 0; this.fly = []; this.bombs = []; this.splats = []; this.cool = 0; this.now = 0; this.boomT = 0; this.skim = 0; this.passenger = null; this.dare = null; this.news = []; this.newsT = 4; this.gullT = 0; this.stats = { steals: 0, splats: 0, rides: 0, thunders: 0, gulls: 0, shaves: 0, sea: 0 };
    const s = g.save; s.up ||= {}; s.medals ||= {}; s.stat ||= {}; this.v = new V3(); this.w = new V3(); this.o = new THREE.Object3D();
    // Splats left behind on cars, roads and hair
    const blob = new THREE.RingGeometry(0.001, 1, 48, 3), q = blob.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x), k = 0.60 + 0.14 * Math.sin(a * 3 + 1) + 0.12 * Math.sin(a * 5 + 2.2) + 0.30 * Math.max(0, Math.sin(a * 7 + 0.6)) ** 6; q.setXYZ(i, x * k, y * k, 0.05 * (1 - r) - 0.13 * (r * k) ** 2); } blob.rotateX(-Math.PI / 2); blob.computeVertexNormals();
    this.dm = new THREE.InstancedMesh(merge([{ g: blob, c: 0xf3f1e6 }, { g: new THREE.SphereGeometry(0.17, 10, 6).scale(1.3, 0.28, 0.9).translate(0.06, 0.045, 0.04), c: 0x6d6e60 }]), propMat({ rough: 0.35, side: THREE.DoubleSide }), 120); this.dm.frustumCulled = false; this.dm.count = 0; this.dm.receiveShadow = true; g.scene.add(this.dm);
    // Where a splat would land
    this.aimM = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 40).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x140a02, emissive: 0xffc02e, emissiveIntensity: 3.2 })); this.aimM.visible = false; g.scene.add(this.aimM);
    // Shockwave
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...g.fx.u, uK: { value: 0 } }, ...PREMUL, side: THREE.DoubleSide, vertexShader: 'varying float vZ, vR; void main(){ vR = length(position.xz); vec4 v = modelViewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `${SOFT} uniform float uK; varying float vZ, vR; void main(){ float a = sin(clamp((vR - 0.72) / 0.28, 0.0, 1.0) * 3.1416) * uK * softFade(vZ, 0.8); gl_FragColor = vec4(vec3(2.6, 2.1, 1.5) * a, a * 0.25); }` })); this.wave.frustumCulled = false; this.wave.visible = false; g.fxScene.add(this.wave); this.waveT = 9;
    // Streaks of air rushing by
    { const n = 220, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [R(), R(), R()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aE', new THREE.BufferAttribute(e, 1)); this.air = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ uniforms: { ...g.fx.u, uVel: { value: new V3() }, uK: { value: 0 }, uCamP: { value: new V3() } }, ...PREMUL, vertexShader: 'attribute float aE; uniform vec3 uVel, uCamP; varying float vA, vZ; void main(){ vec3 B = vec3(46.0, 30.0, 46.0); vec3 p = mod(position * B - uCamP, B) - B * 0.5; vA = (1.0 - aE) * smoothstep(23.0, 12.0, length(p)) * smoothstep(2.2, 6.0, length(p)); p += uCamP + uVel * aE * 0.045; vec4 v = viewMatrix * vec4(p, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `${SOFT} uniform float uK; varying float vA, vZ; void main(){ float a = vA * uK * softFade(vZ, 0.5); gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * a, a * 0.4); }` })); this.air.frustumCulled = false; g.fxScene.add(this.air); }
    // Dares: big pink hoops anyone can fly through
    this.dares = DARES(g.city); const hoop = new THREE.TorusGeometry(9, 0.55, 12, 60), mk = (c) => new THREE.MeshStandardMaterial({ color: 0x14040a, emissive: c, emissiveIntensity: 3 }); this.hoopMat = [mk(0xff2f86), mk(0xd07a32), mk(0xb9c6d6), mk(0xffb514)]; for (const d of this.dares) { d.m = new THREE.Mesh(hoop, this.hoopMat[0]); d.m.position.copy(d.at); d.m.rotation.y = d.yaw; g.scene.add(d.m); } this.paint();
    this.el = {}; for (const id of ['rush', 'rushBar', 'combo', 'comboX', 'comboPot', 'comboName', 'comboBar', 'news', 'timer', 'dareTag', 'again']) this.el[id] = $(id); this.bub = [0, 1, 2, 3].map(() => { const e = document.createElement('div'); e.className = 'bub'; $('hud').append(e); return { e, t: 0, ref: null }; }); this.el.again.addEventListener('click', () => this.retry()); addEventListener('keydown', (e) => { if (e.code === 'Enter' && !this.el.again.hidden && g.state === 'play') { e.preventDefault(); this.retry(); } });
  }

  // ---------- upgrades ----------
  up(k) { return this.g.save.up[k] || 0; }
  buy(k) { const l = this.up(k), c = UPS[k].cost[l], s = this.g.save; if (c == null || s.cash < c) return false; s.cash -= c; s.up[k] = l + 1; this.g.audio.pass(); this.g.store(); return true; }
  offer() { // point at the shop once each time something new is within reach
    const s = this.g.save, k = Object.keys(UPS).filter((q) => UPS[q].cost[this.up(q)] <= s.cash).sort((a, b) => UPS[a].cost[this.up(a)] - UPS[b].cost[this.up(b)])[0]; if (!k) return; const id = `${k}${this.up(k)}`; if (this.offered === id) return; this.offered = id; this.g.hud.flash('radio', this.g.touchy ? `You can afford ${UPS[k].name.toLowerCase()}. Open the menu` : `You can afford ${UPS[k].name.toLowerCase()}. Press M`, 5200);
  }

  // ---------- combo and rush ----------
  get mult() { return Math.min(10, 1 + Math.floor(this.n / 2)); }
  count(k, n = 1) { this.stats[k] = (this.stats[k] || 0) + n; const S = this.g.save.stat, a = S[k] || 0, b = (S[k] = a + n); const N = NEWS[k]; if (N) for (const q in N) if (a < +q && b >= +q) this.news.push(N[q]); }
  add(name, pts, rush = 0.08, step = 1) {
    if (this.g.state !== 'play') return; const m0 = this.mult; this.pot += pts; this.t = COMBO_TIME; this.rush = clamp(this.rush + rush * (1 + 0.22 * this.up('rush'))); this.n += step; this.last = name; this.pop = 1; this.g.audio.tick(Math.ceil(this.n)); if (this.mult > m0 && this.mult >= 3) this.g.audio.up(this.mult);
  }
  bank() {
    if (!this.pot) { this.n = 0; return; } const v = Math.round(this.pot * this.mult), g = this.g, big = v >= 6000 ? 'Legendary' : v >= 2500 ? 'Outrageous' : v >= 1000 ? 'Wild' : v >= 400 ? 'Nice' : ''; g.save.cash += v; if (this.dare) this.dare.earned += v; if (v >= 100) g.audio.cash(); g.hud.feed(big ? `${big}!  +${money(v)}` : `+${money(v)}`, big ? 'good big' : 'good'); if (v > (g.save.best || 0)) { if (g.save.best > 300) g.hud.feed('New best combo', 'good'); g.save.best = v; } this.pot = this.n = this.t = 0; g.loot(); g.store(); if (!this.dare) this.offer();
  }
  near(rolling) { this.count('shaves'); this.add(rolling ? 'Barrel shave' : 'Close shave', rolling ? 30 : 12, rolling ? 0.22 : 0.15); this.g.audio.whoosh(); }

  // ---------- loot ----------
  loot(kind, flung) { const L = LOOT[kind], v = Math.round(L.v * (1 + 0.5 * this.up('talons'))); this.count('steals'); if (SNACKS.includes(kind)) this.stats.snacks = (this.stats.snacks || 0) + 1; this.add(L.name, v, flung ? 0.02 : 0.14, flung ? 0.25 : 1); }
  fling(kind, x, y, z) { this.fly.push({ kind, p: P(x, y, z), v: P((R() - 0.5) * 7, 8 + R() * 7, (R() - 0.5) * 7), t: 0, a: R() * 6 }); }
  /** Called from the crowd update, which owns the item meshes */
  draw(put, dt) {
    const p = this.g.player; for (const f of this.fly) { f.t += dt; if (f.t < 0.28) f.v.y -= 14 * dt; else { this.v.copy(p.pos).sub(f.p); const l = this.v.length() || 1; f.v.lerp(this.v.multiplyScalar((p.speed + 46 + f.t * 34) / l), 1 - Math.exp(-11 * dt)); if (l < 2 + (p.speed + 40) * dt || f.t > 5) { f.done = true; this.g.event('grab', f.kind); this.loot(f.kind, true); continue; } } f.p.addScaledVector(f.v, dt); put(f.kind, f.p.x, f.p.y, f.p.z, f.a + f.t * 9, 1.7, f.t * 7); } this.fly = this.fly.filter((f) => !f.done);
    for (const b of this.bombs) put('splat', b.p.x, b.p.y, b.p.z, 0, 1.5, 0);
  }

  // ---------- thunder dive ----------
  thunder(drop) {
    const g = this.g, p = g.player, L = g.life, y = g.solids.floor(p.pos.x, p.pos.z, p.pos.y), r = 34 + 7 * this.up('talons'); this.boomT = 1.6; this.count('thunders'); let hit = 0, got = 0;
    for (const q of L.peds) { if (q.dead || q.mode === 'held' || q.mode === 'fall') continue; const d = Math.hypot(q.p.x - p.pos.x, q.p.z - p.pos.z); if (d > r || Math.abs(q.p.y - y) > 14) continue; hit++; q.panic = 6; q.jump = 0.55; if (q.item && LOOT[q.item]) { got++; this.fling(q.item, q.p.x, q.p.y + 1.3, q.p.z); q.item = null; } if (hit < 3) this.shout(pick(SAY.boom), q); }
    for (const c of L.cars) if (!c.dead && Math.hypot(c.p.x - p.pos.x, c.p.z - p.pos.z) < r) { hit++; c.stun = 3 + R() * 3; if (R() < 0.5) g.audio.honk(c.p); }
    L.scare(p.pos, r * 1.5); this.wave.position.set(p.pos.x, y + 0.6, p.pos.z); this.waveT = 0; this.waveR = r * 1.15; g.shake = 1; g.slow = 0.55; g.audio.shock(); const sea = heightAt(p.pos.x, p.pos.z) < 0 && y < 0.5;
    for (let i = 0; i < 46; i++) { const a = (i / 46) * TAU, s = 16 + R() * 14; this.v.set(p.pos.x + Math.cos(a) * 3, y + 0.5, p.pos.z + Math.sin(a) * 3); this.w.set(Math.cos(a) * s, 2 + R() * 5, Math.sin(a) * s); g.fx.emit(this.v, this.w, { kind: 0, life: 1.1 + R() * 0.8, s0: 0.6, s1: 3.4, c: sea ? [1, 1, 1] : [0.86, 0.76, 0.6], a: 0.55, drag: 2.4, g: 1 }); } if (sea) g.fx.splash(this.v.set(p.pos.x, 0.2, p.pos.z), 4);
    this.add('Thunder dive', 60 + hit * 6 + Math.round(clamp(drop, 0, 500) * 0.2), 0.55); g.event('thunder', got);
  }

  // ---------- splats ----------
  /** Predicted landing spot, bent towards whatever is close to it */
  aim(skip) {
    const g = this.g, p = g.player, b = 10 + Math.max(0, -p.vel.y * 0.9); let y = g.solids.floor(p.pos.x, p.pos.z, p.pos.y), t = 0, x = 0, z = 0; for (let i = 0; i < 2; i++) { const h = Math.max(0.5, p.pos.y - y); t = (-b + Math.sqrt(b * b + 68 * h)) / 34; x = p.pos.x + p.vel.x * 0.9 * t; z = p.pos.z + p.vel.z * 0.9 * t; y = g.solids.floor(x, z, p.pos.y); }
    let best = null, bd = 13; const see = (o, k, X, Y, Z, bonus) => { if (skip?.has(o) || Math.abs(Y - y) > 9) return; const d = Math.hypot(X - x, Z - z) - bonus; if (d < bd) { bd = d; best = { o, k, x: X, y: Y, z: Z }; } };
    for (const c of g.life.cars) if (!c.dead && !(c.stun > 2)) { const s = c.v * c.dir * t; see(c, 'car', c.p.x + (c.vert ? 0 : s), c.p.y + 1, c.p.z + (c.vert ? s : 0), 2); } for (const q of g.life.peds) if (!q.dead && q.mode !== 'held' && q.mode !== 'fall' && !(q.mess > this.now)) see(q, 'ped', q.p.x, q.p.y + 1, q.p.z, 0); for (const q of g.life.boats) if (q.x != null) see(q, 'boat', q.x, 1, q.z, 5); return { x, y, z, t, b, target: best };
  }
  drop() { // one key press: let go of a passenger, or of something else
    if (this.cool > 0 || this.g.player.perched) return; this.cool = 0.24; const g = this.g, p = g.player, used = new Set(); g.audio.plop(); for (let i = 0; i <= this.up('belly'); i++) { const a = this.aim(used), T = a.target, t = Math.max(0.12, a.t); if (T) used.add(T.o); const X = T ? T.x : a.x + (i ? (R() - 0.5) * 8 : 0), Z = T ? T.z : a.z + (i ? (R() - 0.5) * 8 : 0); this.bombs.push({ p: p.pos.clone().setY(p.pos.y - 0.35), v: P((X - p.pos.x) / t, -a.b, (Z - p.pos.z) / t), t: 0, T }); }
  }
  mark(x, y, z, s, ref, kind) { if (this.splats.length >= 120) this.splats.shift(); this.splats.push({ x, y, z, s, ref, kind, a: R() * 6, end: this.now + 40 }); }
  land(b, y) {
    const g = this.g, L = g.life, at = b.p; let hit = null; for (const c of L.cars) if (!c.dead && Math.hypot(c.p.x - at.x, c.p.z - at.z) < (b.T?.o === c ? 5 : 2.8) && at.y < c.p.y + 4) { hit = ['car', c]; break; } if (!hit) for (const q of L.peds) if (!q.dead && Math.hypot(q.p.x - at.x, q.p.z - at.z) < (b.T?.o === q ? 3.2 : 1.7) && Math.abs(q.p.y - at.y) < 3) { hit = ['ped', q]; break; } if (!hit) for (const q of L.boats) if (q.x != null && Math.hypot(q.x - at.x, q.z - at.z) < 7) { hit = ['boat', q]; break; }
    g.audio.splat(at); g.fx.burst(at, 16, 5, { kind: 3, life: 0.7, s0: 0.10, s1: 0.03, c: [1, 1, 0.94], a: 1, drag: 0.6, g: 12 }); if (!hit) { if (y < 0.2 && heightAt(at.x, at.z) < 0) g.fx.splash(at, 0.6); else this.mark(at.x, y + 0.05, at.z, 0.7 + R() * 0.5); return; }
    const [k, o] = hit; this.count('splats'); if (k === 'car') { o.stun = 4 + R() * 3; this.mark((R() - 0.5) * 0.3, ROOF[o.k] + 0.02, -0.25 + (R() - 0.5) * 0.4, 0.72, o, k); g.audio.honk(o.p); this.shout(pick(SAY.car), o); this.add('Fresh paint', 30, 0.12); } else if (k === 'ped') { o.panic = 5; o.mess = this.now + 20; this.mark(0, 1.74, 0, 0.2, o, k); this.shout(pick(SAY.splat), o); g.audio.yelp(o.p); this.add('Bullseye', 40, 0.14); L.scare(at, 9); } else { this.mark((R() - 0.5) * 1.2, 3.15, -1.2, 0.8, o, k); this.add('Boat bomb', 45, 0.14); } g.event('splat', k);
  }

  // ---------- passengers ----------
  lift(q) { this.passenger = this.g.player.passenger = q; q.mode = 'held'; q.item = null; q.air = 0; this.count('rides'); this.shout(pick(SAY.lift), q, 2.4); this.g.audio.wail(1.1); this.add('Free ride', 35, 0.12); }
  release() { const q = this.passenger, p = this.g.player; if (!q) return; this.heldT = 0; if (this.pot) this.t = COMBO_TIME; this.passenger = p.passenger = null; q.mode = 'fall'; q.air = 0; q.vel = p.vel.clone().multiplyScalar(0.72); q.vel.y = Math.min(0, q.vel.y) - 1; q.top = p.pos.y; if (this.g.state === 'play') this.g.audio.wail(1.5); }
  landed(q, sea) { const h = Math.max(0, q.top - q.p.y); q.joy = 3.5; if (q.p.distanceTo(this.g.player.pos) < 330) this.shout(pick(sea ? SAY.sea : SAY.land), q, 3); if (sea) { this.stats.sea++; this.g.fx.splash(this.v.copy(q.p).setY(0.2), 3); this.g.audio.splash(); } this.add(sea ? 'Splashdown' : h > 90 ? 'Sky tour' : 'Special delivery', (sea ? 70 : 35) + Math.round(Math.min(h, 400) * 0.5), 0.2); }

  // ---------- words ----------
  shout(t, ref, s = 1.9) { const b = this.bub.find((q) => q.ref === ref) || this.bub.reduce((a, q) => (q.t < a.t ? q : a)); b.ref = ref; b.t = s; b.e.textContent = t; }
  bubbles(dt) { const c = this.g.camera, on = this.g.state === 'play'; for (const b of this.bub) { b.t -= dt; const q = b.ref; if (!on || b.t <= 0 || !q) { if (b.on) { b.e.style.opacity = 0; b.on = false; b.ref = null; } continue; } const d = q.p.distanceTo(c.position), v = this.v.copy(q.p).setY(q.p.y + (q.k != null ? 2.6 : 2.25)).project(c); const vis = v.z < 1 && Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9 && d < 110; b.on = true; b.e.style.opacity = vis ? 1 : 0; b.e.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${clamp(16 / d, 0.62, 1.05).toFixed(2)})`; } }

  // ---------- dares ----------
  paint() { for (const d of this.dares) d.m.material = this.hoopMat[this.g.save.medals[d.id] || 0]; }
  best(d) { const m = this.g.save.medals[d.id] || 0; return m ? `${MEDAL[m]}${m < 3 ? '. Go for gold' : ''}` : d.kind === 'trap' ? 'Fly through as fast as you can' : 'Fly through to start'; }
  retry() { const d = this.lastDare; this.el.again.hidden = true; if (!d || this.g.active) return; const p = this.g.player; if (this.passenger) this.release(); p.place(d.at.x - Math.sin(d.yaw) * 6, d.at.y, d.at.z - Math.cos(d.yaw) * 6, d.yaw); p.perched = false; p.speed = 45; this.g.camYaw = d.yaw; this.g.pipe.cut = true; this.begin(d); }
  begin(d) {
    const g = this.g; this.bank(); this.el.again.hidden = true; this.dare = { d, t: d.time || 0, s0: { ...this.stats }, earned: 0, i: 0, beep: 9 }; this.lastDare = d; this.rush = Math.max(this.rush, 0.5); g.hud.banner(d.name, d.kind === 'sprint' ? 'Hit every ring. Go!' : `${d.text}. ${d.time} seconds. Go!`, 'good dare'); g.audio.ring(4); g.hud.hush(); this.hoops(false);
    if (d.kind === 'sprint') { const R0 = g.rings; d.rings.forEach((q, i) => { const m = R0[i], n = d.rings[i + 1] || q, b = d.rings[i - 1] || d.at; m.position.copy(q); m.position.y = Math.max(q.y, heightAt(q.x, q.z) + 3); m.lookAt(this.v.copy(m.position).add(n).sub(b)); m.visible = true; m.scale.setScalar(1.2); }); }
  }
  hoops(v) { for (const d of this.dares) d.m.visible = v; }
  score() { const D = this.dare, d = D.d, S = this.stats, s0 = D.s0, df = (k) => (S[k] || 0) - (s0[k] || 0); return d.kind === 'snack' ? df('snacks') : d.kind === 'splat' ? df('splats') : d.kind === 'taxi' ? df('sea') : d.kind === 'show' ? D.earned + this.pot * this.mult : D.t; }
  medal(d, v) { const low = d.kind === 'sprint'; let m = 0; d.goal.forEach((q, i) => { if (low ? v <= q : v >= q) m = i + 1; }); return m; }
  runDare(dt) {
    const g = this.g, D = this.dare, d = D.d, p = g.player.pos, sprint = d.kind === 'sprint'; g.goal = null; g.fx.beacon.visible = false; D.t += sprint ? dt : -dt;
    if (sprint) { const m = g.rings[D.i]; g.goal = m.position; d.rings.forEach((_, i) => { const q = g.rings[i]; q.visible = i >= D.i; q.material = g.ringMat[i === D.i ? 0 : 1]; q.scale.setScalar(i === D.i ? 1.45 : 1.15); }); if (p.distanceTo(m.position) < 14.5) { g.audio.ring(D.i); g.fx.burst(m.position, 34, 16, { kind: 1, life: 0.7, s0: 0.3, s1: 0.04, c: [12, 6, 1.2], drag: 2 }); this.rush = clamp(this.rush + 0.12); D.i++; if (D.i >= d.rings.length) { this.end(); return; } } if (D.t > 90) { this.end(); return; } }
    else { if (D.t <= 0) { this.end(); return; } if (D.t < 5.05 && Math.ceil(D.t) < D.beep) { D.beep = Math.ceil(D.t); g.audio.tick(2); } if (Math.hypot(p.x - d.at.x, p.z - d.at.z) > 520) g.goal = d.at; }
    const v = this.score(), next = d.goal.findIndex((q) => (sprint ? v <= q : v < q)); const fmt = (q) => (d.kind === 'show' ? money(q) : String(q)); g.job = { name: d.name, text: sprint ? `Ring ${D.i + 1} of ${d.rings.length}. Gold is ${d.goal[2]} s` : next < 0 ? `${fmt(v)}. That is gold!` : `${d.text}: ${fmt(v)}. ${MEDAL[next + 1]} at ${fmt(d.goal[next])}` }; const T = sprint ? D.t.toFixed(1) : String(Math.max(0, Math.ceil(D.t))); if (this.tx !== T) { this.tx = T; this.el.timer.textContent = T; } this.el.timer.classList.toggle('hurry', !sprint && D.t < 10);
  }
  end(quiet) {
    const g = this.g, D = this.dare; if (!D) return; const d = D.d, done = d.kind !== 'sprint' || D.i >= d.rings.length, v = this.score(); this.dare = null; this.el.timer.textContent = this.tx = ''; g.rings.forEach((m) => { m.visible = false; }); this.hoops(true); g.goal = null; this.bank(); if (quiet) return; this.result(d, done ? this.medal(d, v) : 0, d.kind === 'show' ? money(v) : d.kind === 'sprint' ? (done ? `${v.toFixed(1)} s` : 'Too slow') : `${v} ${d.kind === 'splat' ? 'splats' : d.kind === 'taxi' ? 'splashdowns' : 'snacks'}`); this.el.again.hidden = false; this.againT = 9;
  }
  result(d, m, words) {
    const g = this.g, was = g.save.medals[d.id] || 0; let cash = 0; for (let i = was + 1; i <= m; i++) cash += PRIZE[i]; if (m > was) { g.save.medals[d.id] = m; if (m === 3) this.count('golds'); } if (cash) g.save.cash += cash; this.paint(); g.store(); g.audio.medal(m); g.hud.banner(m ? `${MEDAL[m]}!` : 'So close', `${words}${cash ? `  +${money(cash)}` : ''}`, m ? 'good dare' : 'bad dare'); if (!this.dare) this.offer();
  }
  trap(d) { const v = Math.round(this.g.player.speed * 3.6), m = this.medal(d, v); this.lastDare = d; d.wait = this.now + 5; this.rush = clamp(this.rush + 0.3); this.g.audio.whoosh(); this.g.shake = 0.4; this.result(d, m, `${v} km/h`); this.add('Speed trap', Math.round(v / 4), 0); }

  // ---------- every frame ----------
  update(dt, real, inp) {
    const g = this.g, p = g.player, play = g.state === 'play'; this.now += dt; this.cool -= dt; this.boomT -= dt; this.crowdNear = g.inCity || (p.pos.x < -850 && p.pos.x > -1150); this.pop = damp(this.pop || 0, 0, 7, real);
    if (!play) { if (this.pot) this.bank(); if (this.passenger && g.state === 'scene') { this.passenger.dead = true; this.passenger = p.passenger = null; } if (this.dare && g.state === 'scene') this.end(true); this.aimM.visible = false; }
    if (play) {
      if (inp.splat) this.drop(); if (p.perched && this.passenger) this.release(); if (this.passenger && this.pot && (this.heldT = (this.heldT || 0) + dt) < 14) this.t = Math.max(this.t, 2.2); if (this.pot || this.n) { this.t -= dt; if (this.t <= 0) this.bank(); }
      const f = g.solids.floor(p.pos.x, p.pos.z, p.pos.y), alt = p.pos.y - f; if (p.perched || p.dir.y > 0.02) this.peak = p.pos.y; else this.peak = Math.max(this.peak ?? p.pos.y, p.pos.y); if (!p.perched && alt < 13 && p.speed > 66 && this.peak - p.pos.y > 60 && this.boomT <= 0) { const h = this.peak - p.pos.y; this.peak = p.pos.y; this.thunder(h); }
      // Low and fast: skimming water, sand, roofs and streets keeps the combo alive and the rush full
      const low = !p.perched && p.speed > 40 && alt < (g.inCity ? 9 : 4.5); if (low) { this.skim += dt; this.rush = clamp(this.rush + 0.16 * dt * (1 + 0.22 * this.up('rush'))); if (this.pot) this.t = Math.max(this.t, 1.6); if (this.skim > 1.2) { this.skim = 0; this.add(heightAt(p.pos.x, p.pos.z) < 0 ? 'Skimming the bay' : g.inCity ? 'Street level' : 'Grass cutter', 10, 0); } } else this.skim = Math.max(0, this.skim - dt * 2);
      if (p.rushing) { this.rush = Math.max(0, this.rush - dt * 0.17 / (1 + 0.25 * this.up('rush'))); this.v.set(p.pos.x + (R() - 0.5) * 1.5, p.pos.y + (R() - 0.5) * 0.5, p.pos.z + (R() - 0.5) * 1.5); this.w.copy(p.vel).multiplyScalar(0.25); g.fx.emit(this.v, this.w, { kind: 1, life: 0.5, s0: 0.16, s1: 0.02, c: [9, 4.4, 1], drag: 1 }); }
      // Gulls are bowling pins
      this.gullT -= dt; if (!p.perched && p.speed > 26 && this.gullT <= 0) for (const q of g.life.gulls) if (q.p.distanceTo(p.pos) < 2.8) { this.gullT = 0.25; q.ov.copy(p.vel).multiplyScalar(0.8).setY(12); g.fx.feathers(q.p, 14, [0.9, 0.9, 0.88]); g.audio.yelp(q.p, 1.9); this.count('gulls'); this.add('Gull bowling', 25, 0.12); break; }
      if (!p.perched && alt > 5 && alt < 170 && !this.passenger) { const a = this.aim(), T = a.target; this.aimM.visible = !!T; if (T) { this.aimM.position.set(T.x, T.y - 0.9 + (T.k === 'car' ? 0.12 : 0.05), T.z); this.aimM.scale.setScalar((T.k === 'ped' ? 1.0 : T.k === 'car' ? 2.7 : 6) * Math.max(1, p.pos.distanceTo(this.aimM.position) / 70)); } } else this.aimM.visible = false;
      if (!g.active && !this.dare) for (const d of this.dares) { if (d.wait > this.now) continue; if (p.pos.distanceTo(d.at) < 11.5 && !p.perched) { if (d.kind === 'trap') this.trap(d); else this.begin(d); break; } } if (this.dare && g.active) this.end(true);
    }
    // Falling things
    for (const b of this.bombs) { b.t += dt; b.v.y -= 34 * dt; const n = Math.max(1, Math.ceil(b.v.length() * dt / 2)); for (let i = 0; i < n && !b.done; i++) { b.p.addScaledVector(b.v, dt / n); const y = g.solids.floor(b.p.x, b.p.z, b.p.y + 0.6); if (b.p.y <= y + (b.T ? (b.T.k === 'ped' ? 1.7 : 1.4) : 0.1) || b.t > 9) { b.done = true; this.land(b, y); } } } this.bombs = this.bombs.filter((b) => !b.done);
    this.splats = this.splats.filter((s) => s.end > this.now && !(s.ref && s.ref.dead)); const o = this.o; this.splats.forEach((s, i) => { let { x, y, z } = s, a = s.a; if (s.ref) { const c = s.ref, h = s.kind === 'car' ? (c.vert ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : s.kind === 'ped' ? c.ra : c.h || 0, q = s.kind === 'boat' ? c : c.p, S = Math.sin(h), C = Math.cos(h); [x, z] = [q.x + C * x + S * z, q.z - S * x + C * z]; y += s.kind === 'boat' ? 0.35 : q.y; a += h; } o.position.set(x, y, z); o.rotation.set(0, a, 0); o.scale.set(s.s, s.kind === 'ped' ? 3 : 1, s.s * 1.15); o.updateMatrix(); this.dm.setMatrixAt(i, o.matrix); }); this.dm.count = this.splats.length; this.dm.instanceMatrix.needsUpdate = true;
    this.waveT += real; const k = this.waveT / 0.75; this.wave.visible = k < 1; if (k < 1) { this.wave.scale.setScalar(2 + this.waveR * (1 - (1 - k) ** 2)); this.wave.material.uniforms.uK.value = (1 - k) * (0.9 - 0.65 * U.uNight.value); }
    const A = this.air.material.uniforms; A.uK.value = damp(A.uK.value, p.perched || g.state === 'scene' ? 0 : clamp((p.speed - 48) / 45) * 0.55, 5, real); this.air.visible = A.uK.value > 0.01; A.uVel.value.copy(p.vel); A.uCamP.value.copy(g.camera.position);
    for (const d of this.dares) if (d.m.visible) d.m.rotation.z += real * 0.8; this.ui(real);
  }
  ui(real) {
    const g = this.g, E = this.el, play = g.state === 'play', m = this.mult; E.rushBar.style.transform = `scaleX(${this.rush.toFixed(3)})`; E.rush.classList.toggle('hot', !!g.player.rushing); const on = play && this.n > 0; E.combo.classList.toggle('on', on); if (on) { const a = `x${m}`, b = money(this.pot * m); if (E.comboX.textContent !== a) E.comboX.textContent = a; if (E.comboPot.textContent !== b) E.comboPot.textContent = b; if (E.comboName.textContent !== this.last) E.comboName.textContent = this.last; E.comboBar.style.transform = `scaleX(${clamp(this.t / COMBO_TIME).toFixed(3)})`; E.comboX.style.transform = `scale(${(1 + this.pop * 0.35).toFixed(3)})`; E.combo.classList.toggle('fire', m >= 5); }
    if (!E.again.hidden) { this.againT -= real; if (this.againT <= 0 || this.dare || g.active || !play) E.again.hidden = true; }
    let near = null, nd = 520; if (play && !g.active && !this.dare) for (const d of this.dares) { const q = d.at.distanceTo(g.player.pos); if (q < nd && q > 14) { nd = q; near = d; } } g.hud.marker(E.dareTag, near && near.at, g.camera, false, near && `${near.name}. ${this.best(near)}`);
    this.newsT -= real; if (play && this.news.length && this.newsT < 0 && !this.dare) { E.news.lastElementChild.textContent = this.news.shift(); E.news.classList.add('on'); clearTimeout(this.nt); this.nt = setTimeout(() => E.news.classList.remove('on'), 5600); this.newsT = 9; } this.bubbles(real);
  }
}

// Everything that moves: traffic with signals, walkers with stealable things, fish, rabbits, gulls, boats, balloons, a delivery drone.
import * as THREE from 'three';
import { rng, clamp, lerp, damp, TAU, wrapAngle, hash2 } from './util.js';
import { anchor, cadence, People } from './people.js';
import { CAR_KINDS, carModel } from './cars.js';
import { U, propMat, merge, box, cyl } from './lib.js';
import { CITY, heightAt, inCity } from './terrain.js';
import { districtOf, roadX, roadZ } from './city.js';

const V3 = THREE.Vector3, { nx, nz, pitch: PT, y: GY } = CITY, R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (l) => l[(R() * l.length) | 0];

export const LOOT = {
  fries: { name: 'Fries', v: 15, food: 18 }, icecream: { name: 'Ice cream', v: 12, food: 14 }, hotdog: { name: 'Hot dog', v: 18, food: 22 },
  phone: { name: 'Phone', v: 60 }, bag: { name: 'Designer bag', v: 80 }, hat: { name: 'Sun hat', v: 30 }, watch: { name: 'Gold watch', v: 140 },
  fish: { name: 'Mackerel', v: 25, food: 40 }, rabbit: { name: 'Rabbit', v: 20, food: 50 }, parcel: { name: 'Courier case', v: 600 }, egg: { name: 'The Golden Egg', v: 5000 }, lock: { name: 'The rope', v: 0 }, person: { name: 'Passenger', v: 0 }, stick: { name: 'A very good stick', v: 0 },
};
const itemGeo = () => ({
  fries: merge([box(0.13, 0.17, 0.07, 0, 0, 0, 0xd7281f), ...[-0.045, -0.015, 0.015, 0.045].flatMap((x, i) => [box(0.018, 0.17, 0.018, x, 0.10 + (i % 2) * 0.02, 0.015, 0xffc93a), box(0.018, 0.17, 0.018, x + 0.01, 0.09, -0.015, 0xf3b52c)])]),
  icecream: merge([{ g: new THREE.ConeGeometry(0.05, 0.17, 10).rotateX(Math.PI).translate(0, -0.03, 0), c: 0xd09a55 }, { g: new THREE.SphereGeometry(0.062, 12, 10).translate(0, 0.085, 0), c: 0xff8fb4 }, { g: new THREE.SphereGeometry(0.046, 12, 10).translate(0.01, 0.155, 0), c: 0xfff3dc }]),
  hotdog: merge([{ g: new THREE.CapsuleGeometry(0.045, 0.17, 4, 10).rotateZ(Math.PI / 2), c: 0xd99a4e }, { g: new THREE.CapsuleGeometry(0.027, 0.22, 4, 10).rotateZ(Math.PI / 2).translate(0, 0.034, 0), c: 0xa93c22 }]),
  phone: merge([box(0.075, 0.16, 0.012, 0, 0, 0, 0x15171a), box(0.066, 0.145, 0.004, 0, 0, 0.007, 0x8fd8ff, 0.7)]),
  bag: merge([box(0.32, 0.22, 0.12, 0, -0.12, 0, 0xc2387a), box(0.33, 0.04, 0.13, 0, -0.03, 0, 0xffd06b), { g: new THREE.TorusGeometry(0.09, 0.012, 6, 16, Math.PI), c: 0x7d2350 }]),
  hat: merge([cyl(0.25, 0.27, 0.018, 0, 0, 0, 0xf2dfb2, 0, 20), cyl(0.10, 0.13, 0.11, 0, 0.055, 0, 0xf2dfb2, 0, 16), cyl(0.133, 0.137, 0.03, 0, 0.022, 0, 0xe2503f, 0, 16)]),
  watch: merge([{ g: new THREE.TorusGeometry(0.05, 0.014, 8, 18), c: 0xffcc4a, e: 0.18 }, cyl(0.032, 0.032, 0.02, 0, 0.052, 0, 0xffe9ae, 0.3, 14)]),
  fish: (() => { const shape = (g, up) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / 0.30, k = 1 - 0.62 * Math.max(0, -z) ** 1.6 - 0.16 * Math.max(0, z) ** 2; p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k + up); } g.computeVertexNormals(); return g; }, g = shape(new THREE.SphereGeometry(1, 26, 18).scale(0.048, 0.078, 0.30), 0), back = shape(new THREE.SphereGeometry(1, 26, 18).scale(0.0465, 0.062, 0.297), 0.020); return merge([{ g, c: 0xd3dfe2 }, { g: back, c: 0x2f6d7c }, ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => [-1, 1].map((s) => box(0.004, 0.034, 0.010, s * (0.040 - Math.abs(i - 2) * 0.0035), 0.044, 0.13 - i * 0.045, 0x173b48, 0, 0, s * 0.35))), ...[-1, 1].flatMap((s) => [{ g: new THREE.SphereGeometry(0.0135, 12, 8).translate(s * 0.032, 0.018, 0.225), c: 0xf1e9b8 }, { g: new THREE.SphereGeometry(0.0085, 10, 8).translate(s * 0.040, 0.018, 0.228), c: 0x0a0c0e }, { g: new THREE.ConeGeometry(0.030, 0.085, 4).scale(1, 1, 0.12).rotateX(-1.9).rotateY(s * 0.6).translate(s * 0.050, -0.015, 0.110), c: 0x8fb0b8 }]),  { g: new THREE.ConeGeometry(0.045, 0.15, 5).scale(0.14, 1, 1).rotateX(-0.85).translate(0, 0.050, -0.330), c: 0x4c7f8c }, { g: new THREE.ConeGeometry(0.045, 0.15, 5).scale(0.14, 1, 1).rotateX(-2.29).translate(0, -0.050, -0.330), c: 0x4c7f8c }, { g: new THREE.ConeGeometry(0.045, 0.085, 5).scale(0.14, 1, 1).rotateX(-0.55).translate(0, 0.100, 0.02), c: 0x3a6c7a }]); })(),
  rabbit: merge([{ g: new THREE.SphereGeometry(0.12, 12, 10).scale(0.85, 0.95, 1.35).translate(0, 0.12, 0), c: 0x9a7b58 }, { g: new THREE.SphereGeometry(0.07, 10, 8).translate(0, 0.22, 0.17), c: 0xa58763 }, ...[-1, 1].map((s) => ({ g: new THREE.CapsuleGeometry(0.018, 0.12, 3, 6).rotateX(-0.35).translate(s * 0.028, 0.35, 0.14), c: 0xb08e68 })), { g: new THREE.SphereGeometry(0.04, 8, 6).translate(0, 0.13, -0.17), c: 0xf2ead8 }]),
  parcel: merge([box(0.46, 0.32, 0.14, 0, 0, 0, 0xffc02e, 0.25), box(0.48, 0.03, 0.15, 0, 0.02, 0, 0x4b3510), box(0.14, 0.04, 0.05, 0, 0.19, 0, 0x4b3510)]),
  lock: merge([{ g: new THREE.TorusKnotGeometry(0.075, 0.026, 90, 8, 2, 3), c: 0xffb41f, e: 0.45 }]),
  stick: merge([cyl(0.018, 0.026, 0.95, 0, 0, 0, 0x8a6238, 0, 7), { g: new THREE.CylinderGeometry(0.008, 0.014, 0.30, 6), c: 0x7a5530, m: new THREE.Matrix4().makeRotationZ(-0.8).setPosition(0.10, 0.16, 0) }, { g: new THREE.CylinderGeometry(0.007, 0.012, 0.24, 6), c: 0x94703f, m: new THREE.Matrix4().makeRotationZ(0.9).setPosition(-0.09, -0.10, 0) }].map((q) => ({ ...q, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).multiply(q.m || new THREE.Matrix4()) }))),
  splat: merge([{ g: new THREE.SphereGeometry(0.10, 10, 8).scale(1, 1.5, 1), c: 0xf3f1e6 }, { g: new THREE.SphereGeometry(0.05, 8, 6).translate(0.05, 0.10, 0.03), c: 0x8b8c7c }]),
  egg: merge([{ g: new THREE.SphereGeometry(0.26, 26, 20).scale(1, 1.32, 1), c: 0xffb51f, e: 0.22 }]),
});

export class Life {
  constructor(scene, solids, fx) {
    Object.assign(this, { scene, solids, fx, o: new THREE.Object3D(), grab: [], t: 0 }); const mat = this.mat = propMat({ rough: 0.35, metal: 0.05, glow: 5 });
    const im = (g, n, m = mat, shadow = true) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.castShadow = shadow; q.receiveShadow = true; q.count = 0; scene.add(q); return q; };
    this.im = im;
    // Traffic
    const paint = [0xdedbd3, 0xe6e4de, 0x101214, 0x1a1c20, 0x8f9498, 0x6b7076, 0x9c1f18, 0x1b3f73, 0x23484a, 0x6f5a3e, 0xb8b2a4, 0x3b1f24]; this.cars = []; this.carM = CAR_KINDS.map((k) => { const { geo, far, mat: m } = carModel(k); return [im(geo, 60, m), im(far, 170, m)]; }).flat(); const col = new THREE.Color();
    for (let i = 0; i < 400; i++) { const k = i % 10 < 5 ? 0 : i % 10 < 7 ? 1 : i % 10 < 8 ? 2 : 3; this.cars.push({ k, c: col.set(k === 3 ? 0xe8a50c : k === 1 && i % 3 ? pick([0xa81d14, 0xd9a01a, 0x153a78, 0x0f1113]) : pick(paint)).clone(), v: 0, max: rr(10, 16) * (k === 1 ? 1.25 : 1), dead: true, p: new V3() }); }
    // Walkers
    this.pN = 260; this.crowd = new People(scene, this.pN, R); this.pM = this.crowd.mesh; this.pM.count = this.pN; this.hand = { x: 0, y: 0, z: 0 };
    this.peds = []; for (let i = 0; i < this.pN; i++) this.peds.push({ i, p: new V3(), dead: true, ph: R() * 9, item: null, panic: 0, amp: 0, run: 0, ov: 0, ra: 0, hy: 0, hp: 0, bold: R() < 0.35 });
    // Loot meshes
    const G = itemGeo(), gold = propMat({ rough: 0.25, metal: 0.35, glow: 2, night: 0 }); this.items = {}; for (const k in G) this.items[k] = im(G[k], 280, gold); this.geo = G; this.gold = gold;
    // Fish, rabbits
    this.fish = Array.from({ length: 46 }, () => ({ kind: 'fish', p: new V3(), dead: true, a: R() * 6, j: rr(3, 14), v: rr(1, 2.4) })); this.rabbits = Array.from({ length: 26 }, () => ({ kind: 'rabbit', p: new V3(), dead: true, a: R() * 6, t: 0, hop: 0 }));
    // Gulls
    const gg = merge([{ g: new THREE.SphereGeometry(0.11, 8, 6).scale(0.8, 0.8, 2.2), c: 0xf6f4ee }, { g: new THREE.ConeGeometry(0.03, 0.12, 5).rotateX(Math.PI / 2).translate(0, 0, 0.29), c: 0xffb02a }, { g: new THREE.PlaneGeometry(0.6, 0.20, 4, 1).rotateX(-Math.PI / 2).translate(0.36, 0.03, 0), c: 0xb7c0c6 }, { g: new THREE.PlaneGeometry(0.6, 0.20, 4, 1).rotateX(-Math.PI / 2).translate(-0.36, 0.03, 0), c: 0xb7c0c6 }]); this.gA = new THREE.InstancedBufferAttribute(new Float32Array(90), 1); gg.setAttribute('aPh', this.gA); this.gulls = []; const gv = { vPars: 'attribute float aPh;', vMain: '{ float w = abs(position.x) - 0.06; if (w > 0.0) { transformed.y += w * sin(aPh) * 0.9 + w * w * 0.3; transformed.z -= w * w * 0.35; } }' }; this.gM = im(gg, 90, propMat({ rough: 0.8, side: THREE.DoubleSide }, gv)); this.gM.count = 90;
    [[-1180, 26, 165], [-1090, 50, 1240], [-1500, 38, -1290], [-1250, 22, -700], [-2000, 40, 900]].forEach(([x, y, z], f) => { for (let i = 0; i < 18; i++) this.gulls.push({ c: new V3(x, y, z), a: R() * 6, r: rr(10, 55), h: rr(-9, 12), s: rr(0.14, 0.3), ph: R() * 6, p: new V3(x, y, z), off: new V3(), ov: new V3() }); });
    // Boats and balloons
    const hull = new THREE.BoxGeometry(3.6, 1.7, 13, 2, 2, 8), hp = hull.attributes.position; for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i), k = Math.max(0, z / 6.5), y = hp.getY(i); hp.setX(i, hp.getX(i) * (1 - k * k * 0.95) * (y < 0 ? 0.62 : 1)); hp.setY(i, y + (y > 0 ? k * k * 0.7 : 0)); } hull.computeVertexNormals();
    this.boatM = im(merge([{ g: hull, c: 0xfbf8f1 }, box(3.0, 0.1, 9.5, 0, 0.88, -1, 0xb98350), box(2.5, 1.2, 4.6, 0, 1.4, -0.6, 0xffffff), box(2.54, 0.5, 4.0, 0, 1.6, -0.5, 0x121a22), box(2.6, 0.12, 3.4, 0, 2.7, -1.2, 0xffffff), box(0.1, 0.9, 0.1, 1.1, 2.3, 0.3, 0xcccccc), box(0.1, 0.9, 0.1, -1.1, 2.3, 0.3, 0xcccccc), cyl(0.12, 0.12, 0.16, 0, 2.86, -1, 0xffe0a0, 1.6, 6)]), 22); this.boats = Array.from({ length: 22 }, (_, i) => ({ cx: rr(-2500, -1350), cz: rr(-1100, 1500), r: rr(60, 330), a: R() * 6, s: rr(4, 11) * (i % 3 ? 1 : 0.15) })).filter((b) => heightAt(b.cx, b.cz) < -8);
    const env = new THREE.SphereGeometry(9, 28, 20), ep = env.attributes.position; for (let i = 0; i < ep.count; i++) { const y = ep.getY(i); if (y < 0) { const k = 1 - (-y / 9) ** 1.6 * 0.72; ep.setX(i, ep.getX(i) * k); ep.setZ(i, ep.getZ(i) * k); ep.setY(i, y * 1.35); } } env.computeVertexNormals(); this.balloons = [[0xe8412f, 0xffd36b], [0x1f9e94, 0xfdf3df], [0xf26aa0, 0x5a2ea6], [0xffa51f, 0xd8352a]].map(([a, b], i) => { const g = merge([{ g: env.clone(), c: a }, box(1.7, 1.3, 1.7, 0, -16.5, 0, 0x8d5f34), ...[[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([x, z]) => cyl(0.03, 0.03, 4.4, x * 0.9, -13.8, z * 0.9, 0x222222, 0, 4))]), C = g.attributes.color, P = g.attributes.position, c = new THREE.Color(b); for (let k = 0; k < env.attributes.position.count; k++) if (Math.floor(((Math.atan2(P.getZ(k), P.getX(k)) + Math.PI) / TAU) * 16 + 0.01) % 2) C.setXYZ(k, c.r, c.g, c.b); const m = new THREE.Mesh(g, propMat({ rough: 0.7, side: THREE.DoubleSide }, { defines: { TRANSLUCENT: '0.5' } })); m.castShadow = true; m.userData = { x: 1180 + i * 170, z: 500 + i * 260 - (i % 2) * 700, y: 260 + i * 38, i }; scene.add(m); return m; });
    const rot = (x, z) => [cyl(0.30, 0.30, 0.015, x, 0.12, z, 0x30353a, 0, 14), cyl(0.03, 0.03, 0.12, x, 0.06, z, 0x888888, 0, 6), box(0.05, 0.04, 0.46, x / 2, 0.02, z / 2, 0x22262a, 0, Math.atan2(x, z))];
    this.courierM = im(merge([box(0.4, 0.14, 0.5, 0, 0, 0, 0xffa61f), box(0.1, 0.05, 0.05, 0, 0.1, 0, 0x7dff9e, 2), ...rot(0.42, 0.42), ...rot(-0.42, 0.42), ...rot(0.42, -0.42), ...rot(-0.42, -0.42)]), 4, propMat({ glow: 6, night: 0 })); this.couriers = [];
    // Party parachutes for passengers on their way down
    const dome = new THREE.SphereGeometry(1.9, 16, 7, 0, TAU, 0, 1.25).scale(1, 0.72, 1), da = merge([{ g: dome, c: 0xff5d4a }, ...[0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 6) * TAU; return { g: new THREE.CylinderGeometry(0.012, 0.012, 2.5, 4), c: 0xf4efe2, m: new THREE.Matrix4().compose(new V3(Math.cos(a) * 0.9, -0.55, Math.sin(a) * 0.9), new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(Math.cos(a) * 1.75, 2.0, Math.sin(a) * 1.75).normalize()), new V3(1, 1, 1)) }; })]), dc = da.attributes.color, dp = da.attributes.position, w = new THREE.Color(0xfff3dc); for (let k = 0; k < dome.attributes.position.count; k++) if (Math.floor(((Math.atan2(dp.getZ(k), dp.getX(k)) + Math.PI) / TAU) * 8 + 0.01) % 2) dc.setXYZ(k, w.r, w.g, w.b); this.chuteM = im(da, 8, propMat({ rough: 0.8, side: THREE.DoubleSide })); this.chutes = 0;
    this.solidsBuf = new V3(); this.near = new V3();
  }

  placeCar(c, f) {
    for (let t = 0; t < 8; t++) {
      const vert = R() < 0.5, i = Math.round((f.x - CITY.x0) / PT + rr(-8, 8)), j = Math.round((f.z - CITY.z0) / PT + rr(-8, 8)); if (i < 0 || j < 0 || i > nx || j > nz) continue;
      c.vert = vert; c.dir = R() < 0.5 ? 1 : -1; c.lane = R() < 0.5 ? 2.3 : 6.3; c.line = vert ? i : j; c.s = vert ? clamp(f.z + rr(-850, 850), CITY.z0, CITY.z1) : clamp(f.x + rr(-850, 850), CITY.x0, CITY.x1); this.carPos(c); if (c.p.distanceTo(f) < 260 && !this.first) continue; c.v = c.max * 0.8; c.dead = false; return;
    }
  }
  carPos(c) { const y = GY + 0.02; if (c.vert) c.p.set(roadX(c.line) - c.dir * c.lane, y, c.s); else c.p.set(c.s, y, roadZ(c.line) + c.dir * c.lane); }
  placePed(p, f) {
    p.panic = p.joy = p.jump = p.mess = 0; p.y = null; p.chute = false; p.item = R() < 0.62 ? pick(['fries', 'icecream', 'hotdog', 'phone', 'phone', 'bag', 'bag', 'hat', 'watch']) : null; p.v = rr(0.9, 1.6);
    const beach = f.x < -820 && R() < 0.45, pier = f.x < -880 && Math.abs(f.z - 165) < 330 && R() < 0.35; const far = () => p.p.distanceTo(f) > (this.first ? 0 : 70);
    for (let t = 0; t < 8; t++) {
      if (pier) { p.mode = 'free'; p.box = [-1310, 157, -1005, 173]; p.p.set(rr(-1310, -1005), 6.42, rr(157, 173)); p.y = 6.42; } else if (beach) { const z = clamp(f.z + rr(-230, 230), -1440, 1140); p.mode = 'free'; p.box = [-1034, z - 40, -975, z + 40]; p.p.set(rr(-1030, -975), 0, z); p.y = null; } else { const i = Math.floor((f.x - CITY.x0) / PT + rr(-2.2, 2.2)), j = Math.floor((f.z - CITY.z0) / PT + rr(-2.2, 2.2)); if (!districtOf(i, j)) continue; p.mode = 'walk'; p.bi = i; p.bj = j; p.s = R() * 4; p.dir = R() < 0.5 ? 1 : -1; p.off = rr(10.2, 13); this.pedPos(p); }
      p.a = p.mode === 'walk' ? p.a : R() * 6; p.ra = p.a; if (far()) { p.dead = false; return; }
    } p.dead = true;
  }
  pedPos(p) { const L = PT - p.off * 2, x = roadX(p.bi) + p.off, z = roadZ(p.bj) + p.off, k = Math.floor(p.s) % 4, t = (p.s % 1) * L; if (k === 0) p.p.set(x + t, GY, z); else if (k === 1) p.p.set(x + L, GY, z + t); else if (k === 2) p.p.set(x + L - t, GY, z + L); else p.p.set(x, GY, z + L - t); p.a = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][k] + (p.dir < 0 ? Math.PI : 0); }

  /** A crowd with its hands full, all in one place on the sand */
  party(x, z, n) { for (let i = 0; i < n; i++) { const p = this.peds[i], a = i * 2.399, r = 3.2 * Math.sqrt(i + 0.6); p.mode = 'free'; p.dead = false; p.y = null; p.panic = p.joy = p.jump = p.mess = 0; p.chute = false; p.v = rr(0.9, 1.5); p.box = [x - 21, z - 24, x + 21, z + 24]; p.p.set(x + Math.cos(a) * r, 0, z + Math.sin(a) * r); p.p.y = heightAt(p.p.x, p.p.z); p.a = p.ra = a + Math.PI; p.item = pick(['fries', 'icecream', 'hotdog', 'fries', 'hotdog', 'phone', 'hat', 'bag']); } }

  /** Somebody in the eagle's feet, or on the way down under a parachute */
  ride(p, dt, pl, game) {
    const { o } = this, sc = 0.90 + ((p.i * 7) % 11) * 0.014; p.ph = (p.ph + dt * 15) % (Math.PI * 200); p.amp = p.run = p.ov = 1; let rx = 0, rz = 0; p.air += dt;
    if (p.mode === 'held') { const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw); p.p.set(pl.pos.x - s * 0.12, pl.pos.y - 0.42 - 1.62 * sc, pl.pos.z - c * 0.12); p.ra = pl.yaw; rx = clamp(pl.speed / 90) * 0.75 + Math.sin(this.t * 7) * 0.08; rz = -pl.bank * 0.6 + Math.sin(this.t * 5) * 0.12; p.p.x -= Math.sin(p.ra) * Math.sin(rx) * 1.5; p.p.z -= Math.cos(p.ra) * Math.sin(rx) * 1.5; p.p.y += (1 - Math.cos(rx)) * 1.5; p.a = p.ra; }
    else {
      const v = p.vel, open = p.air > 0.7 && p.p.y - Math.max(0, heightAt(p.p.x, p.p.z)) > 3; if (open || p.chute) { p.chute = true; v.x *= Math.exp(-1.1 * dt); v.z *= Math.exp(-1.1 * dt); v.y += (-15 - v.y) * (1 - Math.exp(-2.6 * dt)); rz = Math.sin(this.t * 2.4 + p.i) * 0.22; } else { v.y -= 16 * dt; rx = p.air * 3; }
      if (this.solids.inside(p.p.x + v.x * dt, p.p.y + 1.6, p.p.z + v.z * dt, 0.3)) { v.x *= -0.5; v.z *= -0.5; } p.p.addScaledVector(v, dt); const f = this.solids.floor(p.p.x, p.p.z, p.p.y + 0.8); if (p.p.y <= f + 0.05) { const sea = f < 0.05 && heightAt(p.p.x, p.p.z) < -0.6, r = f > 7 ? 1.5 : 4; p.p.y = p.y = sea ? -0.95 : f; p.mode = 'free'; p.box = [p.p.x - r, p.p.z - r, p.p.x + r, p.p.z + r]; p.panic = 0; p.chute = false; p.item = null; game.play.landed(p, sea); }
      if (p.chute && this.chutes < 8) { o.position.set(p.p.x + Math.sin(rz) * 3.0, p.p.y + 3.5, p.p.z); o.rotation.set(0, p.i, rz * -1); o.scale.setScalar(Math.min(1, (p.air - 0.6) * 3)); o.updateMatrix(); this.chuteM.setMatrixAt(this.chutes++, o.matrix); }
    }
    o.position.copy(p.p); o.rotation.set(rx, p.ra, rz, 'YXZ'); o.scale.setScalar(sc); o.updateMatrix(); this.pM.setMatrixAt(p.i, o.matrix); this.crowd.anim.setXYZW(p.i, p.ph, 1, 1, 0); this.crowd.pose.setXYZ(p.i, 0, 0.2, 1);
  }

  scare(at, r) { for (const p of this.peds) if (!p.dead && p.p.distanceTo(at) < r) p.panic = Math.max(p.panic, rr(3, 6)); for (const g of this.gulls) { const d = g.p.distanceTo(at); if (d < r * 1.6) g.ov.add(this.near.copy(g.p).sub(at).setY(4).normalize().multiplyScalar(26 * (1 - d / (r * 1.6)))); } for (const q of this.rabbits) if (q.p.distanceTo(at) < r) q.flee = 4; }

  update(dt, pl, game) {
    this.t += dt; const { o } = this, f = pl.pos, low = f.y - Math.max(0, heightAt(f.x, f.z)) < 26; this.first = this.t < 0.1; const T = this.t; this.grab.length = 0;
    // Traffic. North-south and east-west streets alternate every 11 s.
    const lanes = new Map(), cityD = Math.max(CITY.x0 - f.x, f.x - CITY.x1, CITY.z0 - f.z, f.z - CITY.z1, 0), n = [0, 0, 0, 0, 0, 0, 0, 0];
    if (cityD < 1200) {
      for (const c of this.cars) { if (c.dead) { if (this.first || R() < 0.2) this.placeCar(c, f); if (c.dead) continue; } if (Math.abs(c.p.x - f.x) > 1000 || Math.abs(c.p.z - f.z) > 1000) { c.dead = true; continue; } const k = `${c.vert ? 1 : 0}|${c.line}|${c.dir}|${c.lane}`; (lanes.get(k) || lanes.set(k, []).get(k)).push(c); }
      for (const l of lanes.values()) {
        l.sort((a, b) => (b.s - a.s) * a.dir); let ahead = null;
        for (const c of l) {
          const base = c.vert ? CITY.z0 : CITY.x0, end = c.vert ? CITY.z1 : CITY.x1, q = (c.s - base) / PT, nj = c.dir > 0 ? Math.ceil(q - 0.115) : Math.floor(q + 0.115), stop = base + nj * PT - c.dir * 13, ds = (stop - c.s) * c.dir, gp = (T + (c.vert ? c.line : nj) * 1.3) % 22, green = c.vert ? gp < 9.5 : gp > 11 && gp < 20.5;
          let want = c.max; if (c.stun > 0) { c.stun -= dt; want = 0; if (R() < dt * 0.5) game.audio.honk(c.p); } if (!green && ds > -1 && ds < 34) want = Math.min(want, Math.max(0, ds - 0.5) * 0.75); if (ahead) { const g = (ahead.s - c.s) * c.dir - 6.5; if (g < 26) want = Math.min(want, Math.max(0, g) * 0.8); } const v0 = c.v; c.v = want < c.v ? Math.max(want, c.v - 13 * dt) : Math.min(want, c.v + 4.5 * dt); c.nod = damp(c.nod || 0, clamp((v0 - c.v) / Math.max(dt, 0.004), -5, 13) * 0.0035, 5, dt); c.s += c.v * c.dir * dt; if ((c.dir > 0 && c.s > end + 8) || (c.dir < 0 && c.s < base - 8)) { c.dead = true; continue; } this.carPos(c); ahead = c;
          o.position.copy(c.p); o.rotation.set(c.nod + Math.sin(c.s * 0.9) * 0.0012 * Math.min(1, c.v / 8), c.vert ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); let lod = c.k * 2 + (c.p.distanceTo(f) < 55 ? 0 : 1); if (lod % 2 === 0 && n[lod] >= 60) lod++; const m = this.carM[lod]; if (n[lod] < m.instanceMatrix.count) { m.setMatrixAt(n[lod], o.matrix); m.setColorAt(n[lod]++, c.c); }
        }
      }
    }
    this.carM.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });

    const cnt = {}; const put = (kind, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => { const m = this.items[kind], k = (cnt[kind] = (cnt[kind] || 0) + 1) - 1; if (k >= 280) return; o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(k, o.matrix); }; this.put = put;
    // Walkers
    this.chutes = 0; for (const p of this.peds) {
      if (p.dead) { if (cityD < 260 && (this.first || R() < 0.25)) this.placePed(p, f); if (p.dead) { o.position.set(0, -90, 0); o.scale.setScalar(0.001); o.updateMatrix(); this.pM.setMatrixAt(p.i, o.matrix); continue; } }
      if (p.mode === 'held' || p.mode === 'fall') { this.ride(p, dt, pl, game); continue; }
      const d = p.p.distanceTo(f); if (Math.hypot(p.p.x - f.x, p.p.z - f.z) > 330 || d > 620) { p.dead = true; continue; } p.joy = Math.max(0, (p.joy || 0) - dt); p.jump = Math.max(0, (p.jump || 0) - dt);
      if (low && d < 15 && pl.speed > 14 && !pl.perched) p.panic = Math.max(p.panic, 3.5); p.panic = Math.max(0, p.panic - dt); const run = p.panic > 0, idle = !run && p.mode === 'free' && p.i % 3 === 0, v = p.v * (run ? 3.1 : 1), ease = (k) => 1 - Math.exp(-k * dt);
      p.amp += ((idle ? 0 : 1) - p.amp) * ease(6); p.run += ((run ? 1 : 0) - p.run) * ease(5); p.ov += (((run && p.i % 4 === 0 && d < 30) || p.joy > 0 ? 1 : 0) - p.ov) * ease(7); p.ph = (p.ph + cadence(v, p.run) * dt * (p.amp > 0.03 ? 1 : 0)) % (Math.PI * 200);
      if (p.mode === 'walk') { p.s = (p.s + (p.dir * v * dt) / (PT - p.off * 2) + 4) % 4; this.pedPos(p); } else { if (run) { const a = Math.atan2(p.p.x - f.x, p.p.z - f.z); p.a += wrapAngle(a - p.a) * Math.min(1, dt * 5); } else if (R() < dt * 0.25) p.a += rr(-1.4, 1.4); if (!idle) { p.p.x += Math.sin(p.ra) * v * p.amp * dt; p.p.z += Math.cos(p.ra) * v * p.amp * dt; } const b = p.box; if (p.p.x < b[0] || p.p.x > b[2] || p.p.z < b[1] || p.p.z > b[3]) { p.p.x = clamp(p.p.x, b[0], b[2]); p.p.z = clamp(p.p.z, b[1], b[3]); p.a += Math.PI * rr(0.7, 1.3); } p.p.y = p.y ?? heightAt(p.p.x, p.p.z); }
      p.ra = wrapAngle(p.ra + wrapAngle(p.a - p.ra) * ease(run ? 9 : 4.5));
      // Heads: watch the eagle when it is close, the phone when it is not, or just look about
      { const dx = f.x - p.p.x, dz = f.z - p.p.z, see = d < 55 && !pl.perched ? 1 : d < 14 ? 1 : 0, ty = see ? clamp(wrapAngle(Math.atan2(dx, dz) - p.ra), -1.15, 1.15) : Math.sin(T * 0.5 + p.i * 2.1) * Math.sin(T * 0.23 + p.i) * 0.7, tp = see ? clamp(Math.atan2(f.y - p.p.y - 1.6, Math.hypot(dx, dz)), -0.4, 0.75) : p.item === 'phone' ? -0.42 : 0; p.hy += (ty - p.hy) * ease(5); p.hp += (tp - p.hp) * ease(5); }
      const hat = p.item === 'hat', hold = !p.item || hat ? 0 : p.item === 'bag' ? 2 : 1, sc = 0.90 + ((p.i * 7) % 11) * 0.014;
      o.position.copy(p.p); o.position.y += Math.sin(clamp((p.jump || 0) / 0.55) * Math.PI) * 1.1 + (p.joy > 0 ? Math.abs(Math.sin(p.joy * 7)) * 0.3 : 0); o.rotation.set(0, p.ra, 0); o.scale.setScalar(sc); o.updateMatrix(); this.pM.setMatrixAt(p.i, o.matrix); this.crowd.anim.setXYZW(p.i, p.ph, p.amp, p.run, hold); this.crowd.pose.setXYZ(p.i, p.hy, hat ? 0 : p.hp, p.ov);
      if (p.item) { const s = Math.sin(p.ra), c = Math.cos(p.ra), h = anchor(p.ph, p.amp, p.run, hold, p.ov, hat, this.hand), up = hat ? 0 : hold === 2 ? -0.045 : 0.07, x = p.p.x + (c * h.x + s * h.z) * sc, z = p.p.z + (-s * h.x + c * h.z) * sc, y = h.y * sc + up; put(p.item, x, p.p.y + y, z, p.ra, hat ? 0.92 : hold === 2 ? 0.74 : 1.1); if (d < 130) this.grab.push({ kind: p.item, x, y: p.p.y + y, z, d, src: p, take: () => { p.item = null; p.panic = 7; } }); } else if (d < 80 && !(p.joy > 0) && p.p.y > -0.5) this.grab.push({ kind: 'person', x: p.p.x, y: p.p.y + 1.7, z: p.p.z, d, src: p, r: 2.6, take: () => {} });
    }
    this.chuteM.count = this.chutes; this.chuteM.instanceMatrix.needsUpdate = true; this.crowd.flush(f);

    // Fish
    const sea = heightAt(f.x, f.z) < 2 || f.x < -900; for (const q of this.fish) {
      if (q.dead || q.p.distanceTo(f) > 240) { q.dead = true; if (!sea) continue; const a = R() * 6.3, d = Math.sqrt(R()) * 210, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (heightAt(x, z) > -2.5) continue; q.p.set(x, -0.35, z); q.dead = false; }
      q.a += Math.sin(T * 0.7 + q.v * 9) * dt * 0.8; q.p.x += Math.sin(q.a) * q.v * dt; q.p.z += Math.cos(q.a) * q.v * dt; if (heightAt(q.p.x, q.p.z) > -1.8) q.a += Math.PI; q.j -= dt; let y = -0.30, rx = 0; if (q.j < 1.1) { const k = 1 - q.j / 1.1; y = -0.3 + Math.sin(k * Math.PI) * 1.7; rx = -Math.cos(k * Math.PI) * 1.0; if (!q.up) { q.up = 1; if (q.p.distanceTo(f) < 90) this.fx.splash(q.p, 0.5); } if (q.j < 0) { q.j = rr(4, 16); q.up = 0; if (q.p.distanceTo(f) < 90) this.fx.splash(q.p, 0.5); } } q.p.y = y;
      put('fish', q.p.x, y, q.p.z, q.a + Math.sin(T * 14 + q.v * 5) * 0.16, 2.1, rx); this.grab.push({ kind: 'fish', x: q.p.x, y, z: q.p.z, d: q.p.distanceTo(f), src: q, take: () => { q.dead = true; this.fx.splash(q.p, 2.2); } });
    }
    // Rabbits
    for (const q of this.rabbits) {
      if (q.dead || q.p.distanceTo(f) > 260) { q.dead = true; const a = R() * 6.3, d = rr(this.first ? 20 : 90, 230), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d, h = heightAt(x, z); if (h < 6 || h > 420 || inCity(x, z, 25)) continue; q.p.set(x, h, z); q.dead = false; }
      const d = q.p.distanceTo(f); if (d < 26 && low) q.flee = 3; q.flee = Math.max(0, (q.flee || 0) - dt); q.t -= dt; if (q.t < 0) { q.t = q.flee ? 0.36 : rr(0.5, 3); q.hop = 1; q.a = q.flee ? Math.atan2(q.p.x - f.x, q.p.z - f.z) + rr(-0.7, 0.7) : q.a + rr(-0.9, 0.9); } q.hop = Math.max(0, q.hop - dt * (q.flee ? 3 : 2.4)); if (q.hop > 0) { const v = q.flee ? 8.5 : 1.8; q.p.x += Math.sin(q.a) * v * dt; q.p.z += Math.cos(q.a) * v * dt; } const h = heightAt(q.p.x, q.p.z); q.p.y = h; const y = h + Math.sin(q.hop * Math.PI) * 0.35; put('rabbit', q.p.x, y, q.p.z, q.a, 1.6, -Math.cos(q.hop * Math.PI) * 0.3 * (q.hop > 0)); this.grab.push({ kind: 'rabbit', x: q.p.x, y: y + 0.25, z: q.p.z, d, src: q, take: () => { q.dead = true; } });
    }
    // Gulls
    this.gulls.forEach((g, i) => { g.a += g.s * dt; g.ov.multiplyScalar(Math.exp(-dt * 0.8)); g.off.addScaledVector(g.ov, dt).multiplyScalar(Math.exp(-dt * 0.16)); const x = g.c.x + Math.cos(g.a) * g.r + g.off.x, z = g.c.z + Math.sin(g.a) * g.r * 0.8 + g.off.z, y = g.c.y + g.h + Math.sin(T * 0.4 + g.ph) * 4 + g.off.y; o.position.set(x, y, z); o.rotation.set(0, Math.atan2(x - g.p.x, z - g.p.z), 0.35, 'YXZ'); o.scale.setScalar(1.7); o.updateMatrix(); this.gM.setMatrixAt(i, o.matrix); g.p.set(x, y, z); g.ph += dt * (g.ov.length() > 2 ? 17 : 5 + 4 * Math.sin(T * 0.6 + i)); this.gA.setX(i, g.ph); }); this.gM.instanceMatrix.needsUpdate = this.gA.needsUpdate = true;
    // Boats
    this.boats.forEach((b, i) => { b.a += (b.s / b.r) * dt; const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r; b.x = x; b.z = z; b.h = -b.a; o.position.set(x, 0.35 + Math.sin(T * 0.9 + i) * 0.22, z); o.rotation.set(Math.sin(T * 0.8 + i) * 0.03 - b.s * 0.006, -b.a, Math.sin(T * 0.7 + i * 2) * 0.05, 'YXZ'); o.scale.setScalar(1.15); o.updateMatrix(); this.boatM.setMatrixAt(i, o.matrix); if (b.s > 3 && Math.hypot(x - f.x, z - f.z) < 420 && R() < dt * 22) { this.near.set(x + Math.sin(b.a) * 6, 0.3, z - Math.cos(b.a) * 6); this.fx.emit(this.near, this.solidsBuf.set(rr(-1, 1), 0.6, rr(-1, 1)), { life: 3.2, s0: 0.7, s1: 3.2, a: 0.38, drag: 1.4, g: 0.35 }); } }); this.boatM.count = this.boats.length; this.boatM.instanceMatrix.needsUpdate = true;
    for (const b of this.balloons) { const u = b.userData; b.position.set(u.x + Math.sin(T * 0.012 + u.i * 2) * 260, u.y + Math.sin(T * 0.05 + u.i) * 26, u.z + Math.cos(T * 0.010 + u.i) * 260); b.rotation.y = T * 0.03 + u.i; }

    this.courierUpdate(dt, pl);
    for (const e of game.extraLoot || []) { if (e.dead) continue; put(e.kind, e.x, e.y + Math.sin(T * 2) * 0.12, e.z, T * 1.2, e.s || 1.6); this.grab.push({ kind: e.kind, x: e.x, y: e.y, z: e.z, d: Math.hypot(e.x - f.x, e.y - f.y, e.z - f.z), src: e, r: e.r, take: () => { e.dead = true; } }); }
    game.play?.draw(put, dt); for (const k in this.items) { const m = this.items[k]; m.count = Math.min(280, cnt[k] || 0); m.instanceMatrix.needsUpdate = true; }
  }

  addCourier(path, speed) { const c = { path, i: 1, p: path[0].clone(), v: new V3(), speed, has: true }; this.couriers.push(c); return c; }
  courierUpdate(dt, pl) {
    const { o } = this; this.couriers = this.couriers.filter((c) => !c.gone); this.couriers.forEach((c, i) => { const t = c.path[c.i], close = c.p.distanceTo(pl.pos); if (c.has) { const sp = c.speed * (close > 170 ? 0.45 : 1); const d = this.near.copy(t).sub(c.p), l = d.length(); if (l < 14) c.i = (c.i + 1) % c.path.length; c.v.lerp(d.multiplyScalar(sp / l), 1 - Math.exp(-2.6 * dt)); c.p.addScaledVector(c.v, dt); } else { c.p.y += 22 * dt; if (c.p.y > pl.pos.y + 150) c.gone = true; }
      o.position.copy(c.p); o.rotation.set(0.3, Math.atan2(c.v.x, c.v.z), Math.sin(this.t * 4) * 0.1, 'YXZ'); o.scale.setScalar(2); o.updateMatrix(); if (i < 4) this.courierM.setMatrixAt(i, o.matrix); if (c.has) { this.put('parcel', c.p.x, c.p.y - 0.75, c.p.z, o.rotation.y, 1.9); this.grab.push({ kind: 'parcel', x: c.p.x, y: c.p.y - 0.75, z: c.p.z, d: close, src: c, r: 3.4, take: () => { c.has = false; } }); } }); this.courierM.count = Math.min(4, this.couriers.length); this.courierM.instanceMatrix.needsUpdate = true;
  }
}

// Architecture you can touch: balconies, ledges, cornices, awnings, fire escapes, tower fins and rooftop life.
import { onStage } from './sets.js';
import * as THREE from 'three';
import { rng } from './util.js';
import { box, cyl, merge, propMat } from './lib.js';
import { Scatter } from './flora.js';

const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BAY = { 0: 1.65, 1: 2.9, 2: 3.6, 3: 2.9, 5: 3.9 };

function geos() {
  const W = 0xffffff, rail = 0xdfe4e6, parts = [box(1, 0.16, 1.35, 0, 0, 0.67, W), box(1, 0.06, 0.07, 0, 1.02, 1.30, rail), box(0.05, 0.06, 1.3, -0.47, 1.02, 0.66, rail), box(0.05, 0.06, 1.3, 0.47, 1.02, 0.66, rail)];
  for (let i = 0; i < 12; i++) parts.push(box(0.010, 0.94, 0.035, -0.47 + (i / 11) * 0.94, 0.55, 1.30, rail)); const balcony = merge(parts), balconyFar = merge([box(1, 0.16, 1.35, 0, 0, 0.67, W), box(1, 0.95, 0.05, 0, 0.55, 1.30, 0xb8c0c4)]);
  const aw = new THREE.BufferGeometry(); { const p = [], n = [], c = [], N = 10; const q = (a, b, d, e, k) => { const u = new THREE.Vector3().subVectors(b, a), v = new THREE.Vector3().subVectors(e, a), m = u.cross(v).normalize(); for (const t of [a, b, d, a, d, e]) { p.push(t.x, t.y, t.z); n.push(m.x, m.y, m.z); c.push(k, k, k); } }; for (let i = 0; i < N; i++) { const a = -0.5 + i / N, b = a + 1 / N, k = i % 2 ? 1 : 0.42, V = (x, y, z) => new THREE.Vector3(x, y, z); q(V(a, 0, 1.5), V(b, 0, 1.5), V(b, 0.95, 0), V(a, 0.95, 0), k); q(V(a, -0.32, 1.5), V(b, -0.32, 1.5), V(b, 0, 1.5), V(a, 0, 1.5), k); } aw.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); aw.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); aw.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); aw.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3), 1)); }
  const iron = 0x2b2f33, esc = [box(4.4, 0.07, 1.15, 0, 0, 0.62, iron), box(4.4, 0.05, 0.05, 0, 0.95, 1.17, iron), box(4.4, 0.04, 0.04, 0, 0.5, 1.17, iron), box(0.05, 0.05, 1.1, -2.18, 0.95, 0.62, iron), box(0.05, 0.05, 1.1, 2.18, 0.95, 0.62, iron), box(4.5, 0.08, 0.05, 0, 1.75, 0.16, iron, 0, 0, 0, 0.785), box(4.5, 0.08, 0.05, 0, 1.75, 0.74, iron, 0, 0, 0, 0.785)];
  for (let i = 0; i < 9; i++) esc.push(box(0.035, 0.95, 0.035, -2.15 + i * 0.5375, 0.48, 1.17, iron)); for (let i = 0; i < 9; i++) esc.push(box(0.36, 0.04, 0.6, -1.5 + i * 0.36, 0.25 + i * 0.36, 0.45, iron));
  const unit = box(1, 1, 1, 0, 0, 0, W);
  const acw = merge([box(0.78, 0.46, 0.55, 0, 0, 0.2, 0xcfd3d2), box(0.66, 0.34, 0.02, 0, 0, 0.485, 0x767c7e)]);
  const g1 = 0x5f8f3c, g2 = 0x7bab47, umb = (x, z, c) => [cyl(0.05, 0.05, 2.3, x, 1.15, z, 0xe9e4d6, 0, 6), cyl(0.05, 1.5, 0.55, x, 2.45, z, c, 0, 10), box(0.75, 0.14, 1.9, x + 1.3, 0.38, z, 0xfbf6ea), box(0.75, 0.6, 0.14, x + 1.3, 0.66, z - 0.95, 0xfbf6ea, 0, 0, -0.5, 0)];
  const deck = merge([box(9, 0.12, 6, 0, 0.06, 0, 0x9a6f4a), ...umb(-2.8, -1.2, 0xff6f61), ...umb(0.2, 0.8, 0x2fc0b2), ...umb(2.9, -1.0, 0xffcb45), box(9, 0.7, 0.7, 0, 0.4, 3.2, 0xf4ece0), ...[-3.6, -2.2, -0.8, 0.6, 2.0, 3.4].map((x, i) => ({ g: new THREE.IcosahedronGeometry(0.62, 1), c: i % 2 ? g1 : g2, m: new THREE.Matrix4().makeTranslation(x, 1.05, 3.2) }))]);
  const plant = merge([box(4.2, 2.7, 3.2, 0, 1.35, 0, 0xb9b2a6), box(4.5, 0.2, 3.5, 0, 2.75, 0, 0x8d877c), box(1, 2, 0.08, 0.8, 1, 1.63, 0x4b4f55), cyl(0.28, 0.28, 1.5, 3.2, 0.75, 0.4, 0xaeb4b6, 0, 10), cyl(0.42, 0.42, 0.25, 3.2, 1.6, 0.4, 0x8f9698, 0, 10), cyl(0.28, 0.28, 1.1, 3.2, 0.55, -0.9, 0xaeb4b6, 0, 10), box(6, 0.45, 0.6, -4.8, 0.7, 0.4, 0xc2c7c8), box(0.6, 0.45, 4, -7.6, 0.7, -1.3, 0xc2c7c8)]);
  const solar = merge([0, 1, 2].flatMap((i) => [box(6.2, 0.08, 1.7, 0, 0.75, i * 2.3 - 2.3, 0x1c2f52, 0, 0, 0.45, 0), box(6.2, 0.05, 0.05, 0, 0.4, i * 2.3 - 1.6, 0x9aa3a8), ...[-2, 0, 2].map((x) => box(0.04, 0.10, 1.66, x, 0.76, i * 2.3 - 2.3, 0xcfd6da, 0, 0, 0.45, 0))]));
  const garden = merge([box(8, 0.5, 5, 0, 0.25, 0, 0x8f6a48), box(7.7, 0.12, 4.7, 0, 0.5, 0, 0x5b7a35), ...Array.from({ length: 11 }, (_, i) => ({ g: new THREE.IcosahedronGeometry(0.5 + (i % 3) * 0.22, 1), c: i % 2 ? g1 : g2, m: new THREE.Matrix4().makeTranslation(-3.4 + (i % 6) * 1.35, 0.85, i < 6 ? -1.4 : 1.3) }))]);
  return { balcony, balconyFar, aw, esc: merge(esc), unit: merge([unit]), acw, kits: [deck, plant, solar, garden] };
}

export function buildDetail(scene, B, groundY) {
  const r = rng(404), G = geos(), I = { box: [], balcony: [], aw: [], esc: [], acw: [], kits: [[], [], [], []] }, C = new THREE.Color(), rgb = (h, k = 1) => { C.set(h); return [C.r * k, C.g * k, C.b * k]; };
  const AWN = [0xe2483d, 0x1f8f86, 0xf0a92c, 0x3568b0, 0xd9527f, 0x3f7d46];
  const ring = (b, y, out, th, c) => I.box.push({ x: b.x, y, z: b.z, sx: b.w + out * 2, sy: th, sz: b.d + out * 2, s: 1, c });
  for (const b of B) {
    const st = b.style, t = rgb(b.tint, 1.05), cream = [0.90, 0.85, 0.76], fl = b.floor, base = b.y < groundY + 1, floors = Math.floor((b.h - 1.1) / fl), top = b.y + b.h;
    if (st === 4) { ring(b, top - 0.3, 0.35, 0.5, rgb(b.tint, 0.7)); continue; }
    if (st === 2) { for (let k = 0; k < floors; k++) if (k || !base) ring(b, b.y + (k + 0.87) * fl, 0.55, 0.2, cream); ring(b, top - 0.12, 0.28, 0.5, cream); }
    if (st === 1 || st === 3) { const c = st === 3 ? rgb(0xcbb89c) : rgb(b.tint, 1.25); ring(b, top - 0.30, 0.75, 0.34, c); ring(b, top - 0.72, 0.42, 0.5, c); for (let k = base ? 2 : 1; k < floors - 1; k += 5) ring(b, b.y + k * fl + 0.02, 0.22, 0.26, c); if (base) ring(b, b.y + 4.5, 0.34, 0.34, c); }
    if (st === 5) ring(b, b.y + 0.2, 0.12, 0.7, rgb(0x9c9184));
    if (st === 0) ring(b, top - 0.25, 0.22, 0.6, rgb(0xb9c3c8));
    FACES.forEach(([nx, nz], f) => {
      const W = nx ? b.d : b.w, off = (nx ? b.w : b.d) / 2, ry = Math.atan2(nx, nz), n = Math.max(1, Math.floor((W - 0.8) / BAY[st])), cw = (W - 0.8) / n, at = (u, y, o = 0) => ({ x: b.x + nx * (off + o) + (nx ? 0 : u), y, z: b.z + nz * (off + o) + (nx ? u : 0), r: ry });
      const uOf = (i) => -W / 2 + 0.4 + (i + 0.5) * cw;
      if (st === 0) { const step = b.h > 80 ? 3 : 2, c = rgb(0xaab6bd); for (let i = 0; i <= n; i += step) I.box.push({ ...at(-W / 2 + 0.4 + i * cw, b.y + b.h / 2, 0.12), sx: 0.17, sy: b.h - 1, sz: 0.46, s: 1, c }); }
      if (st === 2) {
        I.box.push({ ...at(0, b.y + b.h / 2 + 0.9, 0.18), sx: 1.8, sy: b.h + 1.8, sz: 0.62, s: 1, c: cream });
        if (f < 2 || r() < 0.4) for (let k = base ? 1 : 0; k < floors; k++) for (let i = 0; i < n; i++) if (Math.abs(uOf(i)) > 1.7 && (i + k + ((b.seed * 9) | 0)) % 5 !== 0) I.balcony.push({ ...at(uOf(i), b.y + k * fl + 0.1), sx: cw * 0.86, s: 1, c: t });
      }
      if (st === 5 && b.h > 6 && f === 2) for (let i = 0; i < n; i++) I.balcony.push({ ...at(uOf(i), b.y + fl + 0.1), sx: cw * 0.9, s: 1, c: [0.9, 0.88, 0.84] });
      if ((st === 1 || st === 3) && b.h < 90) { const e = st === 3 && f === ((b.seed * 4) | 0) && W > 12 ? n >> 1 : -9; if (e > 0) for (let k = 1; k < floors; k++) I.esc.push({ ...at(uOf(e), b.y + k * fl + 0.55), s: 1, sy: fl / 3.4 }); for (let k = 2; k < floors; k++) for (let i = 0; i < n; i++) if (Math.abs(i - e) > 1 && r() < 0.10) I.acw.push({ ...at(uOf(i), b.y + (k + 0.36) * fl), s: 1 }); }
      if (base && st !== 5 && b.h > 6) { const m = Math.floor(W / 6.4), col = AWN[(b.seed * 60 + f) % AWN.length | 0]; for (let i = 0; i < m; i++) if (r() < 0.62) I.aw.push({ ...at(-W / 2 + (i + 0.5) * 6.4, b.y + 3.25, 0.03), sx: 5.9, s: 1, c: rgb(r() < 0.8 ? col : r.pick(AWN), 1.1) }); }
    });
    // Rooftops: decks by the beach, plant rooms, panels and gardens in town
    const roomy = b.w > 11 && b.d > 9; if (roomy && st !== 5) { const m = b.w * b.d > 420 ? 2 : 1; for (let k = 0; k < m; k++) { const kind = st === 2 ? r.pick([0, 0, 3]) : st === 0 ? r.pick([1, 1, 2]) : r.pick([0, 1, 1, 2, 3]); I.kits[kind].push({ x: b.x + (k ? -1 : 1) * b.w * 0.27, y: top, z: b.z + (r() < 0.5 ? 1 : -1) * b.d * 0.24, r: b.w > b.d ? 0 : Math.PI / 2, s: Math.min(1, Math.min(b.w, b.d) / 17) }); } }
  }
  // Drop anything whose footprint is buried under a higher tier of the same block
  const tiers = B.filter((b) => b.y > groundY + 1); const buried = (q) => tiers.some((b) => Math.abs(b.y - q.y) < 0.6 && Math.abs(b.x - q.x) < b.w / 2 + 4 && Math.abs(b.z - q.z) < b.d / 2 + 4); I.kits = I.kits.map((l) => l.filter((q) => !buried(q) && !onStage(q.x, q.y, q.z)));
  const plain = propMat({ rough: 0.72 }), shiny = propMat({ rough: 0.45, metal: 0.3 }), cloth = propMat({ rough: 0.9 }); cloth.side = THREE.DoubleSide;
  const S = [new Scatter(scene, I.box, [{ geo: G.unit, mat: plain, dist: 1500, cast: true }], 160), new Scatter(scene, I.balcony, [{ geo: G.balcony, mat: plain, dist: 85, cast: true }, { geo: G.balconyFar, mat: plain, dist: 620, cast: true }]), new Scatter(scene, I.aw, [{ geo: G.aw, mat: cloth, dist: 420, cast: true }]), new Scatter(scene, I.esc, [{ geo: G.esc, mat: shiny, dist: 330, cast: true }]), new Scatter(scene, I.acw, [{ geo: G.acw, mat: plain, dist: 240, cast: true }]), ...I.kits.map((l, i) => new Scatter(scene, l, [{ geo: G.kits[i], mat: i === 2 ? shiny : plain, dist: 700, cast: true }]))];
  return { counts: Object.fromEntries(Object.entries(I).map(([k, l]) => [k, k === 'kits' ? l.map((q) => q.length) : l.length])), update(cam, fr) { for (const s of S) s.update(cam, fr); } };
}

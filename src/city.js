// Talon Coast's built world: districts, buildings with parallax interiors, landmarks, signs and collision boxes.
import * as THREE from 'three';
import { rng, hash2, clamp, lerp } from './util.js';
import { U, patch, propMat, merge, box, cyl } from './lib.js';
import { CITY, NEST, ISLE, heightAt } from './terrain.js';
import { buildDetail } from './detail.js';
import { buildSets, onStage, plankMat } from './sets.js';

const { x0, z0, pitch, nx, nz, road, y: GY } = CITY;
export const roadX = (i) => x0 + i * pitch, roadZ = (j) => z0 + j * pitch;

export function districtOf(i, j) {
  if (i < 0 || j < 0 || i >= nx || j >= nz) return null;
  if (i >= 6 && i <= 8 && j >= 14 && j <= 17) return 'park';
  if (j >= 24) return 'harbor';
  if (i <= 1) return 'shore';
  if (hash2(i + 31, j + 17) < 0.045) return 'park';
  const d = Math.hypot(i - 7.5, (j - 8.5) * 0.9);
  return d < 3.6 ? 'downtown' : d < 6.6 ? 'midtown' : 'roost';
}
const NAMES = { park: 'Plover Park', harbor: 'Gullet Harbor', shore: 'Neon Shore', downtown: 'Downtown', midtown: 'Midtown', roost: 'Little Roost' };
export const isPark = (x, z) => districtOf(Math.floor((x - x0) / pitch), Math.floor((z - z0) / pitch)) === 'park';
export function placeName(x, z) {
  const d = districtOf(Math.floor((x - x0) / pitch), Math.floor((z - z0) / pitch));
  if (d) return NAMES[d];
  if (Math.hypot(x - ISLE.x, z - ISLE.z) < 480) return 'Lantern Key';
  if (Math.hypot(x - NEST.x, z - NEST.z) < 260) return 'The Aerie';
  const h = heightAt(x, z);
  if (x < -940 && x > -1110 && Math.abs(z) < 1500) return 'Neon Shore Beach';
  if (h < 0) return x < -900 ? 'Sundown Bay' : 'Open ocean';
  if (h > 480) return 'Mount Talon';
  if (x > 1000) return h > 130 ? 'Pinion Range' : 'Hollow Meadows';
  return x < -1500 ? 'The Keys' : z < 0 ? 'North Bluffs' : 'South Marsh';
}

// ---------- collision ----------
export class Solids {
  constructor() { this.map = new Map(); this.C = 110; this.stamp = 0; }
  add(minx, miny, minz, maxx, maxy, maxz, tag) {
    const b = { minx, miny, minz, maxx, maxy, maxz, tag, s: 0 };
    for (let i = Math.floor(minx / this.C); i <= Math.floor(maxx / this.C); i++) for (let j = Math.floor(minz / this.C); j <= Math.floor(maxz / this.C); j++) {
      const k = i * 4096 + j; (this.map.get(k) || this.map.set(k, []).get(k)).push(b);
    }
    return b;
  }
  near(x, z, r, fn) {
    const s = ++this.stamp;
    for (let i = Math.floor((x - r) / this.C); i <= Math.floor((x + r) / this.C); i++) for (let j = Math.floor((z - r) / this.C); j <= Math.floor((z + r) / this.C); j++) {
      const l = this.map.get(i * 4096 + j); if (l) for (const b of l) if (b.s !== s) { b.s = s; fn(b); }
    }
  }
  floor(x, z, y) { // highest surface at or just above y
    let f = Math.max(heightAt(x, z), 0);
    this.near(x, z, 0.5, (b) => { if (x > b.minx && x < b.maxx && z > b.minz && z < b.maxz && b.maxy <= y + 1.5 && b.maxy > f) f = b.maxy; });
    return f;
  }
  inside(x, y, z, r = 0) {
    let hit = null;
    this.near(x, z, r + 0.5, (b) => { if (!hit && x > b.minx - r && x < b.maxx + r && z > b.minz - r && z < b.maxz + r && y > b.miny - r && y < b.maxy + r) hit = b; });
    return hit;
  }
  ray(o, d, max) { // coarse march, used by the camera and pursuers
    for (let t = 0; t < max; t += 1.0) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < heightAt(x, z) || this.inside(x, y, z, 0.2)) return t; }
    return max;
  }
}

const PASTEL = [0xdb9a86, 0xe4c99c, 0x9abfb4, 0xd99ca6, 0xa9bccf, 0xece2cf, 0xc4acc2, 0xe2b77c, 0xe8dccb];
const STONE = [0xc2ab90, 0xa39483, 0xd6c3a2, 0x8b7b6d, 0xb58c74, 0xdccdb6];
const BRICK = [0x8a4a38, 0x9d6248, 0x74443a, 0xb0806a, 0xc49a7c];
const HOUSE = [0xf1e2c8, 0xe9b89a, 0xb9d3cf, 0xe8d28e, 0xd7a3a0, 0xf4efe4];
const GLASS = [0x7fa6bd, 0x6c8fae, 0x91b3b8, 0x8c9cb8, 0x5f8791, 0xb09a86];

export function buildCity(scene, solids) {
  const r = rng(2026), B = [], P = { ac: [], tank: [], mast: [], pool: [], roofs: [] }, ads = [];
  const roofs = [];                       // good perches and loot spots
  const add = (x, z, w, d, y, h, style, tint, o = {}) => { B.push({ x, z, w, d, y, h, style, tint, seed: r(), floor: o.floor || 3.4, lit: o.lit ?? 0.42 }); };
  const solid = (x, z, w, d, y1, y2) => solids.add(x - w / 2, y1, z - d / 2, x + w / 2, y2, z + d / 2, 'building');
  const dressRoof = (x, z, w, d, top, tall) => {
    const n = Math.min(5, 1 + Math.floor((w * d) / 260));
    for (let k = 0; k < n; k++) P.ac.push([x + r.range(-0.34, 0.34) * w, top, z + r.range(-0.34, 0.34) * d, r.range(1.4, 2.6), r() < 0.5 ? 0 : Math.PI / 2]);
    if (tall && r() < 0.5) P.mast.push([x, top, z, r.range(0.8, 1.7), 0]);
    else if (!tall && r() < 0.28) P.tank.push([x + w * 0.2, top, z - d * 0.2, r.range(0.9, 1.3), r() * 6]);
    roofs.push({ x, y: top, z, w, d });
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const D = districtOf(i, j), bx = roadX(i) + 14, bz = roadZ(j) + 14, S = pitch - 28;
    if (D === 'park') continue;
    if (D === 'harbor') {
      if (i < 3) continue;
      const c = r.int(1, 2);
      for (let k = 0; k < c; k++) { const w = S * 0.88, d = S / c - 8, h = r.range(9, 15), x = bx + S / 2, z = bz + (k + 0.5) * (S / c); add(x, z, w, d, GY, h, 4, r.pick([0x8c9aa0, 0xa58f78, 0x7d8d86, 0xa86f55]), { lit: 0.1 }); solid(x, z, w, d, 0, GY + h); dressRoof(x, z, w, d, GY + h, false); }
      continue;
    }
    if (D === 'shore') {
      const n = 3;
      for (let k = 0; k < n; k++) for (let q = 0; q < 2; q++) {
        const w = S / 2 - 6, d = S / n - 4, x = bx + (q + 0.5) * (S / 2), z = bz + (k + 0.5) * (S / n), fl = r.int(3, i === 0 ? 13 : 8), h = fl * 3.3 + 2, t = r.pick(PASTEL);
        add(x, z, w, d, GY, h, 2, t, { floor: 3.3, lit: 0.6 }); solid(x, z, w, d, 0, GY + h);
        const w2 = w * 0.36, h2 = r.range(4, 9); add(x, z, w2, d * 0.5, GY + h, h2, 2, t, { floor: 3.3 }); solid(x, z, w2, d * 0.5, GY + h, GY + h + h2);
        dressRoof(x - w * 0.32, z, w * 0.3, d * 0.9, GY + h, false);
        if (r() < 0.35) ads.push({ x: x - w / 2 - 0.4, y: GY + h * 0.62, z, w: 11, h: 5.5, ry: -Math.PI / 2 });
      }
      continue;
    }
    if (D === 'roost') {
      for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) {
        if (r() < 0.10) continue;
        const cx = bx + (a + 0.5) * (S / 3), cz = bz + (b + 0.5) * (S / 4), w = r.range(12, 18), d = r.range(10, 14), h = r.pick([3.6, 3.6, 6.8, 6.8, 10]);
        const shop = r() < 0.2; add(cx, cz, w, d, GY, h, shop ? 3 : 5, r.pick(shop ? BRICK : HOUSE), { floor: 3.3, lit: 0.45 }); solid(cx, cz, w, d, 0, GY + h);
        if (h < 9 && !shop) { P.roofs.push([cx, GY + h, cz, w + 1.2, d + 1.2, r.range(2, 3.2), r.pick([0xa4492e, 0x8d5a3e, 0x6c5a52, 0xb35f3a])]); if (r() < 0.35) P.pool.push([cx + w * 0.1, GY + 0.06, cz + d / 2 + 3.4, 1, 0]); }
        else dressRoof(cx, cz, w, d, GY + h, false);
      }
      continue;
    }
    const down = D === 'downtown', dist = Math.hypot(i - 7.5, (j - 8.5) * 0.9);
    const lots = down ? r.pick([1, 2, 2, 4]) : r.pick([2, 4, 4, 6]);
    const cols = lots === 1 ? 1 : 2, rows = lots === 6 ? 3 : lots === 4 ? 2 : 1;
    for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
      const w = S / cols - 5, d = S / rows - 5, x = bx + (a + 0.5) * (S / cols), z = bz + (b + 0.5) * (S / rows);
      let h = down ? lerp(300, 95, clamp(dist / 3.8)) * r.range(0.55, 1.15) : r.range(18, 74);
      if (down && lots === 1) h *= 1.12;
      const style = down ? (r() < 0.66 ? 0 : 1) : r.pick([1, 1, 3, 3, 0]), tint = r.pick(style === 0 ? GLASS : style === 3 ? BRICK : STONE);
      if (h > 60) {
        let y = GY, W = w, Dp = d, left = h; const tiers = r.int(2, 4);
        const pod = r.range(9, 17); add(x, z, w, d, y, pod, style === 0 ? 1 : style, r.pick(STONE), { floor: 4.6, lit: 0.7 }); solid(x, z, w, d, 0, y + pod); y += pod; left -= pod;
        for (let t = 0; t < tiers; t++) {
          const f = t === tiers - 1 ? 1 : r.range(0.42, 0.62), th = left * f; W *= r.range(0.72, 0.92); Dp *= r.range(0.72, 0.92);
          add(x, z, W, Dp, y, th, style, tint, { floor: 3.9, lit: r.range(0.25, 0.6) }); solid(x, z, W, Dp, y, y + th); y += th; left -= th;
        }
        dressRoof(x, z, W, Dp, y, true);
      } else { add(x, z, w, d, GY, h, style, tint, { lit: r.range(0.3, 0.6) }); solid(x, z, w, d, 0, GY + h); dressRoof(x, z, w, d, GY + h, false); }
      if (r() < (down ? 0.35 : 0.3)) { const s = r() < 0.5 ? 1 : -1; const y = GY + Math.min(h * 0.5, r.range(10, 24)); ads.push({ x: x + s * (w / 2 + 0.5), y, z, w: 13, h: 6.5, ry: (s * Math.PI) / 2 }); }
    }
  }

  for (const k of ['ac', 'tank']) P[k] = P[k].filter((q) => !onStage(q[0], q[1], q[2])); for (const q of P.mast) if (onStage(q[0], q[1], q[2])) q[2] += 15.5; buildSets(scene, solids);

  // Buildings: one instanced draw
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mesh = new THREE.InstancedMesh(g, facadeMaterial(), B.length);
  const info = new Float32Array(B.length * 4), tint = new Float32Array(B.length * 3), M = new THREE.Matrix4(), c = new THREE.Color();
  B.forEach((b, k) => { M.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z); mesh.setMatrixAt(k, M); info.set([b.style, b.seed, b.floor, b.lit], k * 4); c.set(b.tint); tint.set([c.r, c.g, c.b], k * 3); });
  g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);

  const inst = (geo, mat, list, sy = false, cast = true) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length; const o = new THREE.Object3D();
    list.forEach((p, k) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[4] || 0, 0); o.scale.setScalar(p[3] || 1); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m;
  };
  const steel = propMat({ rough: 0.55, metal: 0.25 });
  inst(merge([box(1.6, 1, 1.2, 0, 0.5, 0, 0x9aa0a2), cyl(0.42, 0.42, 0.1, -0.3, 1.03, 0, 0x33383a), box(0.5, 0.6, 1, 0.95, 0.3, 0, 0x7e8486)]), steel, P.ac);
  inst(merge([cyl(1.7, 1.7, 3.2, 0, 4.2, 0, 0x7a5236), cyl(0.1, 1.9, 1.3, 0, 6.4, 0, 0x4a3a30), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cyl(0.1, 0.1, 2.7, a, 1.35, b, 0x3c3c3c))]), steel, P.tank);
  inst(merge([cyl(0.12, 0.5, 26, 0, 13, 0, 0xb8bec2), cyl(0.05, 0.1, 9, 0, 30, 0, 0xc2392b), cyl(0.35, 0.35, 0.7, 0, 34.6, 0, 0xff2a1a, 6), cyl(1, 1, 0.2, 0, 16, 0, 0xffffff), cyl(0.8, 0.8, 0.2, 0, 20, 0, 0xffffff)]), propMat({ glow: 9, night: 0 }), P.mast);
  inst(merge([box(8, 0.1, 4.6, 0, 0, 0, 0xe8e2d6), box(7, 0.12, 3.6, 0, 0.02, 0, 0x25b7c4, 0.35)]), propMat({ rough: 0.12, glow: 1.6 }), P.pool, false, false);
  // Hip roofs for the houses
  { const hg = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0).toNonIndexed(); hg.computeVertexNormals();
    const m = new THREE.InstancedMesh(hg, patch(new THREE.MeshStandardMaterial({ roughness: 0.85 }), { vPars: 'varying vec3 vR;', vMain: 'vR = (instanceMatrix * vec4(position, 1.0)).xyz;', fPars: 'varying vec3 vR;', fColor: 'diffuseColor.rgb *= 0.72 + 0.4 * smoothstep(0.1, 0.5, abs(fract(vR.y * 3.2) - 0.5) + fract((vR.x + vR.z) * 1.6) * 0.15);' }), P.roofs.length);
    const o = new THREE.Object3D(); P.roofs.forEach((p, k) => { o.position.set(p[0], p[1], p[2]); o.scale.set(p[3], p[5], p[4]); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.set(p[6])); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  buildAds(scene, ads);
  return { roofs, landmarks: buildLandmarks(scene, solids), detail: buildDetail(scene, B, GY), count: B.length };
}

function facadeMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.8 }), {
    vPars: 'attribute vec4 aInfo; attribute vec3 aTint; varying vec3 vP, vNo, vSz, vWo, vTint; varying vec4 vI;',
    vMain: 'vSz = vec3(instanceMatrix[0][0], instanceMatrix[1][1], instanceMatrix[2][2]); vP = position * vSz; vNo = normal; vTint = aTint; vI = aInfo; vWo = (instanceMatrix * vec4(position, 1.0)).xyz;',
    fPars: /* glsl */`
varying vec3 vP, vNo, vSz, vWo, vTint; varying vec4 vI;
float gRo = 0.85, gMe = 0.0; vec3 gEm = vec3(0.0); vec2 gTilt = vec2(0.0);
float bandAA(float x, float a, float b) { float w = fwidth(x) + 1e-4; return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
vec3 room(vec2 f, vec2 sz, vec3 V, float dn, float du, vec2 id, float seed, out float lamp) {
  vec3 p = vec3(f * sz, 0.0), d = vec3(du, V.y, max(dn, 0.05)); float depth = 4.5;
  vec3 t = vec3(((d.x > 0.0 ? sz.x : 0.0) - p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), ((d.y > 0.0 ? sz.y : 0.0) - p.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y), depth / d.z);
  float m = min(t.x, min(t.y, t.z)); vec3 q = p + d * m; vec3 h = h23(id + seed * 91.0);
  vec3 wall = mix(vec3(0.62, 0.50, 0.38), vec3(0.42, 0.50, 0.56), h.x);
  vec3 c = m == t.z ? wall : m == t.y ? (d.y > 0.0 ? vec3(0.85) : vec3(0.28, 0.18, 0.11)) : wall * 0.7;
  if (m == t.z) { float fx = q.x / sz.x; c *= mix(1.0, 0.25, step(q.y, 0.9 + h.y * 0.9) * step(h.z * 0.5, fx) * step(fx, h.z * 0.5 + 0.45)); c = mix(c, h * 0.9, step(1.4, q.y) * step(q.y, 2.3) * step(0.62, fx) * step(fx, 0.85) * step(0.5, h.x)); }
  lamp = 1.0 / (1.0 + dot(q - vec3(sz.x * 0.5, sz.y, 2.0), q - vec3(sz.x * 0.5, sz.y, 2.0)) * 0.16);
  return c * lamp;
}`,
    fColor: /* glsl */`
{
  float st = floor(vI.x + 0.5), seed = vI.y; vec3 grime = texture2D(uNoiseTex, vec2(vP.x + vP.z, vP.y) / 34.0 + seed).rgb;
  vec3 V = normalize(vWo - cameraPosition);
  if (vNo.y > 0.5) {
    vec3 rf = mix(vec3(0.24, 0.23, 0.22), vTint * 0.55, st == 2.0 || st == 5.0 ? 0.6 : 0.15) * (0.7 + texture2D(uNoiseTex, vP.xz / 9.0).g * 0.6);
    vec2 e = vSz.xz * 0.5 - abs(vP.xz); float ed = min(e.x, e.y); rf = mix(rf, vTint * 0.8, smoothstep(0.75, 0.65, ed)); rf *= mix(0.45, 1.0, smoothstep(0.7, 1.7, max(ed, 0.7 * step(ed, 0.7) * 2.5)));
    if (seed > 0.72 && min(vSz.x, vSz.z) > 24.0 && vI.x < 1.5) { float q = length(vP.xz); float hp = bandAA(q, 8.6, 9.4) + bandAA(abs(vP.x), 2.4, 3.3) * step(abs(vP.z), 4.2) + bandAA(vP.z, -0.45, 0.45) * step(abs(vP.x), 2.6); rf = mix(mix(rf, vec3(0.09, 0.12, 0.14), step(q, 10.5)), vec3(0.9, 0.8, 0.3), clamp(hp, 0.0, 1.0)); }
    diffuseColor.rgb = rf; gRo = 0.9;
  } else {
    bool sx = abs(vNo.x) > 0.5; float u = sx ? vP.z : vP.x, W = sx ? vSz.z : vSz.x, v = vP.y; float side = sx ? vNo.x + 3.0 : vNo.z + 7.0;
    float dn = -dot(V, vNo), du = sx ? V.z : V.x; float fh = vI.z;
    vec3 wall = vTint * (0.72 + grime.r * 0.5); wall *= 1.0 - 0.16 * smoothstep(0.45, 0.8, texture2D(uNoiseTex, vec2(u / 9.0, v / 60.0)).g) * smoothstep(0.0, 14.0, vSz.y - v + 6.0);
    float cw = st == 0.0 ? 1.65 : st == 2.0 ? 3.6 : st == 4.0 ? 7.0 : st == 5.0 ? 3.9 : 2.9;
    float n = max(1.0, floor((W - 0.8) / cw)); cw = (W - 0.8) / n; float cu = (u + W * 0.5 - 0.4) / cw, cv = v / fh; vec2 id = floor(vec2(cu, cv)) + side * 37.0; vec2 f = vec2(fract(cu), fract(cv));
    float inU = step(0.0, cu) * step(cu, n); bool top = v > vSz.y - 1.1;
    vec4 fr = st == 0.0 ? vec4(0.035, 0.965, 0.16, 0.985) : st == 2.0 ? vec4(0.12, 0.88, 0.24, 0.80) : st == 4.0 ? vec4(0.15, 0.85, 0.62, 0.84) : st == 5.0 ? vec4(0.27, 0.73, 0.28, 0.76) : vec4(0.20, 0.80, 0.26, 0.82);
    float win = bandAA(f.x, fr.x, fr.y) * bandAA(f.y, fr.z, fr.w);
    float cover = (fr.y - fr.x) * (fr.w - fr.z); float far = smoothstep(0.35, 1.1, max(fwidth(cu), fwidth(cv))); win = mix(win, cover, far) * inU; if (top) win = 0.0;
    bool shop = v < 4.3 && vWo.y < 10.5 && st != 5.0 && st != 4.0; if (shop) { cu = (u + W * 0.5) / 6.4; f = vec2(fract(cu), v / 4.3); id = vec2(floor(cu), side + 300.0); win = bandAA(f.x, 0.05, 0.95) * bandAA(f.y, 0.10, 0.74); cw = 6.4; fh = 4.3; }
    vec3 h = h23(id + seed * 313.0); float lit = step(h.x, shop ? 0.9 : vI.w); float lamp;
    // Windows sit back in the wall: parallax reveal, frame, blind and the shadow the wall throws on the glass
    vec4 rc = shop ? vec4(0.05, 0.95, 0.10, 0.74) : fr; vec2 sz = vec2(cw, fh); float near = 1.0 - far, Rd = st == 0.0 && !shop ? 0.10 : shop ? 0.45 : st == 2.0 ? 0.30 : 0.36;
    vec2 g = f + vec2(du, V.y) / max(dn, 0.16) * Rd / sz * near; vec2 e0 = (g - rc.xz) * sz, e1 = (rc.yw - g) * sz; float ed = min(min(e0.x, e0.y), min(e1.x, e1.y)), ew = fwidth(u) + fwidth(v) + 1e-4;
    float onG = mix(1.0, clamp(ed / ew + 0.5, 0.0, 1.0), near); vec3 Lt = vec3(sx ? uLightDir.z : uLightDir.x, uLightDir.y, dot(uLightDir, vNo));
    vec2 q0 = g + Lt.xy / max(Lt.z, 0.06) * Rd / sz, s0 = (q0 - rc.xz) * sz, s1 = (rc.yw - q0) * sz; float sunIn = mix(0.75, clamp(min(min(s0.x, s0.y), min(s1.x, s1.y)) / (ew + 0.04) + 0.5, 0.0, 1.0), near);
    float gx = (g.x - (rc.x + rc.y) * 0.5) * sz.x, gy = (g.y - mix(rc.z, rc.w, 0.46)) * sz.y, fw = st == 0.0 && !shop ? 0.03 : 0.075; float bars = min(abs(ed - fw * 0.5) - fw * 0.5, abs(gx) - 0.035); if (st == 1.0 || st == 3.0) bars = min(bars, abs(gy) - 0.03); if (shop) bars = min(abs(ed - 0.06) - 0.06, abs(abs(gx) - 1.55) - 0.04);
    float frame = clamp(0.5 - bars / ew, 0.0, 1.0) * near * onG;
    vec3 rm = room(clamp(g, rc.xz, rc.yw), sz, V, dn, du, id, seed, lamp);
    vec3 warm = mix(vec3(1.0, 0.60, 0.26), vec3(0.75, 0.88, 1.0), step(0.72, h.y)); if (shop) warm = mix(warm, h.zxy + 0.25, 0.45);
    float curtain = st == 0.0 ? 1.0 : mix(1.0, 0.45, step(0.6, h.z) * step(0.5, f.y));
    vec3 inside = rm * warm * curtain; vec3 avgIn = warm * 0.17;
    vec3 em = mix(inside, avgIn, far) * lit * (uNight * (shop ? 4.4 : 2.7) + 0.05) + rm * (1.0 - far) * 0.06 * (1.0 - uNight);
    vec3 gl = st == 0.0 ? vTint * 0.66 : vec3(0.17, 0.22, 0.27);
    if (st == 1.0) { wall *= mix(0.72, 1.0, bandAA(f.x, 0.08, 0.92)); wall *= mix(1.0, 0.6, bandAA(f.y, 0.0, 0.06) * (1.0 - far)); }
    if (st == 3.0) { vec2 b = vec2(u / 0.32 + 0.5 * step(0.5, fract(v / 0.22)), v / 0.11); float bf = clamp(1.0 - fwidth(b.y) * 0.9, 0.0, 1.0); float mo = max(step(0.93, fract(b.x)), step(0.84, fract(b.y))); wall *= mix(1.0, mix(0.74 + h21(floor(b)) * 0.46, 1.16, mo), bf); }
    if (st == 4.0) wall *= 0.82 + 0.25 * smoothstep(0.2, 0.8, abs(fract(u / 0.7) - 0.5) * 2.0) * clamp(1.0 - fwidth(u) * 1.5, 0.0, 1.0);
    vec3 neon = 0.5 + 0.5 * cos(6.2832 * (seed * 3.0 + vec3(0.0, 0.33, 0.67))); neon = pow(neon, vec3(1.6)) + vec3(0.12, 0.0, 0.10);
    if (st == 2.0) {
      float ledge = bandAA(f.y, 0.80, 0.90); wall = mix(wall, vec3(0.95, 0.92, 0.86), ledge * (1.0 - far)); wall *= mix(1.0, 0.62, bandAA(f.y, 0.71, 0.80) * (1.0 - far) * (1.0 - win));
      float fin = bandAA(abs(u), 0.0, 0.9); wall = mix(wall, vec3(0.95, 0.92, 0.88), fin); win *= 1.0 - fin;
      float tube = bandAA(abs(u), 1.05, 1.22) * step(4.3, v) + bandAA(v, vSz.y - 0.62, vSz.y - 0.42) + bandAA(v, vSz.y - 1.35, vSz.y - 1.2) + bandAA(v, 4.35, 4.55);
      gEm += neon * tube * (uNight * 9.0 + 0.10); gEm += wall * neon * uNight * (0.42 * exp(-abs(abs(u) - 1.1) * 0.55) + 0.5 * exp(-abs(v - vSz.y + 0.6) * 0.45) + 0.4 * exp(-abs(v - 4.4) * 0.5));
    }
    if (st < 1.5 && vWo.y > 70.0 && vSz.y - v < 2.6) gEm += neon * (uNight * 3.2) * bandAA(vSz.y - v, 0.25, 1.0);
    if (shop) { float aw = bandAA(f.y, 0.75, 0.96); vec3 sc = mix(neon, vec3(1.0), 0.15); wall = mix(wall, sc * 0.6 * (0.7 + 0.3 * step(0.5, fract(u / 1.0))), aw); gEm += sc * aw * uNight * 1.5; }
    float blind = st == 0.0 || shop ? step(0.8, h.z) * step(0.55, h.y) : step(0.42, h.z), drop = mix(rc.z, rc.w, fract(h.z * 7.3) * 0.8 + 0.1); blind *= step(drop, g.y) * mix(0.55, 1.0, near); vec3 cloth = mix(vec3(0.72, 0.66, 0.55), vec3(0.55, 0.50, 0.46), h.y) * (st == 0.0 ? 0.35 : 0.8) * mix(1.0, 0.82 + 0.18 * step(0.5, fract(g.y * sz.y * 9.0)), near);
    vec3 frc = st == 3.0 ? mix(vec3(0.80, 0.77, 0.70), vec3(0.05, 0.10, 0.09), step(0.5, seed)) : st == 1.0 || shop ? vec3(0.10, 0.10, 0.11) : st == 0.0 ? vTint * 0.25 : vec3(0.86, 0.84, 0.80);
    float rev = win * near * (1.0 - onG); float sill = step(g.y, rc.z), hood = step(rc.w, g.y); vec3 rvc = wall * mix(mix(0.62, 1.15, sill), 0.40, hood);
    if (!shop && st != 0.0 && st != 4.0) { float sl = bandAA(f.y, rc.z - 0.045, rc.z) * bandAA(f.x, rc.x - 0.03, rc.y + 0.03) * near; wall = mix(wall, wall * 1.25 + 0.04, sl); wall *= 1.0 - 0.35 * bandAA(f.y, rc.z - 0.085, rc.z - 0.045) * bandAA(f.x, rc.x - 0.02, rc.y + 0.02) * near; }
    float glass = win * mix(1.0, onG * (1.0 - frame), near), sh = mix(1.0, mix(0.32, 1.0, sunIn), step(0.0, Lt.z));
    vec3 pane = mix(gl, cloth, blind * (st == 0.0 ? 0.5 : 0.85)); em *= 1.0 - blind * 0.55; em += cloth * warm * blind * lit * uNight * 0.9;
    diffuseColor.rgb = mix(wall, mix(mix(pane, frc, frame), rvc, win * near * (1.0 - onG)), win) * mix(1.0, sh, win * near); gRo = mix(0.86, st == 0.0 ? 0.05 : 0.08, glass); gMe = mix(0.0, st == 0.0 ? 0.92 : 0.62 * (1.0 - blind * 0.8), glass);
    gTilt = (h.xy - 0.5) * glass * (1.0 - far) * (st == 0.0 ? 0.028 : 0.05);
    gEm += em * glass; gEm += wall * vec3(1.0, 0.55, 0.32) * uNight * 0.55 * exp(-max(vWo.y - 5.0, 0.0) / 9.0);
    diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(5.0, 8.5, vWo.y));
  }
}`,
    fRough: 'roughnessFactor = gRo; metalnessFactor = gMe;',
    fNormal: 'normal = normalize(normal + vec3(gTilt, 0.0));',
    fEmissive: 'totalEmissiveRadiance += gEm;',
  });
}

// ---------- signs ----------
const ADS = [['SQUAWK', 'cola', '#e63b2e', '#fff3df'], ['Worm Grill', 'open late', '#143b3a', '#ffd36b'], ['BEAK & SONS', 'attorneys at claw', '#f2c230', '#2a1a10'], ['Flamingo Motel', 'pool · tv · shrimp', '#ff5f9e', '#fff'], ['FISH TODAY', 'fish tomorrow', '#0b6fa8', '#eaffff'], ['Feather Bank', 'hide it here', '#f4efe4', '#1f4d3a'], ['DO NOT FEED', 'the eagle', '#ff7a1a', '#160d08'], ['CHIP CITY', 'fries · more fries', '#5a2ea6', '#ffe45c']];
function buildAds(scene, ads) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const x = cv.getContext('2d');
  ADS.forEach(([a, b, bg, fg], i) => {
    const X = (i % 2) * 512, Y = ((i / 2) | 0) * 256; x.fillStyle = bg; x.fillRect(X, Y, 512, 256); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(X + 14, Y + 14, 484, 228);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; const f = i % 2 ? '700 $px "Oleo Script", Georgia, serif' : '700 $px "Barlow Condensed", "Arial Narrow", sans-serif';
    let s = 128; do { x.font = f.replace('$', s); s -= 4; } while (x.measureText(a).width > 440); x.fillText(a, X + 256, Y + 108); x.font = '600 44px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillText(b, X + 256, Y + 196);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const g = new THREE.PlaneGeometry(1, 1), off = new Float32Array(ads.length * 2);
  ads.forEach((_, i) => { const k = (i * 5 + 3) % 8; off[i * 2] = (k % 2) * 0.5; off[i * 2 + 1] = 0.75 - ((k / 2) | 0) * 0.25; });
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide }), {
    uniforms: { tAds: { value: t } }, vPars: 'attribute vec2 aOff; varying vec2 vA;', vMain: 'vA = uv * vec2(0.5, 0.25) + aOff;',
    fPars: 'varying vec2 vA; uniform sampler2D tAds;', fColor: 'diffuseColor.rgb = texture2D(tAds, vA).rgb;', fEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + uNight * 2.0);',
  }), ads.length), fr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.6 }), ads.length), o = new THREE.Object3D();
  ads.forEach((a, i) => { const n = new THREE.Vector3(Math.sin(a.ry), 0, Math.cos(a.ry)); o.rotation.set(0, a.ry, 0); o.position.set(a.x, a.y, a.z); o.scale.set(a.w + 0.6, a.h + 0.6, 0.5); o.updateMatrix(); fr.setMatrixAt(i, o.matrix); o.position.addScaledVector(n, 0.29); o.scale.set(a.w, a.h, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.frustumCulled = fr.frustumCulled = false; fr.castShadow = true; scene.add(m, fr);
}

// ---------- landmarks ----------
const FONT = { T: '11111001000010000100001000010000100', A: '01110100011000111111100011000110001', L: '10000100001000010000100001000011111', O: '01110100011000110001100011000101110', N: '10001110011010110011100011000110001', C: '01111100001000010000100001000001111', S: '01111100001000001110000010000111110' };
function buildLandmarks(scene, solids) {
  const mat = propMat({ rough: 0.6, metal: 0.1, glow: 6 }), put = (parts, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(merge(parts), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const S = (x, y, z, w, h, d, tag) => solids.add(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, tag);
  const L = {};

  // Pier and Ferris wheel
  { const z = roadZ(15), len = 330, x1 = -1000, cx = x1 - len / 2, p = [];
    { const m = new THREE.Mesh(merge([box(len, 0.8, 22, cx, 6, z, 0xb08b62)]), plankMat()); m.castShadow = m.receiveShadow = true; scene.add(m); }
    for (let x = 0; x < len; x += 13) for (const s of [-9, 9]) p.push(cyl(0.5, 0.5, 16, x1 - x, -2, z + s, 0x5a4636, 0, 7));
    for (let x = 0; x < len; x += 11) for (const s of [-10.6, 10.6]) p.push(box(0.15, 1.1, 0.15, x1 - x, 6.9, z + s, 0xf4efe4), cyl(0.24, 0.24, 0.4, x1 - x, 7.7, z + s, [0xffc36b, 0xff5f9e, 0x4fe0d4][(x / 11) % 3], 1, 6));
    for (const s of [-10.6, 10.6]) p.push(box(len, 0.12, 0.12, cx, 7.4, z + s, 0xf4efe4));
    const cols = [0xff6b5e, 0x35b9ab, 0xffc145, 0xf089b4];
    for (let k = 0; k < 9; k++) { const x = x1 - 40 - k * 19, s = k % 2 ? 6 : -6, c = cols[k % 4]; p.push(box(8, 3.4, 5.4, x, 8.1, z + s, 0xfbf1dc), box(9.4, 0.5, 6.8, x, 10, z + s, c), box(8.2, 0.7, 0.2, x, 9.2, z + s - Math.sign(s) * 2.8, c, 0.9)); S(x, 8.2, z + s, 9, 4.4, 6.6); }
    put(p); S(cx, 5.8, z, len, 1.2, 22, 'deck');
    const R = 34, wx = x1 - len + 46, wy = 44, f = []; for (const s of [-4, 4]) for (const a of [-1, 1]) f.push(cyl(0.7, 0.9, 42, wx + a * 9, wy - 19, z + s, 0xf6f1e6, 0, 8, 0, a * 0.44)); put(f);
    const w = []; for (const s of [-2.4, 2.4]) { w.push({ g: new THREE.TorusGeometry(R, 0.35, 6, 72), c: 0xffffff, m: new THREE.Matrix4().makeTranslation(0, 0, s) }, { g: new THREE.TorusGeometry(R - 5, 0.22, 6, 60), c: 0xff5f9e, e: 0.9, m: new THREE.Matrix4().makeTranslation(0, 0, s) }); }
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; for (const s of [-2.4, 2.4]) { w.push({ g: new THREE.BoxGeometry(0.25, R, 0.25).translate(0, R / 2, 0), c: 0xe9eef0, m: new THREE.Matrix4().makeRotationZ(a).setPosition(0, 0, s) }); for (let q = 1; q < 7; q++) w.push({ g: new THREE.OctahedronGeometry(0.34), c: [0xffc145, 0x4fe0d4, 0xff5f9e][(k + q) % 3], e: 1.3, m: new THREE.Matrix4().makeTranslation(-Math.sin(a) * R * q / 6.4, Math.cos(a) * R * q / 6.4, s * 1.1) }); } }
    w.push(cyl(1.6, 1.6, 7, 0, 0, 0, 0xffc145, 0.4, 16, Math.PI / 2)); L.wheel = put(w, wx, wy, z); L.wheel.userData = { R };
    const cg = merge([box(3.4, 2.4, 3, 0, -2.4, 0, 0xffffff), box(3.6, 0.3, 3.2, 0, -0.9, 0, 0xffffff), box(3.0, 1.0, 3.06, 0, -2.0, 0, 0x223038, 0)]);
    L.cabins = new THREE.InstancedMesh(cg, mat, 20); const c = new THREE.Color(); for (let k = 0; k < 20; k++) L.cabins.setColorAt(k, c.set(cols[k % 4])); L.cabins.frustumCulled = false; L.cabins.castShadow = true; scene.add(L.cabins); S(wx, 14, z, 26, 14, 14); L.pier = { x: cx, y: 6.4, z }; }

  // Suspension bridge to Lantern Key
  { const z = -1300, xa = -1000, xb = -1960, deck = 40, t1 = -1230, t2 = -1730, top = 132, p = [];
    const dy = (x) => deck * Math.min(1, Math.max(0, Math.min((xa - x) / 190 + 0.16, (x - xb) / 150 + 0.28)));
    for (let x = xb; x < xa; x += 16) { const a = dy(x), b = dy(x + 16), m = (a + b) / 2, an = Math.atan2(b - a, 16); p.push(box(16.3, 2.2, 19, x + 8, m, z, 0x4d5a60, 0, 0, 0, an), box(16.3, 0.3, 16.4, x + 8, m + 1.2, z, 0x2b2d31, 0, 0, 0, an)); for (const s of [-9.3, 9.3]) p.push(box(16.3, 1, 0.2, x + 8, m + 2, z + s, 0xe9e2d3, 0, 0, 0, an), cyl(0.3, 0.3, 0.6, x + 8, m + 2.8, z + s, 0xffb067, 1.1, 6)); S(x + 8, m, z, 16.3, 3, 19, 'deck'); }
    for (const x of [t1, t2]) { for (const s of [-10.5, 10.5]) { p.push(box(7, top + 30, 4.4, x, top / 2 - 15, z + s, 0xd8583c)); S(x, top / 2 - 15, z + s, 7, top + 30, 4.4); } for (const y of [62, 92, 126]) { p.push(box(5, 6, 22, x, y, z, 0xd8583c)); S(x, y, z, 5, 6, 22); } p.push(cyl(0.8, 0.8, 1.6, x, top + 2, z - 10.5, 0xff2a1a, 1.6, 8), cyl(0.8, 0.8, 1.6, x, top + 2, z + 10.5, 0xff2a1a, 1.6, 8)); }
    const cable = (x) => x > t1 ? lerp(top, 12, ((x - t1) / (xa - t1)) ** 0.85) : x < t2 ? lerp(top, 16, ((t2 - x) / (t2 - xb)) ** 0.85) : 50 + (top - 50) * ((x - (t1 + t2) / 2) / ((t1 - t2) / 2)) ** 2;
    for (const s of [-10.5, 10.5]) for (let x = xb; x < xa; x += 12) { const a = cable(x), b = cable(x + 12), l = Math.hypot(12, b - a); p.push(box(l + 0.2, 0.75, 0.75, x + 6, (a + b) / 2, z + s, 0xd8583c, 0, 0, 0, Math.atan2(b - a, 12)), cyl(0.36, 0.36, 0.5, x, a + 0.8, z + s, 0xffe2b0, 1, 5)); const d = dy(x); if (a - d > 4) p.push(box(0.16, a - d, 0.16, x, (a + d) / 2, z + s, 0xe2a694)); }
    put(p); L.bridge = { x: (t1 + t2) / 2, y: 20, z, tower: { x: t1, y: top, z: z - 10.5 } }; }

  // Lighthouse
  { const y = heightAt(ISLE.x, ISLE.z), p = [cyl(7, 8, 3, 0, 1, 0, 0xd8d0c0, 0, 20)]; for (let k = 0; k < 6; k++) p.push(cyl(4.6 - k * 0.32, 4.9 - k * 0.32, 5.6, 0, 5 + k * 5.6, 0, k % 2 ? 0xd9402e : 0xfaf4e8, 0, 24)); p.push(cyl(4.4, 4.0, 0.7, 0, 36.2, 0, 0x2c3236, 0, 24), cyl(2.0, 2.0, 3.6, 0, 38.2, 0, 0xffe9b8, 1.8, 16), cyl(0.2, 3.1, 2.6, 0, 41.4, 0, 0xd9402e, 0, 20), box(10, 4.4, 7, 12, 1.6, 2, 0xf4ead8), box(11, 0.6, 8, 12, 4.1, 2, 0xa4492e));
    put(p, ISLE.x, y, ISLE.z); S(ISLE.x, y + 17, ISLE.z, 8.4, 42, 8.4, 'building'); L.lamp = new THREE.Vector3(ISLE.x, y + 38.2, ISLE.z); }

  // Harbour: ship, cranes, containers
  { const p = [], q = rng(9), C = [0xc8442f, 0x2f6fa8, 0xe0a52c, 0x3e8a63, 0xd8d2c4, 0x7c4a8c];
    const hull = new THREE.BoxGeometry(28, 16, 190, 1, 1, 8); { const a = hull.attributes.position; for (let i = 0; i < a.count; i++) { const k = Math.max(0, (Math.abs(a.getZ(i)) - 60) / 35); a.setX(i, a.getX(i) * (1 - k * k * (a.getZ(i) > 0 ? 0.92 : 0.25)) * (a.getY(i) < 0 ? 0.86 : 1)); } hull.computeVertexNormals(); }
    const sx = -1112, sz = 1290; p.push({ g: hull, c: 0x243447, m: new THREE.Matrix4().makeTranslation(sx, 4, sz) }, box(27.4, 0.6, 172, sx, 12.1, sz - 4, 0x8e3b2f), box(22, 20, 13, sx, 22, sz - 78, 0xf5efe2), box(27, 3, 7, sx, 31, sz - 77, 0xf5efe2), cyl(2.4, 2.8, 9, sx, 35, sz - 84, 0xd8583c));
    for (let a = 0; a < 10; a++) for (let b = 0; b < 9; b++) { const n = q.int(1, 5); for (let c = 0; c < n; c++) p.push(box(2.44, 2.55, 12.1, sx - 10.4 + b * 2.6, 13.7 + c * 2.6, sz - 60 + a * 13, q.pick(C))); }
    S(sx, 12, sz, 28, 28, 190, 'building'); S(sx, 22, sz - 78, 24, 24, 14);
    for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) { const x = -915 + a * 21 + (a > 3 ? 14 : 0), z = 1190 + b * 40, n = q.int(1, 4); if (q() < 0.2) continue; for (let c = 0; c < n; c++) for (let d = 0; d < 3; d++) p.push(box(2.44, 2.55, 12.1, x + d * 2.7, GY + 1.3 + c * 2.6, z, q.pick(C))); S(x + 2.7, GY + n * 1.3, z, 8, n * 2.6, 12.1, 'building'); }
    for (const z of [1215, 1290, 1365]) { const x = -985; for (const a of [-10, 10]) for (const b of [-9, 9]) p.push(box(1.5, 46, 1.5, x + a, 28, z + b, 0xe8a13a)); p.push(box(92, 3, 4, x - 26, 52, z, 0xe8a13a), box(22, 2, 20, x, 40, z, 0xe8a13a), box(9, 5, 8, x - 24, 48, z, 0xf5efe2), box(1.5, 26, 1.5, x, 63, z, 0xe8a13a), box(60, 0.5, 0.5, x - 30, 63, z, 0x3b3f44, 0, 0, 0, 0.42), box(0.2, 26, 0.2, x - 40, 38, z, 0x222222), cyl(0.7, 0.7, 1.2, x, 77, z, 0xff2a1a, 1.6, 8)); S(x - 26, 52, z, 92, 4, 5); for (const a of [-10, 10]) S(x + a, 26, z, 2.4, 50, 20); }
    put(p); L.ship = { x: sx, y: 34, z: sz - 78 }; }

  // Hillside letters
  { const p = [], word = 'TALON COAST', px = 5.2; let z = -330; for (const ch of word) { if (ch !== ' ') { const x = 1275, cz = z + px * 2.5, y = heightAt(x, cz) - 2; const b = FONT[ch]; for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (b[r * 5 + c] === '1') p.push(box(1.8, px, px, x, y + (6.5 - r) * px + 3, z + (c + 0.5) * px, 0xfdf6ea, 0.42)); for (const s of [0.5, 4.5]) p.push(box(0.7, 34, 0.7, x + 3, y + 13, z + s * px, 0x5c4a3c)); S(x, y + 19, cz, 3, 38, px * 5); } z += px * 6.4; } put(p); }

  // Wind turbines
  { const p = [], rot = merge([cyl(0.9, 1.1, 2.4, 0, 0, 0, 0xffffff, 0, 12, Math.PI / 2), ...[0, 1, 2].map((k) => ({ g: new THREE.ConeGeometry(1.5, 30, 5).scale(1, 1, 0.22).translate(0, 16, 0), c: 0xf4f4f0, m: new THREE.Matrix4().makeRotationZ((k * Math.PI * 2) / 3) }))]); L.rotors = [];
    for (let k = 0; k < 7; k++) { const x = 300 + k * 95, zz = 2350 + Math.sin(k * 1.7) * 110, y = heightAt(x, zz); p.push(cyl(1, 2, 62, x, y + 30, zz, 0xf4f4f0, 0, 14), box(2.6, 2.8, 7, x, y + 62, zz, 0xf4f4f0)); S(x, y + 31, zz, 4, 64, 4); const m = new THREE.Mesh(rot, mat); m.position.set(x, y + 62, zz - 4.4); m.castShadow = true; scene.add(m); L.rotors.push(m); } put(p); }

  // The nest
  { const y = heightAt(NEST.x, NEST.z), q = rng(4), n = 820, m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.021, 1, 6), new THREE.MeshStandardMaterial({ roughness: 0.95 }), n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let k = 0; k < n; k++) { const a = q() * 6.283, lay = q(), R = 1.25 + lay * 0.55 + q() * 0.38; o.position.set(NEST.x + Math.cos(a) * R, y + 0.05 + lay * 0.55 + q() * 0.08, NEST.z + Math.sin(a) * R); o.rotation.set(Math.PI / 2 + q.range(-0.35, 0.35), 0, -a + q.range(-0.7, 0.7), 'YXZ'); o.rotation.set(q.range(-0.3, 0.3), -a + q.range(-0.6, 0.6), Math.PI / 2 + q.range(-0.3, 0.3), 'YXZ'); o.rotation.y += Math.PI / 2; { const th = q.range(0.7, 1.7); o.scale.set(th, q.range(0.7, 1.7), th); } o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.setHSL(0.075 + q() * 0.03, 0.32, q.range(0.14, 0.40))); }
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
    const bed = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 10, 0, 6.3, 0, Math.PI / 2).scale(1, 0.14, 1), new THREE.MeshStandardMaterial({ color: 0x8d7443, roughness: 1 })); bed.position.set(NEST.x, y + 0.02, NEST.z); bed.receiveShadow = true; scene.add(bed);
    L.nest = new THREE.Vector3(NEST.x, y + 0.5, NEST.z);
    const loot = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.018, 14), new THREE.MeshStandardMaterial({ color: 0xffc23d, metalness: 1, roughness: 0.22 }), 240); for (let k = 0; k < 240; k++) { const a = k * 2.4, R = 0.06 + Math.sqrt(k / 240) * 0.62; o.scale.setScalar(1); o.position.set(NEST.x + Math.cos(a) * R + 0.35, y + 0.20 + 0.26 * (1 - k / 240) + q() * 0.05, NEST.z + Math.sin(a) * R + 0.55); o.rotation.set(q.range(-0.7, 0.7), 0, q.range(-0.7, 0.7), 'XYZ'); o.updateMatrix(); loot.setMatrixAt(k, o.matrix); } loot.count = 0; loot.frustumCulled = false; loot.castShadow = true; scene.add(loot); L.loot = loot; }

  const o = new THREE.Object3D(); let ang = 0;
  L.update = (dt) => {
    ang += dt * 0.09; L.wheel.rotation.z = ang; const { R } = L.wheel.userData, w = L.wheel.position;
    for (let k = 0; k < 20; k++) { const a = ang + (k / 20) * Math.PI * 2; o.position.set(w.x - Math.sin(a) * R, w.y + Math.cos(a) * R, w.z); o.rotation.z = Math.sin(U.uTime.value * 1.3 + k) * 0.05; o.updateMatrix(); L.cabins.setMatrixAt(k, o.matrix); } L.cabins.instanceMatrix.needsUpdate = true;
    L.rotors.forEach((m, k) => { m.rotation.z += dt * (1.1 + k * 0.04); });
  };
  return L;
}

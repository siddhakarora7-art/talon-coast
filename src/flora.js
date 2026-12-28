// Trees, palms, grass, beach and street furniture. Everything is bucketed and refilled per LOD as the camera moves.
import * as THREE from 'three';
import { rng, clamp, lerp } from './util.js';
import { U, WORLD, HALF, patch, depthMat, propMat, merge, box, cyl } from './lib.js';
import { CITY, NEST, forestAt, heightAt, inCity } from './terrain.js';
import { districtOf, roadX, roadZ } from './city.js';

export const LOD = { k: 1 }; // shrinks how far off the detailed versions are used when a computer needs the help
export class Scatter {
  constructor(scene, items, lods, cell = 128) {
    this.cell = cell; this.buckets = new Map(); this.lods = lods; const o = new THREE.Object3D();
    for (const it of items) { const k = Math.floor(it.x / cell) * 4096 + Math.floor(it.z / cell); (this.buckets.get(k) || this.buckets.set(k, []).get(k)).push(it); }
    this.list = [...this.buckets.values()].map((l) => {
      const m = new Float32Array(l.length * 16), c = new Float32Array(l.length * 3); let x = 0, y = 0, z = 0;
      l.forEach((it, i) => { o.position.set(it.x, it.y, it.z); o.rotation.set(it.rx || 0, it.r || 0, 0); o.scale.setScalar(it.s || 1); if (it.sx) o.scale.x = it.sx; if (it.sy) o.scale.y = it.sy; if (it.sz) o.scale.z = it.sz; o.updateMatrix(); o.matrix.toArray(m, i * 16); c.set(it.c || [1, 1, 1], i * 3); x += it.x; y += it.y; z += it.z; });
      return { m, c, n: l.length, s: new THREE.Sphere(new THREE.Vector3(x / l.length, y / l.length, z / l.length), cell * 0.75 + 12) };
    });
    for (const L of lods) {
      L.mesh = new THREE.InstancedMesh(L.geo, L.mat, items.length); L.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
      L.mesh.count = 0; L.mesh.frustumCulled = false; L.mesh.castShadow = !!L.cast; L.mesh.receiveShadow = true; if (L.depth) L.mesh.customDepthMaterial = L.depth; scene.add(L.mesh);
    }
  }
  update(cam, fr) {
    for (const L of this.lods) L.n = 0;
    for (const b of this.list) {
      const d = Math.hypot(b.s.center.x - cam.x, b.s.center.y - cam.y, b.s.center.z - cam.z) - this.cell * 0.5;
      const L = this.lods.find((q, i) => d < q.dist * (i === this.lods.length - 1 && q.dist > 700 ? 1 : LOD.k)); if (!L) continue;
      if (d > 160 && !fr.intersectsSphere(b.s)) continue;
      const n = d > (L.thin || 1e9) ? b.n >> 1 : b.n;
      L.mesh.instanceMatrix.array.set(n === b.n ? b.m : b.m.subarray(0, n * 16), L.n * 16); L.mesh.instanceColor.array.set(n === b.n ? b.c : b.c.subarray(0, n * 3), L.n * 3); L.n += n;
    }
    for (const L of this.lods) { L.mesh.count = L.n; for (const [a, s] of [[L.mesh.instanceMatrix, 16], [L.mesh.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, L.n * s); a.needsUpdate = true; } }
  }
}

function leafTexture(kind) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = rng(kind === 'pine' ? 3 : kind === 'frond' ? 21 : 8); x.lineCap = 'round';
  if (kind === 'pine') { // a flat spray: stem, twigs, needles
    x.strokeStyle = '#43352a'; x.lineWidth = 6; x.beginPath(); x.moveTo(256, 508); x.lineTo(256, 26); x.stroke();
    for (let y = 500; y > 18; y -= 19) for (const s of [-1, 1]) { const w = 225 * Math.pow((y + 24) / 524, 0.75) * (0.82 + r() * 0.3), x1 = 256 + s * w, y1 = y - 60 - r() * 40; x.strokeStyle = '#4b3f2c'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(256, y); x.quadraticCurveTo(256 + s * w * 0.55, y - 18, x1, y1); x.stroke();
      for (let k = 0; k <= 1; k += 0.045) { const px = 256 + s * w * (1.1 * k - 0.1 * k * k), py = y - 36 * k * (1 - k) * 1.0 - (y - y1) * k * k, g = 58 + r() * 66; for (const q of [-1, 1]) { const an = Math.atan2(y1 - y, x1 - 256) + q * (0.75 + r() * 0.35), l = 15 + r() * 9; x.strokeStyle = `rgb(${g * 0.70 | 0},${g | 0},${g * 0.60 | 0})`; x.lineWidth = 2.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); x.stroke(); } } }
  } else if (kind === 'frond') { // palm: a rib with long narrow leaflets
    for (let i = 0; i < 64; i++) for (const s of [-1, 1]) { const t = i / 63, y = 500 - t * 486, l = 245 * (t < 0.30 ? 0.42 + t * 1.93 : Math.pow(1 - (t - 0.30) / 0.72, 0.62)) * (0.90 + r() * 0.16), an = 1.16 - t * 0.78 + (r() - 0.5) * 0.10, dx = s * Math.sin(an), dy = -Math.cos(an), g = 70 + r() * 62, old = r() < 0.10; const ex = 256 + dx * l, ey = y + dy * l + 10; const w = 5.6; x.fillStyle = old ? `rgb(${g * 1.35 | 0},${g * 1.1 | 0},${g * 0.55 | 0})` : `rgb(${g * 0.78 | 0},${g | 0},${g * 0.44 | 0})`; x.beginPath(); x.moveTo(256, y - w * 0.6); x.quadraticCurveTo(256 + dx * l * 0.5 - dy * w, y + dy * l * 0.5 - w, ex, ey); x.quadraticCurveTo(256 + dx * l * 0.5 + dy * w, y + dy * l * 0.5 + w, 256, y + w * 0.6); x.fill(); }
    x.strokeStyle = '#8b8a52'; x.lineWidth = 7; x.beginPath(); x.moveTo(256, 512); x.lineTo(256, 20); x.stroke();
  } else for (let i = 0; i < 420; i++) { // broadleaf spray: dark leaves behind, light ones in front
    const k = i / 420, a = r() * 6.283, d = Math.pow(r(), 0.62) * 212 * (1 - 0.18 * Math.sin(a * 5 + 1)), g = 50 + k * 62 + r() * 38, w = 8 + r() * 6, l = 15 + r() * 10; x.save(); x.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); x.rotate(a + 1.57 + (r() - 0.5) * 2.2); x.fillStyle = `rgb(${g * (0.74 + r() * 0.16) | 0},${g | 0},${g * 0.42 | 0})`; x.beginPath(); x.moveTo(0, -l); x.quadraticCurveTo(w, -l * 0.1, 0, l); x.quadraticCurveTo(-w, -l * 0.1, 0, -l); x.fill(); x.strokeStyle = 'rgba(225,225,160,.20)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, -l); x.lineTo(0, l); x.stroke(); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const WIND = { vMain: `{ vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]); float hh = max(position.y, 0.0); float ph = dot(ip.xz, vec2(0.05, 0.07));
  float sway = sin(uTime * 1.1 + ph) * 0.6 + sin(uTime * 2.3 + ph * 1.7) * 0.4; transformed.x += sway * hh * hh * 0.0016 * uWind; transformed.z += cos(uTime * 0.9 + ph) * hh * hh * 0.0010 * uWind;
  transformed += vec3(sin(uTime * 5.0 + position.x * 3.0 + ph), sin(uTime * 4.1 + position.z * 3.0), cos(uTime * 4.7 + position.y * 2.0)) * 0.035 * smoothstep(1.0, 6.0, hh) * uWind; }` };

function cardTree(kind, count, trunkH, crownR, seed) {
  const r = rng(seed), pos = [], nor = [], uv = [], col = [], idx = [], v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const quad = (cx, cy, cz, w, h, rot, nx, ny, nz, shade, pivotBase) => {
    const b = pos.length / 3; e.set(...rot, 'YXZ'); q.setFromEuler(e);
    for (const [a, c, U1, V1] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { v.set((a * w) / 2, pivotBase ? ((c + 1) * h) / 2 : (c * h) / 2, 0).applyQuaternion(q); pos.push(cx + v.x, cy + v.y, cz + v.z); n.set(nx + v.x * 0.25, ny + v.y * 0.15, nz + v.z * 0.25).normalize(); nor.push(n.x, n.y, n.z); uv.push(U1, V1); col.push(shade, shade, shade); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  if (kind === 'pine') {
    const H = trunkH; for (let i = 0; i < count; i++) { const t = i / count, a = i * 2.399, y = H * (0.16 + 0.80 * t), len = crownR * (1.08 - t) * (0.85 + r() * 0.3); quad(0, y, 0, len * 0.95, len * 1.28, [Math.PI / 2 + 0.38 - t * 0.75 + (r() - 0.5) * 0.16, a, (i % 2 ? 1 : -1) * (0.18 + r() * 0.35)], Math.sin(a) * 0.7, 0.75, Math.cos(a) * 0.7, 0.50 + t * 0.6, true); }
    quad(0, H * 0.80, 0, H * 0.13, H * 0.24, [0, 0, 0], 0, 1, 0, 1, true); quad(0, H * 0.80, 0, H * 0.13, H * 0.24, [0, 1.57, 0], 0, 1, 0, 1, true);
  } else {
    const nl = count > 50 ? 11 : count > 14 ? 7 : 4, cy = trunkH + crownR * 0.62, lobes = Array.from({ length: nl }, (_, i) => { const a = i * 2.399 + r() * 0.5, k = nl > 4 ? 1 - (1.75 * (i + 0.5)) / nl : 0.5 - i * 0.35, s = Math.sqrt(Math.max(0, 1 - k * k)), d = crownR * r.range(0.48, 0.66); return [Math.cos(a) * s * d, k * crownR * 0.62, Math.sin(a) * s * d, crownR * r.range(0.36, 0.52)]; });
    for (let i = 0; i < count; i++) {
      const [lx, ly, lz, lr] = lobes[i % nl], per = Math.ceil(count / nl), j = Math.floor(i / nl), a = j * 2.399 + i, k = 1 - (2 * (j + 0.5)) / per, s = Math.sqrt(Math.max(0, 1 - k * k)), R = lr * r.range(0.62, 0.98), nx = Math.cos(a) * s, ny = k, nz = Math.sin(a) * s, x = lx + nx * R, y = ly + ny * R * 0.85, z = lz + nz * R, w = crownR * (count > 50 ? 0.60 : count > 14 ? 0.92 : 1.42) * r.range(0.85, 1.15), ol = Math.hypot(x, y, z) || 1;
      quad(x, cy + y, z, w, w, [r.range(-1.1, 1.1), a + r(), r() * 6], nx * 0.62 + (x / ol) * 0.5, ny * 0.62 + (y / ol) * 0.5 + 0.22, nz * 0.62 + (z / ol) * 0.5, clamp(0.34 + 0.42 * clamp((k + 1) / 2) + 0.36 * clamp(y / crownR + 0.45) * (0.6 + 0.4 * ol / crownR), 0.28, 1.12), false);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

const PALM_H = 9.4, palmX = (y) => 0.0125 * y * y;
function palmTrunk(near) {
  const n = near ? 44 : 7, k = near ? 11 : 6, pos = [], idx = []; for (let j = 0; j <= n; j++) { const t = j / n, y = t * PALM_H - 0.2, w = (0.125 + 0.05 * (1 - t) + 0.16 * Math.exp(-t * 16) + 0.045 * Math.exp(-((t - 0.97) ** 2) * 700)) * (near ? 1 + (j % 2) * 0.055 : 1); for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2; pos.push(palmX(Math.max(0, y)) + Math.sin(a) * w, y, Math.cos(a) * w); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < k; i++) { const p = j * k + i, q = j * k + ((i + 1) % k); idx.push(p, q, p + k, q, q + k, p + k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const px = palmX(PALM_H), parts = [{ g, c: 0x857a6b }];
  if (near) for (let i = 0; i < 9; i++) parts.push({ g: new THREE.SphereGeometry(0.12, 9, 7).scale(1, 1.15, 1), c: i % 3 ? 0x5d5a2c : 0x6e4d2c, m: new THREE.Matrix4().makeTranslation(px + Math.cos(i * 2.4) * (0.20 + (i % 2) * 0.10), PALM_H - 0.42 - (i % 3) * 0.13, Math.sin(i * 2.4) * (0.20 + (i % 2) * 0.10)) }); return merge(parts);
}
function palmCrown(fronds, N) {
  const pos = [], nor = [], uv = [], col = [], idx = [], px = palmX(PALM_H), r = rng(44), dead = N > 4 ? 5 : 2;
  for (let f = 0; f < fronds + dead; f++) {
    const old = f >= fronds, k = f / fronds, a = f * 2.399 + r() * 0.3, L = old ? 2.3 : (3.5 + r() * 0.7) * (0.78 + 0.3 * Math.sin(Math.min(1, k + 0.25) * 2.6)), W = old ? 0.34 : 0.80, dx = Math.cos(a), dz = Math.sin(a), roll = (r() - 0.5) * 0.7, bend = old ? 0.5 : 1.35 + k * 0.45 + r() * 0.3; let ang = old ? -1.12 : 1.22 - k * 1.42, R = 0.10, y = -0.05 + (old ? -0.12 : 0.10 * (1 - k)); const b0 = pos.length / 3, sh = old ? 0 : 0.62 + 0.5 * (1 - k);
    for (let i = 0; i <= N; i++) { const t = i / N, ux = -Math.sin(ang), droop = 0.16 + 0.34 * t, tw = roll * t, cx = px + dx * R, cz = dz * R; for (const s of [-1, 0, 1]) { const lift = -Math.abs(s) * droop * W + s * Math.sin(tw) * W * 0.8, side = s * W * Math.cos(tw) * 0.94; pos.push(cx - dz * side + dx * ux * lift * 0.4, PALM_H + y + lift, cz + dx * side + dz * ux * lift * 0.4); const nx = dx * ux - dz * s * 0.55, ny = Math.max(0.25, Math.cos(ang)), nz = dz * ux + dx * s * 0.55, l = Math.hypot(nx, ny, nz); nor.push(nx / l, ny / l, nz / l); uv.push(0.5 + s * 0.5, t); const g = (0.72 + 0.28 * t) * (sh || 1); if (old) col.push(1.15 * g, 0.62 * g, 0.42 * g); else col.push(g * (1 + k * 0.12), g, g); }
      if (i < N) { const b = b0 + i * 3; idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4); } R += Math.cos(ang) * (L / N); y += Math.sin(ang) * (L / N); ang -= bend / N; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

// Beach set: a scalloped, striped parasol and two proper loungers. Parts with a glow of -1 stay white
function beachSet() {
  const P = [], K = 8, M = 5; for (let k = 0; k < K; k++) { const pos = [], idx = []; for (let j = 0; j <= M + 1; j++) for (let i = 0; i <= 4; i++) { const u = i / 4, a = ((k + u) / K) * Math.PI * 2, t = Math.min(1, j / M), sag = Math.sin(u * Math.PI), rr = 1.55 * t * (1 - 0.055 * sag * t), y = 2.74 - 0.10 * t - 0.42 * t * t + 0.05 * sag * t * t - (j > M ? 0.13 + 0.035 * sag : 0); pos.push(Math.cos(a) * rr * (j > M ? 1.005 : 1), y, Math.sin(a) * rr * (j > M ? 1.005 : 1)); } for (let j = 0; j <= M; j++) for (let i = 0; i < 4; i++) { const b = j * 5 + i; idx.push(b, b + 5, b + 1, b + 1, b + 5, b + 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); { const n = g.attributes.normal; for (let q = 0; q < n.count; q++) if (n.getY(q) < 0) n.setXYZ(q, -n.getX(q), -n.getY(q), -n.getZ(q)); } P.push({ g, c: 0xffffff, e: k % 2 ? -1 : 0 }); }
  P.push(cyl(0.024, 0.028, 2.76, 0, 1.36, 0, 0xffffff, -1, 7), { g: new THREE.SphereGeometry(0.045, 8, 6), c: 0xffffff, e: -1, m: new THREE.Matrix4().makeTranslation(0, 2.78, 0) });
  for (const [x, z, back] of [[1.45, -0.1, 0.62], [-1.45, 0.25, 0.18]]) { P.push(box(0.66, 0.045, 1.30, x, 0.31, z + 0.32, 0xffffff, -1), box(0.60, 0.085, 1.28, x, 0.372, z + 0.32, 0xffffff)); const L = 0.72, cy = 0.33 + Math.sin(back) * L * 0.5, cz = z - 0.33 - Math.cos(back) * L * 0.5; P.push(box(0.66, 0.045, L, x, cy, cz, 0xffffff, -1, 0, back), box(0.60, 0.085, L - 0.02, x, cy + 0.062 * Math.cos(back), cz + 0.062 * Math.sin(back), 0xffffff, 0, 0, back), box(0.42, 0.09, 0.20, x, 0.42 + Math.sin(back) * L * 0.86, z - 0.33 - Math.cos(back) * L * 0.80 + 0.05, 0xffffff, -1, 0, back)); for (const sx of [-0.29, 0.29]) for (const sz of [-0.28, 0.88]) P.push(box(0.045, 0.31, 0.045, x + sx, 0.155, z + sz, 0xffffff, -1)); }
  return merge(P);
}

export function buildFlora(scene, solids) {
  const r = rng(515), oak = [], pine = [], palm = [], lamp = [], umb = [], rock = [], bush = [], bloom = [], tint = (a, b) => { const k = r.range(a, b); return [k * r.range(0.85, 1.25), k, k * r.range(0.8, 1.1)]; };
  for (let z = -HALF + 300; z < HALF - 300; z += 15) for (let x = -HALF + 900; x < HALF - 200; x += 15) {
    const px = x + r.range(-7, 7), pz = z + r.range(-7, 7), f = forestAt(px, pz); if (f < 0.08) { if (r() < 0.012) { const h = heightAt(px, pz); if (h > 6 && h < 700 && !inCity(px, pz, 20)) rock.push({ x: px, y: h - 0.3, z: pz, s: r.range(0.6, 3.2), r: r() * 6, rx: r() }); }
      if (r() < 0.10 && !inCity(px, pz, 14)) { const h = heightAt(px, pz), n = r.int(2, 5); if (h > 7 && h < 470) for (let k = 0; k < n; k++) { const x = px + r.range(-6, 6), z = pz + r.range(-6, 6); (r() < 0.45 ? bloom : bush).push({ x, y: heightAt(x, z) - 0.1, z, s: r.range(0.6, 1.5), r: r() * 6, c: tint(0.7, 1.15) }); } }
      continue; }
    if (r() > f * 0.85) continue; const h = heightAt(px, pz), s = Math.abs(heightAt(px + 6, pz) - h) + Math.abs(heightAt(px, pz + 6) - h); if (s > 8 || Math.hypot(px - NEST.x, pz - NEST.z) < 60) continue;
    if (h > 150 + r.range(-60, 60)) pine.push({ x: px, y: h - 0.4, z: pz, s: r.range(0.75, 1.55), r: r() * 6, c: tint(0.62, 1.0) }); else oak.push({ x: px, y: h - 0.3, z: pz, s: r.range(0.8, 1.6), r: r() * 6, c: tint(0.7, 1.15) });
  }
  // The crag: boulders and flowers banked around the nest, open to the west and the city
  for (let k = 0; k < 64; k++) { const a = k < 40 ? r.range(-1.9, 1.9) : r() * 6.283, d = (k < 40 ? 5.4 : 9) + r() * 9, x = NEST.x + Math.cos(a) * d, z = NEST.z + Math.sin(a) * d, s = r.range(0.7, 1.5) * (Math.cos(a) > 0.1 ? 1 + d * 0.10 : 0.62); rock.push({ x, y: heightAt(x, z) - s * 0.25, z, s, r: r() * 6, rx: r.range(-0.4, 0.4) }); }
  for (let k = 0; k < 150; k++) { const a = r() * 6.283, d = 3.6 + r() * 24, near = d < 8 && Math.cos(a) < 0; if (near && r() < 0.6) continue; const x = NEST.x + Math.cos(a) * d, z = NEST.z + Math.sin(a) * d; (r() < 0.72 || Math.cos(a) < 0.35 || d < 9 ? bloom : bush).push({ x, y: heightAt(x, z) - 0.08, z, s: r.range(0.5, 1.15), r: r() * 6, c: tint(0.8, 1.15) }); }
  const { nx, nz, pitch, y: GY } = CITY;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const D = districtOf(Math.min(i, nx - 1), Math.min(j, nz - 1));
    for (let k = 0; k < 4; k++) { const t = (k + 0.5) * 27.5; if (t > pitch - 10) continue;
      if (j < nz) lamp.push({ x: roadX(i) - 10, y: GY, z: roadZ(j) + t, r: 0 }, { x: roadX(i) + 10, y: GY, z: roadZ(j) + t, r: Math.PI });
      if (i < nx) lamp.push({ x: roadX(i) + t, y: GY, z: roadZ(j) - 10, r: -Math.PI / 2 }, { x: roadX(i) + t, y: GY, z: roadZ(j) + 10, r: Math.PI / 2 });
    }
    if (j < nz) for (let k = 1; k < 4; k++) { const z = roadZ(j) + k * 27.5; if (i <= 2) palm.push({ x: roadX(i) + 11.5, y: GY, z, s: r.range(0.9, 1.25), r: r() * 6 }, { x: roadX(i) - 11.5, y: GY, z, s: r.range(0.9, 1.25), r: r() * 6 }); else if (D !== 'harbor' && r() < 0.6) (D === 'roost' ? palm : oak).push({ x: roadX(i) + 12.3, y: GY, z, s: D === 'roost' ? 0.95 : 0.52, r: r() * 6, c: tint(0.9, 1.2) }); }
    if (i < nx && j < nz && D === 'park') for (let k = 0; k < 17; k++) oak.push({ x: roadX(i) + r.range(18, 92), y: GY - 0.2, z: roadZ(j) + r.range(18, 92), s: r.range(0.7, 1.35), r: r() * 6, c: tint(0.85, 1.25) });
    if (i < nx && j < nz && D === 'roost') for (let k = 0; k < 5; k++) oak.push({ x: roadX(i) + r.pick([14, 41, 68, 95]) + r.range(-1, 1), y: GY - 0.2, z: roadZ(j) + r.range(16, 94), s: r.range(0.3, 0.55), r: r() * 6, c: tint(0.85, 1.25) });
  }
  const ucol = [[0.62, 0.12, 0.09], [0.06, 0.33, 0.36], [0.78, 0.46, 0.10], [0.10, 0.20, 0.42], [0.72, 0.62, 0.45]];
  for (let z = -1440; z < 1130; z += 8.5) { if (Math.abs(z - roadZ(15)) < 16) continue; const x = r.range(-1010, -975), y = heightAt(x, z); if (y > 1 && r() < 0.72) umb.push({ x, y, z: z + r.range(-2, 2), r: r() * 6, s: 1, c: r.pick(ucol) }); if (r() < 0.36) { const px = r.range(-982, -968); palm.push({ x: px, y: heightAt(px, z) - 0.2, z, s: r.range(0.9, 1.4), r: r() * 6 }); } }
  for (const [kx, kz, R] of [[-2000, 900, 230], [-2350, 1450, 170], [-1750, 1950, 270], [-2700, 300, 150], [-2150, -1250, 270], [-1900, -2500, 300]]) for (let k = 0; k < 90; k++) { const a = r() * 6.3, d = Math.sqrt(r()) * R, x = kx + Math.cos(a) * d, z = kz + Math.sin(a) * d, h = heightAt(x, z); if (h > 1.6 && Math.abs(z + 1300) > 14 && Math.hypot(x + 2184, z + 1230) > 17) palm.push({ x, y: h - 0.2, z, s: r.range(0.8, 1.35), r: r() * 6 }); }

  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, vertexColors: true, ...o });
  const leaf = (kind) => { const map = leafTexture(kind); return { mat: patch(std({ map, alphaTest: 0.4 }), { ...WIND, defines: { TRANSLUCENT: '0.60' }, fNormal: 'normal = normalize(vNormal);' }), depth: (() => { const d = depthMat(WIND); d.map = map; d.alphaTest = 0.4; return d; })() }; };
  const oakM = leaf('oak'), pineM = leaf('pine'), trunkMat = propMat({ rough: 0.95 });
  const frondM = leaf('frond'), palmT = propMat({ rough: 0.92 }, { ...WIND, vPars: 'varying vec3 vR;', vMain: `vR = position; ${WIND.vMain}`, fPars: 'varying vec3 vR;', fColor: '{ float ring = fract(vR.y * 4.6 + texture2D(uNoiseTex, vR.xz * 0.9).r * 0.5); diffuseColor.rgb *= (0.62 + 0.5 * texture2D(uNoiseTex, vec2(atan(vR.z, vR.x) * 0.35, vR.y * 0.45)).g) * mix(0.62, 1.06, smoothstep(0.0, 0.22, ring)); }' }), trunkD = depthMat(WIND);
  const groups = [];
  groups.push(new Scatter(scene, oak, [{ geo: cardTree('oak', 132, 2.4, 3.5, 1), mat: oakM.mat, depth: oakM.depth, dist: 170, cast: true }, { geo: cardTree('oak', 35, 2.4, 3.5, 2), mat: oakM.mat, depth: oakM.depth, dist: 620, cast: true }, { geo: cardTree('oak', 12, 2.4, 3.6, 3), mat: oakM.mat, dist: 2700, thin: 1500 }]));
  groups.push(new Scatter(scene, oak, [{ geo: merge([cyl(0.2, 0.36, 3.8, 0, 1.6, 0, 0x57422f, 0, 7), cyl(0.09, 0.17, 2.4, 0.5, 3.9, 0, 0x57422f, 0, 5, 0, -0.5), cyl(0.09, 0.17, 2.4, -0.4, 3.9, 0.3, 0x57422f, 0, 5, 0.4, 0.4)]), mat: trunkMat, dist: 380, cast: true }]));
  groups.push(new Scatter(scene, pine, [{ geo: cardTree('pine', 104, 14, 4.0, 4), mat: pineM.mat, depth: pineM.depth, dist: 190, cast: true }, { geo: cardTree('pine', 40, 14, 4.2, 5), mat: pineM.mat, depth: pineM.depth, dist: 650, cast: true }, { geo: cardTree('pine', 14, 14, 4.6, 6), mat: pineM.mat, dist: 3000, thin: 1600 }]));
  groups.push(new Scatter(scene, pine, [{ geo: merge([cyl(0.08, 0.32, 13, 0, 6.3, 0, 0x4b3728, 0, 7)]), mat: trunkMat, dist: 340, cast: true }]));
  groups.push(new Scatter(scene, palm, [{ geo: palmCrown(24, 7), mat: frondM.mat, depth: frondM.depth, dist: 190, cast: true }, { geo: palmCrown(15, 3), mat: frondM.mat, depth: frondM.depth, dist: 1700, cast: true }]));
  groups.push(new Scatter(scene, palm, [{ geo: palmTrunk(true), mat: palmT, depth: trunkD, dist: 190, cast: true }, { geo: palmTrunk(false), mat: palmT, depth: trunkD, dist: 1500, cast: true }]));
  groups.push(new Scatter(scene, lamp, [{ geo: merge([cyl(0.07, 0.12, 7.6, 0, 3.8, 0, 0x33383c, 0, 6), box(2, 0.1, 0.12, 0.95, 7.6, 0, 0x33383c), box(0.9, 0.12, 0.34, 1.7, 7.52, 0, 0xffb567, 1.5)]), mat: propMat({ glow: 9 }), dist: 520, cast: false }, { geo: merge([box(0.12, 7.6, 0.12, 0, 3.8, 0, 0x33383c), box(0.9, 0.3, 0.5, 1.7, 7.5, 0, 0xffb567, 1.5)]), mat: propMat({ glow: 12 }), dist: 1500 }]));
  groups.push(new Scatter(scene, umb, [{ geo: beachSet(), mat: propMat({ rough: 0.86, side: THREE.DoubleSide }, { defines: { TRANSLUCENT: '0.45' }, fColor: 'if (vGlow < -0.5) diffuseColor.rgb = vec3(0.80, 0.78, 0.73);' }), dist: 900, cast: true }]));
  { const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, q = rng(6), v = new THREE.Vector3(), m = new Map(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = v.toArray().map((a) => a.toFixed(2)).join(); if (!m.has(k)) m.set(k, 0.72 + q() * 0.5); { const d = 0.86 + 0.20 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.cos(v.z * 2.7) + (m.get(k) - 0.97) * 0.26; v.multiplyScalar(d); for (const [a, b, c, w] of [[0.6, 0.5, 0.62, 0.74], [-0.8, 0.2, 0.55, 0.78], [0.1, 0.9, -0.42, 0.72], [-0.3, 0.55, -0.78, 0.76]]) { const e = v.x * a + v.y * b + v.z * c - w; if (e > 0) { v.x -= a * e * 0.9; v.y -= b * e * 0.9; v.z -= c * e * 0.9; } } } p.setXYZ(i, v.x, v.y * 0.72, v.z); } g.computeVertexNormals(); { const nr = g.attributes.normal, acc = new Map(), ky = (i) => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; for (let i = 0; i < p.count; i++) { const k = ky(i); if (!acc.has(k)) acc.set(k, new THREE.Vector3()); acc.get(k).add(v.fromBufferAttribute(nr, i)); } for (let i = 0; i < p.count; i++) { v.copy(acc.get(ky(i))).normalize(); nr.setXYZ(i, v.x, v.y, v.z); } } const rg = merge([{ g, c: 0x8d8074 }]), rc = rg.attributes.color, rn = rg.attributes.normal, moss = new THREE.Color(0x6d7d3a), base = new THREE.Color(), pale = new THREE.Color(0xb3a594); for (let i = 0; i < rc.count; i++) { base.setHex(0x84786c).lerp(pale, q() * 0.4); const u = rn.getY(i); if (u > 0.45) base.lerp(moss, Math.min(1, (u - 0.45) * 1.7)); else base.multiplyScalar(0.8 + 0.3 * u); rc.setXYZ(i, base.r, base.g, base.b); }
    groups.push(new Scatter(scene, rock, [{ geo: rg, mat: propMat({ rough: 0.95 }, { fColor: 'diffuseColor.rgb *= 0.72 + 0.55 * texture2D(uNoiseTex, vR.xz * 0.35 + vR.y * 0.21).g;', fPars: 'varying vec3 vR;', vPars: 'varying vec3 vR;', vMain: 'vR = (instanceMatrix * vec4(position, 1.0)).xyz;' }), dist: 900, cast: true }])); }
  groups.push(new Scatter(scene, bush, [{ geo: cardTree('oak', 28, -0.35, 0.95, 9), mat: oakM.mat, depth: oakM.depth, dist: 420, cast: true }]));
  { const q = rng(77), P = [], ST = [], col = [0xffd23f, 0xff7a59, 0xf4f0ff, 0xc77dff, 0xff5d8f]; for (let v = 0; v < 26; v++) { const a = q() * 6.28, d = Math.sqrt(q()) * 0.85, h = q.range(0.28, 0.62), x = Math.cos(a) * d, z = Math.sin(a) * d, tl = q.range(-0.5, 0.5), tz = q.range(-0.5, 0.5); ST.push(box(0.010, h, 0.010, x, h / 2, z, 0x47542b), { g: new THREE.ConeGeometry(0.018, h * 0.45, 3).scale(1, 1, 0.25), c: 0x525f33, m: new THREE.Matrix4().makeRotationZ(0.5).setPosition(x + 0.03, h * 0.24, z) }, { g: new THREE.SphereGeometry(0.014, 6, 5), c: 0xffc93a, m: new THREE.Matrix4().makeTranslation(x, h + 0.008, z) }); for (let k = 0; k < 6; k++) P.push({ g: new THREE.CircleGeometry(0.024, 6).scale(0.72, 1.25, 1).translate(0, 0.030, 0).rotateX(-1.25), c: k % 2 ? 0xffffff : 0xe6e6e6, m: new THREE.Matrix4().compose(new THREE.Vector3(x, h, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tl, (k / 6) * 6.283, tz, 'XZY')), new THREE.Vector3(1, 1, 1)) }); } const FG = merge(P), SG = merge(ST), mat = propMat({ rough: 0.8, side: THREE.DoubleSide }, { ...WIND, defines: { TRANSLUCENT: '0.8' } }), stemMat = propMat({ rough: 0.9, side: THREE.DoubleSide }, { ...WIND, defines: { TRANSLUCENT: '0.15' } }); bloom.forEach((b, i) => { const c = new THREE.Color(col[(Math.floor(b.x / 23) * 7 + Math.floor(b.z / 23) * 3 + (i % 7 === 0 ? 1 : 0)) % 5 & 7] ?? col[0]); b.c = [c.r, c.g, c.b]; }); groups.push(new Scatter(scene, bloom, [{ geo: FG, mat, dist: 170 }]), new Scatter(scene, bloom.map(({ c, ...o }) => o), [{ geo: SG, mat: stemMat, dist: 90 }])); }
  // The old tree that leans over the nest
  { const V = (x, y, z) => new THREE.Vector3(x, y, z), tube = (pts, r0, r1, seg = 22) => { const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, 1, 9), p = g.attributes.position; for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), k = lerp(r0, r1, Math.pow(i / seg, 0.8)); for (let j = 0; j <= 9; j++) { const n = i * 10 + j, w = k * (1 + 0.16 * Math.sin(j * 2.1 + i * 0.9)); p.setXYZ(n, o.x + (p.getX(n) - o.x) * w, o.y + (p.getY(n) - o.y) * w, o.z + (p.getZ(n) - o.z) * w); } } g.computeVertexNormals(); return { g, c: 0x7a6450 }; };
    const wood = [tube([V(4.6, -1.2, 3.4), V(4.5, 1.4, 3.1), V(3.6, 3.8, 2.6), V(2.6, 5.8, 1.6), V(0.6, 7.4, 0.6), V(-2.2, 8.3, -0.2)], 0.62, 0.10), tube([V(3.4, 4.2, 2.5), V(4.4, 5.8, 1.2), V(6.0, 7.0, -0.6), V(7.4, 7.6, -1.8)], 0.26, 0.06), tube([V(2.8, 5.5, 1.8), V(2.6, 7.2, 3.4), V(1.8, 8.4, 5.2)], 0.22, 0.05), tube([V(4.3, 2.4, 3.0), V(5.8, 3.8, 4.4), V(7.2, 4.8, 5.6)], 0.20, 0.05), tube([V(1.0, 7.2, 0.8), V(0.4, 8.8, -1.4), V(-0.4, 9.6, -3.2)], 0.17, 0.04)], y0 = heightAt(NEST.x, NEST.z);
    const m = new THREE.Mesh(merge(wood), propMat({ rough: 0.95 }, { fPars: 'varying vec3 vR;', vPars: 'varying vec3 vR;', vMain: 'vR = position;', fColor: 'diffuseColor.rgb *= 0.55 + 0.75 * texture2D(uNoiseTex, vec2((vR.x + vR.z) * 0.9, vR.y * 0.12)).g;' })); m.position.set(NEST.x, y0, NEST.z); m.castShadow = m.receiveShadow = true; scene.add(m);
    const pads = [[-2.4, 8.7, -0.2, 1.05], [-0.4, 9.0, 1.0, 0.95], [7.4, 8.0, -1.9, 1.0], [5.6, 7.7, -0.2, 0.8], [1.7, 8.9, 5.3, 1.0], [7.2, 5.3, 5.6, 0.8], [-0.4, 10.0, -3.2, 0.9], [1.4, 8.2, -0.6, 0.75], [3.6, 7.4, 3.6, 0.75]].map(([x, y, z, s], i) => ({ x: NEST.x + x, y: y0 + y, z: NEST.z + z, s, sy: s * 0.55, r: i * 1.3, c: [0.72, 0.86, 0.66] })); groups.push(new Scatter(scene, pads, [{ geo: cardTree('oak', 77, -1.1, 2.0, 11), mat: oakM.mat, depth: oakM.depth, dist: 900, cast: true }])); }
  const grass = buildGrass(scene, 52000, 84, 0.58, 12), tufts = buildGrass(scene, 36000, 23, 0.30, 13);
  // No blades to draw over streets, sand and sea, or from high up
  const lush = (x, z, r) => { for (let i = 0; i < 17; i++) { const a = i * 2.399, d = r * Math.sqrt(i / 16), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (heightAt(px, pz) > 3.8 && !inCity(px, pz, 0)) return true; } return false; };

  const fr = new THREE.Frustum(), M = new THREE.Matrix4(); let f = 0;
  return { trees: oak.length + pine.length + palm.length, update(camera) { grass.position.set(0, 0, 0); if (f++ % 5) return; { const F = U.uFocus.value, up = F.y - Math.max(0, heightAt(F.x, F.z)); grass.visible = up < 190 && lush(F.x, F.z, 84); tufts.visible = up < 60 && LOD.k > 0.9 && grass.visible && lush(F.x, F.z, 25); } fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const g of groups) g.update(camera.position, fr); this.detail?.update(camera.position, fr); }, grass };
}

// A carpet of blades that wraps around the player, placed entirely on the GPU.
function buildGrass(scene, N, R, W, seed) {
  const g = new THREE.InstancedBufferGeometry(), r = rng(seed), near = W < 1; g.instanceCount = N;
  { const p = [], id = [], tf = [], K = 7; for (let k = 0; k < K; k++) { const b = k * 5, a = k * 2.399, d = 0.09 + 0.055 * k; for (const q of [[-0.019, 0], [0.019, 0], [-0.015, 0.5], [0.015, 0.5], [0, 1]]) { p.push(q[0] * W, q[1], 0); tf.push(a, k ? d * (near ? 0.8 : 1) : 0, 1 - 0.13 * ((k * 3) % 5)); } id.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aTuft', new THREE.Float32BufferAttribute(tf, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(K * 5).fill([0, 1, 0]).flat(), 3)); g.setIndex(id); }
  const a = new Float32Array(N * 4); for (let i = 0; i < N; i++) a.set([r() * R * 2, r() * R * 2, r(), r()], i * 4); g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4));
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), {
    defines: { TRANSLUCENT: '0.8' }, vPars: 'attribute vec4 aG; attribute vec3 aTuft; varying float vT; varying vec3 vC;',
    vMain: /* glsl */`{ vec2 w = uFocus.xz + mod(aG.xy - uFocus.xz, ${(R * 2).toFixed(1)}) - ${R.toFixed(1)}; vec2 uv2 = w / ${WORLD.toFixed(1)} + 0.5; float h = texture2D(uHeightTex, uv2).r; vec4 zn = texture2D(uZoneTex, uv2);
      float d = distance(w, uFocus.xz) / ${R.toFixed(1)}; float e = 6.0 / ${WORLD.toFixed(1)}; float sl = abs(texture2D(uHeightTex, uv2 + vec2(e, 0.0)).r - h) + abs(texture2D(uHeightTex, uv2 + vec2(0.0, e)).r - h);
      float ok = smoothstep(4.2, 5.2, h) * smoothstep(460.0, 380.0, h) * smoothstep(5.0, 3.2, sl) * (1.0 - step(0.5, zn.r)) * smoothstep(1.0, 0.7, d) * ${near ? '1.0' : 'smoothstep(0.10, 0.24, d)'}; float patchy = texture2D(uNoiseTex, w / 31.0).r;
      float len = ok * (0.20 + 0.46 * aG.z * aG.z + 0.10 * aG.w) * (0.45 + 0.55 * smoothstep(0.30, 0.55, patchy)) * aTuft.z; float a = aG.w * 6.283 + aTuft.x * 1.7; vec3 p = vec3(position.x * (1.0 + aG.z) * (1.0 + d * ${near ? '1.2' : '2.2'}), position.y * len, 0.0); w += vec2(cos(aTuft.x + aG.w * 9.0), sin(aTuft.x + aG.w * 9.0)) * aTuft.y; p.xz = vec2(p.x * cos(a), p.x * sin(a));
      float t = position.y; float gust = texture2D(uNoiseTex, w / 60.0 - uTime * 0.045).r - 0.42; p.xz += (vec2(cos(a), sin(a)) * 0.22 * (aG.z - 0.3) + vec2(gust * 1.6, gust * 0.7)) * t * t * len;
      vT = t; float dry = smoothstep(0.35, 0.65, texture2D(uNoiseTex, w / 900.0).r * 0.6 + texture2D(uNoiseTex, w / 46.0).r * 0.4); vC = mix(vec3(0.088, 0.138, 0.034), vec3(0.290, 0.245, 0.108), clamp(dry + (aG.z - 0.5) * 0.5, 0.0, 1.0)); transformed = vec3(w.x + p.x, h - 0.05 + p.y, w.y + p.z); if (len < 0.03) transformed = vec3(0.0, -500.0, 0.0); }`,
    fPars: 'varying float vT; varying vec3 vC;', fColor: 'diffuseColor.rgb = vC * mix(0.55, 1.30, vT);', fNormal: 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);',
  })); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m;
}

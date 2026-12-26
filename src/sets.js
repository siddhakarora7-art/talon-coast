// Dressed locations for the story: Sol's snow ledge, River's rooftop deck and Juno's landing pad.
import * as THREE from 'three';
import { rng } from './util.js';
import { propMat, merge, box, cyl } from './lib.js';
import { LEDGE, heightAt } from './terrain.js';

export const STAGE = { roof: [-928.8, 49.9, -736.6], tower: [3.2, 298, -553] };
/** True where a story scene plays out, so rooftop clutter stays clear of it */
export const onStage = (x, y, z) => (Math.abs(y - 49.9) < 2 && Math.abs(x + 926.7) < 6 && Math.abs(z + 739.5) < 7.5) || (Math.abs(y - 298) < 3 && Math.abs(x - 5.5) < 9 && Math.abs(z + 553) < 14.5);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** A boulder: a sphere pushed about by a few sines, so no two look alike */
function rock(x, y, z, sx, sy, sz, seed, c) {
  const g = new THREE.SphereGeometry(1, 34, 24), p = g.attributes.position, v = V(0, 0, 0), a = seed * 7.13;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = (k, o) => Math.sin(v.x * k + a + o) * Math.sin(v.y * k * 1.1 + a * 1.7 + o) * Math.sin(v.z * k * 0.9 + a * 0.6 - o); const cut = Math.max(0, Math.sin(v.x * 2.1 + a) * 0.5 + v.z * 0.7 - 0.35) * 0.35, k = 1 + f(2.3, 1) * 0.34 + f(5.1, 2) * 0.13 + f(11.0, 3) * 0.045 - cut; p.setXYZ(i, v.x * k * sx, v.y * k * sy, v.z * k * sz); }
  g.computeVertexNormals(); return { g, c, m: new THREE.Matrix4().makeRotationY(seed * 2.4).setPosition(x, y, z) };
}
const limb = (pts, r0, r1) => { const c = new THREE.CatmullRomCurve3(pts), n = 14, m = 8, g = new THREE.TubeGeometry(c, n, 1, m, false), p = g.attributes.position; for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), r = r0 + (r1 - r0) * (i / n); for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; p.setXYZ(k, o.x + (p.getX(k) - o.x) * r, o.y + (p.getY(k) - o.y) * r, o.z + (p.getZ(k) - o.z) * r); } } g.computeVertexNormals(); return g; };

/** Weathered boards running along z */
export const plankMat = () => propMat({ rough: 0.82 }, { vPars: 'varying vec3 vR;', vMain: 'vR = position;', fPars: 'varying vec3 vR;', fColor: `
      { float w = 0.30, b = floor(vR.x / w), f = fract(vR.x / w), h1 = fract(sin(b * 91.7) * 4371.3), sg = floor((vR.z + h1 * 5.0) / 3.7), h2 = fract(sin(b * 17.3 + sg * 63.1) * 2719.7), aa = clamp(fwidth(vR.x / w) * 1.5, 0.0, 1.0);
        float gap = smoothstep(0.0, 0.05 + aa, f) * smoothstep(1.0, 0.95 - aa, f), seam = smoothstep(0.0, 0.012, abs(fract((vR.z + h1 * 5.0) / 3.7) - 0.0)), grain = texture2D(uNoiseTex, vec2(vR.x * 2.6, vR.z * 0.11 + h2)).g, wear = texture2D(uNoiseTex, vR.xz * 0.021).r, far = 1.0 - smoothstep(0.35, 0.9, aa);
        vec3 pl = mix(vec3(0.44, 0.31, 0.20), vec3(0.62, 0.53, 0.44), h2 * 0.75 + (wear - 0.5) * 0.9) * (0.72 + 0.50 * grain); diffuseColor.rgb = mix(vec3(0.42, 0.33, 0.25), pl * mix(0.20, 1.0, gap) * mix(0.45, 1.0, seam), far); vec2 nz = abs(fract((vR.z + h1 * 5.0) / 3.7) * 3.7 - vec2(0.12, 3.58)); float nail = smoothstep(0.018, 0.010, length(vec2(min(nz.x, nz.y), abs(f - 0.5) * w - 0.08))); diffuseColor.rgb *= 1.0 - nail * 0.6 * far; }` });

export function buildSets(scene, solids) {
  const put = (parts, mat) => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const S = (x, y, z, w, h, d) => solids.add(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, 'deck');
  const paint = propMat({ rough: 0.6, glow: 5 }), r = rng(61);
  /** A sagging cable with warm bulbs on it */
  const festoon = (a, b, sag, out, cols, e = 1.0) => { const n = Math.max(3, Math.round(a.distanceTo(b) / 0.62)), at = (t) => V(0, 0, 0).lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)); out.push({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map(at)), 20, 0.012, 5), c: 0x1c1a18 }); for (let i = 0; i <= n; i++) { const p = at(i / n); out.push(cyl(0.022, 0.022, 0.07, p.x, p.y - 0.04, p.z, 0x24211e, 0, 6), { g: new THREE.SphereGeometry(0.052, 10, 8).translate(p.x, p.y - 0.115, p.z), c: cols[i % cols.length], e }); } };
  const hedge = (x, y, z, w, d, out) => { out.push(box(w, 0.46, d, x, y + 0.23, z, 0xe9dcc4)); const n = Math.round(Math.max(w, d) * 5); for (let i = 0; i < n; i++) { const g = new THREE.IcosahedronGeometry(0.24 + r() * 0.12, 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const q = 1 + Math.sin(p.getX(k) * 41 + i) * Math.sin(p.getY(k) * 37) * Math.sin(p.getZ(k) * 43 + i) * 0.35; p.setXYZ(k, p.getX(k) * q, p.getY(k) * q, p.getZ(k) * q); } g.computeVertexNormals(); out.push({ g: g.translate(x + (r() - 0.5) * (w - 0.2), y + 0.56 + r() * 0.18, z + (r() - 0.5) * (d - 0.2)), c: [0x3f7a3a, 0x4f8c3f, 0x35693a][i % 3] }); } };

  { // River: a borrowed sun deck over Neon Shore
    const [sx, y, sz] = STAGE.roof, x0 = -931.5, x1 = -922.0, z0 = sz - 5.8, z1 = sz + 4.2, top = y + 0.26, p = [];
    put([box(x1 - x0, 0.26, z1 - z0, (x0 + x1) / 2, y + 0.13, (z0 + z1) / 2, 0xb08b62)], plankMat()); S((x0 + x1) / 2, y + 0.13, (z0 + z1) / 2, x1 - x0, 0.26, z1 - z0);
    const post = (x, z, h) => p.push(cyl(0.045, 0.06, h, x, top + h / 2, z, 0x5a4636, 0, 8), box(0.3, 0.1, 0.3, x, top + 0.05, z, 0x3c3029));
    const C = [[x1 - 0.3, z0 + 0.3], [x1 - 0.3, sz], [x1 - 0.3, z1 - 0.3], [x0 + 0.4, z0 + 0.3], [x0 + 0.4, z1 - 0.3]]; for (const [x, z] of C) post(x, z, 2.7); const P = C.map(([x, z]) => V(x, top + 2.66, z)), warm = [0xffb45e, 0xffc983, 0xff9a4e];
    festoon(P[0], P[1], 0.42, p, warm); festoon(P[1], P[2], 0.42, p, warm); festoon(P[0], P[3], 0.62, p, warm); festoon(P[2], P[4], 0.62, p, warm); festoon(P[1], P[3], 0.75, p, warm); festoon(P[1], P[4], 0.75, p, warm);
    hedge(x1 - 0.5, top, sz - 3.2, 0.6, 3.6, p); hedge(x1 - 0.5, top, sz + 2.5, 0.6, 2.6, p);
    for (const [z, c, a] of [[sz - 3.7, 0x35b9ab, 0.25], [sz + 2.8, 0xff6b5e, -0.3]]) { const x = x1 - 2.3, q = new THREE.Matrix4().makeRotationY(a).setPosition(x, top, z), loc = (b) => { b.m.premultiply(q); p.push(b); }; loc(box(1.5, 0.07, 0.62, -0.25, 0.32, 0, c)); loc(box(0.75, 0.07, 0.62, 0.78, 0.53, 0, c, 0, 0, 0, 0.62)); loc(box(0.34, 0.09, 0.44, 0.94, 0.66, 0, 0xfff3df, 0, 0, 0, 0.62)); for (const u of [-0.9, 0.35]) for (const v of [-0.27, 0.27]) loc(cyl(0.025, 0.025, 0.32, u, 0.16, v, 0xe9dcc4, 0, 7)); }
    p.push(box(0.62, 0.42, 0.42, x1 - 2.2, top + 0.21, sz + 0.3, 0xf4efe4), box(0.64, 0.08, 0.44, x1 - 2.2, top + 0.45, sz + 0.3, 0xd9483b)); put(p, paint);
  }

  { // Juno: the landing pad on the tallest roof
    const [sx, y, sz] = STAGE.tower, cx = 5.5, X0 = -2.35, X1 = 13.35, Z0 = sz - 13, Z1 = sz + 13, p = [], pad = [], T = y + 0.10;
    pad.push(cyl(6.6, 6.7, 0.10, cx, y + 0.05, sz, 0x3b4046, 0, 64)); put(pad, propMat({ rough: 0.9 }, { vPars: 'varying vec3 vR;', vMain: 'vR = position;', fPars: 'varying vec3 vR;', fColor: `{ vec2 q = vR.xz - vec2(${cx.toFixed(1)}, ${sz.toFixed(1)}); float d = length(q), aa = fwidth(d) + 0.004, n = texture2D(uNoiseTex, vR.xz * 0.31).g, m = texture2D(uNoiseTex, vR.xz * 0.045).r; diffuseColor.rgb *= 0.70 + 0.6 * n * m + 0.15 * m; float ring = smoothstep(0.17 + aa, 0.17, abs(d - 5.6)), h = max(step(abs(abs(q.y) - 1.25), 0.24) * step(abs(q.x), 1.9), step(abs(q.x), 0.24) * step(abs(q.y), 1.25)); float wear = smoothstep(0.30, 0.55, n + m * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.90, 0.80), max(ring, h) * (0.45 + 0.5 * wear)); }` }));
    S(cx, y, sz, 13.2, 0.2, 13.2); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; p.push(cyl(0.10, 0.12, 0.07, cx + Math.cos(a) * 6.25, T + 0.03, sz + Math.sin(a) * 6.25, 0x2a2d30, 0, 10), cyl(0.07, 0.085, 0.05, cx + Math.cos(a) * 6.25, T + 0.09, sz + Math.sin(a) * 6.25, i % 2 ? 0x4fe0d4 : 0xff5f9e, 1.3, 10)); }
    for (const z of [Z0, Z1]) hedge(cx, y, z, X1 - X0 - 1.4, 0.7, p); hedge(X1 - 0.5, y, sz - 7.5, 0.7, 6.0, p); hedge(X1 - 0.5, y, sz + 7.5, 0.7, 6.0, p);
    for (const x of [X0, X1]) { p.push(box(0.10, 0.34, Z1 - Z0, x, y + 0.17, sz, 0xd9d2c4), box(0.05, 0.035, Z1 - Z0, x + (x < cx ? 0.075 : -0.075), y + 0.31, sz, x < cx ? 0xff5f9e : 0x4fe0d4, 0.9)); }
    const q = []; for (const z of [Z0 + 0.2, sz - 4.5, sz + 4.5, Z1 - 0.2]) { p.push(cyl(0.04, 0.05, 2.9, X1 - 0.25, y + 1.45, z, 0x2c3034, 0, 8)); q.push(V(X1 - 0.25, y + 2.86, z)); } for (let i = 0; i < 3; i++) festoon(q[i], q[i + 1], 0.5, p, [0xffd9a0, 0xff7fae, 0x7fe8de], 0.9); put(p, paint);
  }

  { // Sol: a shelf of rock above the clouds, with a dead pine for company
    const x = LEDGE.x - 8, z = LEDGE.z, y = LEDGE.y, c = [0x6f6660, 0x7b6f66, 0x5f5a58], stones = [], n = rng(23);
    const list = [[6.6, 0.4, -4.6, 2.6, 2.1, 2.2], [8.8, 0.8, 0.6, 2.9, 3.0, 2.6], [6.2, 0.2, 5.4, 2.0, 1.5, 2.1], [3.4, 0.0, -7.2, 1.5, 1.0, 1.3], [1.6, -0.1, 7.6, 1.4, 0.8, 1.2], [-3.6, -0.2, -6.4, 0.9, 0.5, 0.8], [-4.4, -0.2, 6.0, 0.8, 0.45, 0.9], [4.4, -0.05, -2.9, 0.5, 0.35, 0.5], [3.9, -0.05, 3.2, 0.4, 0.28, 0.45]];
    list.forEach(([a, b, d, sx, sy, sz], i) => { stones.push(rock(x + a, y + b, z + d, sx, sy, sz, i + 1.3, c[i % 3])); }); for (let i = 0; i < 46; i++) { const a = n() * 6.283, d = 2.6 + n() * 8, s = 0.05 + n() * 0.13; if (heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d) < y - 0.05) continue; stones.push({ g: new THREE.IcosahedronGeometry(1, 1).scale(s * 1.3, s * 0.8, s).rotateY(a * 3), c: c[i % 3], m: new THREE.Matrix4().makeTranslation(x + Math.cos(a) * d, y + s * 0.2, z + Math.sin(a) * d) }); }
    put(stones, propMat({ rough: 0.92 }, { vPars: 'varying vec3 vR, vRn;', vMain: 'vR = position; vRn = normal;', fPars: 'varying vec3 vR, vRn;', fColor: '{ vec3 b = abs(normalize(vRn)); float n1 = texture2D(uNoiseTex, vR.xz * 0.23 + vR.y * 0.11).g, n2 = texture2D(uNoiseTex, vec2(vR.y * 0.9, (vR.x + vR.z) * 0.12)).r, n3 = texture2D(uNoiseTex, vR.zy * 1.1 + vR.x * 0.7).b; diffuseColor.rgb *= (0.55 + 0.75 * n1) * (0.72 + 0.5 * n2) * (0.8 + 0.4 * n3); float s = smoothstep(0.52, 0.74, normalize(vRn).y + (n1 - 0.5) * 0.45 + (n3 - 0.5) * 0.12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.93, 0.98), s); }' }));
    const O = V(x + 6.4, y - 0.4, z + 2.4), A = (a, b, d) => V(O.x + a, O.y + b, O.z + d), wood = 0x6d5a4b, w = [{ g: limb([A(0.5, -0.5, 0.2), A(0.2, 1.4, 0), A(-0.6, 3.0, -0.3), A(-1.0, 4.6, 0.1), A(-2.0, 6.2, -0.4)], 0.34, 0.05), c: wood }];
    for (const [a, b, e, f, r0] of [[[-0.3, 2.2, -0.2], [-1.4, 3.0, -1.4], [-2.4, 3.1, -2.4], [-3.1, 3.7, -2.9], 0.12], [[-0.6, 3.1, -0.3], [0.5, 4.1, 0.9], [1.0, 4.4, 2.0], [0.9, 5.1, 2.8], 0.10], [[-1.0, 4.5, 0.1], [-2.3, 4.9, 0.9], [-3.2, 4.8, 1.5], [-4.0, 5.3, 1.6], 0.07], [[-1.4, 3.0, -1.4], [-1.6, 3.8, -2.0], [-1.5, 4.5, -2.6], [-1.9, 5.0, -3.2], 0.05], [[0.5, 4.1, 0.9], [1.3, 4.9, 0.6], [1.7, 5.8, 0.8], [2.4, 6.3, 0.5], 0.05]]) w.push({ g: limb([A(...a), A(...b), A(...e), A(...f)], r0, 0.012), c: wood });
    put(w, propMat({ rough: 0.95 }, { vPars: 'varying vec3 vR, vRn;', vMain: 'vR = position; vRn = normal;', fPars: 'varying vec3 vR, vRn;', fColor: '{ float g = texture2D(uNoiseTex, vec2((vR.x + vR.z) * 1.3, vR.y * 0.14)).g; diffuseColor.rgb *= 0.45 + 1.0 * g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.93, 0.98), smoothstep(0.55, 0.85, normalize(vRn).y) * 0.85); }' }));
    const nest = []; for (let i = 0; i < 260; i++) { const a = n() * 6.283, h = n(), R = 1.05 + h * 0.35 + n() * 0.25; nest.push({ g: new THREE.CylinderGeometry(0.010, 0.018, 0.9 + n() * 0.5, 5), c: [0x6b5744, 0x7d6852, 0x584737][i % 3], m: new THREE.Matrix4().compose(V(x + 3.6 + Math.cos(a) * R, y + 0.04 + h * 0.38, z - 4.6 + Math.sin(a) * R), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + (n() - 0.5) * 0.5, 0, -a + (n() - 0.5) * 0.9)), V(1, 1, 1)) }); } put(nest, propMat({ rough: 0.95 }));
  }
}

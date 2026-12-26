// Cars: a smooth lofted shell per model. Glass, seams, lamps and grille are drawn on the shell by the shader; wheels turn with the distance driven.
import * as THREE from 'three';
import { patch } from './lib.js';

const WR = 0.325;
// [z, value] keys: belt line, roof line, floor, half width. Side glass: front edge, rear edge (bottom, top), pillars
const KIND = {
  sedan: { belt: [[-2.30, 0.80], [-2.22, 0.95], [-1.95, 1.01], [-1.4, 1.015], [-0.4, 0.965], [0.7, 0.935], [1.3, 0.90], [1.85, 0.80], [2.18, 0.68], [2.30, 0.56]], roof: [[-1.72, 0], [-1.30, 0.24], [-0.90, 0.42], [-0.45, 0.485], [0.0, 0.475], [0.32, 0.41], [0.72, 0.20], [1.06, 0]], floor: [[-2.30, 0.42], [-2.1, 0.30], [-1.5, 0.20], [1.5, 0.20], [2.12, 0.26], [2.30, 0.34]], width: [[-2.30, 0.66], [-2.2, 0.80], [-1.9, 0.885], [-1.0, 0.915], [0.6, 0.915], [1.7, 0.895], [2.08, 0.80], [2.24, 0.66], [2.30, 0.56]], ax: 1.40, rx: -1.36, gf: [0.92, 0.30], gr: [-1.50, -1.00], pil: [-0.16, -9], seams: [0.70, -0.16, -1.02], top: 0.62, lamp: [0.60, 0.74, 0.34], tail: [0.70, 0.86, 0.36] },
  sport: { belt: [[-2.20, 0.72], [-2.12, 0.88], [-1.8, 0.93], [-1.2, 0.90], [-0.3, 0.83], [0.8, 0.79], [1.4, 0.75], [1.9, 0.62], [2.18, 0.48], [2.28, 0.40]], roof: [[-1.75, 0], [-1.15, 0.17], [-0.60, 0.325], [-0.15, 0.37], [0.15, 0.345], [0.55, 0.19], [0.95, 0]], floor: [[-2.20, 0.38], [-2.0, 0.24], [-1.5, 0.15], [1.5, 0.15], [2.1, 0.19], [2.28, 0.25]], width: [[-2.20, 0.70], [-2.1, 0.86], [-1.5, 0.95], [-0.4, 0.90], [0.5, 0.90], [1.4, 0.93], [1.95, 0.84], [2.18, 0.66], [2.28, 0.50]], ax: 1.42, rx: -1.34, gf: [0.78, 0.22], gr: [-1.05, -0.55], pil: [-9, -9], seams: [0.62, -0.62], top: 0.56, lamp: [0.52, 0.62, 0.42], tail: [0.70, 0.79, 0.30] },
  van: { belt: [[-2.58, 1.02], [-2.5, 1.14], [-2.2, 1.16], [0, 1.16], [1.2, 1.15], [1.85, 1.08], [2.35, 0.92], [2.56, 0.74], [2.62, 0.62]], roof: [[-2.62, 0.78], [-2.5, 0.92], [-2.1, 0.98], [0.4, 0.98], [0.95, 0.90], [1.35, 0.62], [1.72, 0.26], [1.98, 0]], floor: [[-2.58, 0.40], [-2.4, 0.30], [2.3, 0.28], [2.62, 0.36]], width: [[-2.58, 0.86], [-2.48, 0.94], [-2.0, 0.985], [1.4, 0.985], [2.1, 0.94], [2.45, 0.80], [2.62, 0.62]], ax: 1.62, rx: -1.62, gf: [1.62, 0.98], gr: [0.42, 0.42], pil: [-9, -9], seams: [1.30, 0.34, -1.0], top: 0.80, lamp: [0.76, 0.92, 0.46], tail: [0.80, 1.16, 0.74] },
};
function curve(keys, z) { // monotone-ish cubic through the keys
  const n = keys.length; if (z <= keys[0][0]) return keys[0][1]; if (z >= keys[n - 1][0]) return keys[n - 1][1]; let i = 0; while (z > keys[i + 1][0]) i++;
  const s = (k) => (k < 0 || k >= n - 1 ? 0 : (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0])), m = (k) => { const a = s(k - 1), b = s(k); return k === 0 ? b : k === n - 1 ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const [x0, y0] = keys[i], [x1, y1] = keys[i + 1], h = x1 - x0, t = (z - x0) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m(i + 1);
}

function carGeo(name, low = false) {
  const K = KIND[name === 'taxi' ? 'sedan' : name], pos = [], part = [], idx = [], z0 = K.belt[0][0], z1 = K.belt[K.belt.length - 1][0], N = low ? 16 : 46, lerp = (a, b, t) => a + (b - a) * t, half = 13;
  const tag = (n, p, cab, wz) => { for (let i = 0; i < n; i++) part.push(p, cab, wz); };
  // Shell. part: 0 body, 1 tyre, 2 rim, 3 plain dark, 4 painted extra, 5 roof sign
  for (let j = 0; j <= N; j++) {
    const u = j / N, z = lerp(z0, z1, 0.5 - 0.5 * Math.cos(Math.PI * lerp(0.06, 0.94, u)) / Math.cos(Math.PI * 0.06)), yb = curve(K.belt, z), cab = z < K.roof[0][0] || z > K.roof[K.roof.length - 1][0] ? 0 : Math.max(0, curve(K.roof, z)), lo = curve(K.floor, z), w = curve(K.width, z), k = Math.min(1, cab / 0.20), T = K.top, H = yb - lo, crown = (x) => 0.030 * (1 - (x / w) ** 2);
    const S = [[0, lo], [w * 0.80, lo], [w * 0.95, lo + 0.05], [w * 0.992, lo + H * 0.24], [w, lo + H * 0.50], [w * 0.992, lo + H * 0.74], [w * 0.972, yb - 0.035], [w * 0.935, yb - 0.006]];
    for (const [hx, cx, v] of [[0.86, 0.90, 0.06], [0.68, 0.835, 0.45], [0.48, 0.765, 0.80], [0.30, 0.68, 0.955], [0, 0, 1]]) { const x = w * lerp(hx, cx * (v > 0.9 && v < 1 ? T / 0.68 : 1), k); S.push([x, yb + cab * v + crown(x) * (1 - k * 0.6) * (v === 1 ? 1 : 1) + (v === 1 ? 0.012 * k : 0)]); }
    const V = [0, 0, 0, 0, 0, 0, 0, 0, 0.06, 0.45, 0.80, 0.955, 1]; for (let i = 0; i < half; i++) { pos.push(S[i][0], S[i][1], z); part.push(0, cab > 0.02 ? V[i] : 0, 0); } for (let i = half - 2; i > 0; i--) { pos.push(-S[i][0], S[i][1], z); part.push(0, cab > 0.02 ? V[i] : 0, 0); }
  }
  const R = half * 2 - 2; for (let j = 0; j < N; j++) for (let i = 0; i < R; i++) { const a = j * R + i, b = j * R + ((i + 1) % R); idx.push(a, b, a + R, b, b + R, a + R); }
  for (const [j, f] of [[0, 1], [N, 0]]) { const b = pos.length / 3; let cy = 0; for (let i = 0; i < R; i++) cy += pos[(j * R + i) * 3 + 1] / R; pos.push(0, cy, pos[j * R * 3 + 2] + (f ? -0.012 : 0.015)); part.push(0, 0, 0); for (let i = 0; i < R; i++) { const a = j * R + i, c = j * R + ((i + 1) % R); f ? idx.push(b, c, a) : idx.push(b, a, c); } }
  const shell = pos.length / 3, add = (g, p, wz = 0) => { const b = pos.length / 3, q = g.attributes.position; if (!g.index) g.setIndex([...Array(q.count).keys()]); for (let i = 0; i < q.count; i++) pos.push(q.getX(i), q.getY(i), q.getZ(i)); tag(q.count, p, 0, wz); for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + b); };
  // Wheels: rounded tyre, dished rim, five spokes
  const wx = curve(K.width, K.ax) * 0.995; for (const z of [K.ax, K.rx]) for (const s of [-1, 1]) {
    const put = (g) => g.translate(s * wx, WR, z), lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateZ(-s * Math.PI / 2);
    add(put(lathe([[0.20, -0.21], [0.29, -0.205], [0.318, -0.18], [WR, -0.12], [WR, -0.06], [0.316, -0.012], [0.290, 0.008], [0.232, 0.002]].filter((_, i) => !low || i % 2 || i === 0 || i === 7), low ? 9 : 22)), 1, z); if (low) { add(put(lathe([[0.232, 0.002], [0.0001, -0.02]], 9)), 2, z); continue; } add(put(lathe([[0.236, 0.004], [0.226, 0.003], [0.214, -0.012], [0.206, -0.050]], 22)), 2, z); add(put(lathe([[0.206, -0.050], [0.05, -0.066], [0.0001, -0.066]], 22)), 3, z); add(put(lathe([[0.062, -0.07], [0.058, -0.012], [0.040, -0.002], [0.0001, -0.002]], 14)), 2, z);
    for (let k = 0; k < 10; k++) add(put(new THREE.BoxGeometry(0.030, 0.175, 0.034).translate(-s * 0.018, 0.132, 0).rotateX((Math.floor(k / 2) / 5) * Math.PI * 2 + (k % 2 ? 0.17 : -0.17))), 2, z);
  }
  for (const z of [K.ax, K.rx]) { const top = Math.min(0.73, curve(K.belt, z - 0.4) - 0.09, curve(K.belt, z + 0.4) - 0.09); add(new THREE.BoxGeometry((wx - 0.24) * 2, top - 0.21, 0.80).translate(0, (top + 0.21) / 2, z), 3); }
  for (const s of [-1, 1]) { const z = K.gf[0] - 0.16, y = curve(K.belt, z) + 0.10, x = curve(K.width, z); add(new THREE.SphereGeometry(1, 12, 8).scale(0.10, 0.065, 0.055).translate(s * (x + 0.07), y, z), 4); add(new THREE.BoxGeometry(0.10, 0.03, 0.05).translate(s * (x - 0.01), y - 0.03, z), 3); }
  if (name === 'taxi') add(new THREE.BoxGeometry(0.52, 0.15, 0.17).translate(0, 1.545, -0.30), 5);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function carMat(name) {
  const K = KIND[name === 'taxi' ? 'sedan' : name], f = (n) => n.toFixed(3), z0 = K.belt[0][0], z1 = K.belt[K.belt.length - 1][0];
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1 }), {
    vPars: 'attribute vec3 aPart; varying vec3 vR, vNl; varying vec3 vPt;\nvec3 roll(vec3 p, float a, vec3 o) { float c = cos(a), s = sin(a); p -= o; p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); return p + o; }\nfloat spin() { return dot(instanceMatrix[3].xyz, normalize(instanceMatrix[2].xyz)) / 0.325; }',
    vNormal: 'if (aPart.x > 0.5 && aPart.x < 3.5 && abs(aPart.z) > 0.01) objectNormal = roll(objectNormal, spin(), vec3(0.0));',
    vMain: `vR = position; vNl = normal; vPt = aPart; if (aPart.x > 0.5 && aPart.x < 3.5 && abs(aPart.z) > 0.01) transformed = roll(transformed, spin(), vec3(0.0, ${WR}, aPart.z));`,
    fPars: `varying vec3 vR, vNl; varying vec3 vPt; float cR = 0.22, cM = 0.25; vec3 cE = vec3(0.0);
float bx(vec2 p, vec2 c, vec2 h, float r) { vec2 d = abs(p - c) - h + r; float s = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; return clamp(0.5 - s / (fwidth(s) + 1e-4), 0.0, 1.0); }
float ln(float d, float w) { float a = fwidth(d) + 1e-4; return clamp((w - abs(d)) / a + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / a); }`,
    fColor: /* glsl */`{
  float P = floor(vPt.x + 0.5), v = vPt.y; vec3 n = normalize(vNl), paint = diffuseColor.rgb; float ax = abs(vR.x), y = vR.y, z = vR.z; vec3 c = paint;
  if (P == 1.0) { c = vec3(0.022) * (0.8 + 0.5 * texture2D(uNoiseTex, vR.zy * 2.0).g); cR = 0.9; cM = 0.0; } else if (P == 2.0) { c = vec3(0.52, 0.53, 0.55); cR = 0.28; cM = 0.85; } else if (P == 3.0) { c = vec3(0.018); cR = 0.6; cM = 0.1; }
  else if (P == 5.0) { c = vec3(0.85, 0.76, 0.42); cE = vec3(1.0, 0.82, 0.40) * (0.10 + 2.6 * uNight); }
  else if (P == 0.0) {
    float side = smoothstep(0.45, 0.62, abs(n.x)); float dirt = texture2D(uNoiseTex, vec2(z * 0.35, y * 0.6)).g;
    ${name === 'taxi' ? 'c = mix(c, vec3(0.02), side * bx(vec2(z, y), vec2(-0.1, 0.80), vec2(1.55, 0.055), 0.0) * step(0.5, fract(z / 0.11 + step(0.80, y) * 0.5)));' : ''}
    c *= mix(1.0, 0.72 + 0.4 * dirt, smoothstep(0.62, 0.25, y) * 0.75); c = mix(c, vec3(0.025), smoothstep(0.285, 0.265, y)); if (y < 0.28) { cR = 0.8; cM = 0.0; }
    // Panel gaps and handles
    float gap = 0.0; ${K.seams.map((s) => `gap = max(gap, ln(z - ${f(s)} + (y - 0.6) * 0.05, 0.0065));`).join(' ')} gap *= side * step(0.30, y) * step(v, 0.02); gap = max(gap, side * ln(y - 0.335, 0.005) * step(${f(K.seams[K.seams.length - 1])}, z) * step(z, ${f(K.seams[0])}));
    gap = max(gap, (1.0 - side) * step(v, 0.01) * ln(ax - 0.70 + (z - 1.0) * 0.10, 0.006) * step(${f(K.gf[0] + 0.12)}, z) * step(z, ${f(z1 - 0.42)})); c = mix(c, vec3(0.012), gap * 0.9);
    ${K.seams.slice(1).map((s) => `{ float hd = side * bx(vec2(z, y), vec2(${f(s + 0.17)}, ${name === 'van' ? '0.98' : name === 'sport' ? '0.72' : '0.835'}), vec2(0.085, 0.013), 0.012); c = mix(c, paint * 0.45 + 0.25, hd); }`).join(' ')}
    // Wheel wells
    float wd = min(length(vec2(z - ${f(K.ax)}, y - ${WR})), length(vec2(z - ${f(K.rx)}, y - ${WR}))); float well = smoothstep(0.385, 0.375, wd) * step(0.30, abs(n.x) + step(y, 0.4)); if (well > 0.5 && y < 0.72 && abs(n.x) > 0.3) discard; c = mix(c, vec3(0.008), well); c *= 1.0 - 0.25 * side * smoothstep(0.43, 0.385, wd) * (1.0 - well); if (well > 0.5) { cR = 1.0; cM = 0.0; }
    // Glass, with body-coloured pillars left between the panes
    float gl = 0.0; if (v > 0.001) { float fz = mix(${f(K.gf[0])}, ${f(K.gf[1])}, v), rz = mix(${f(K.gr[0])}, ${f(K.gr[1])}, v), aa = fwidth(z) + 0.004; float vv = smoothstep(0.075, 0.10, v) * smoothstep(0.90, 0.875, v);
        float sg = smoothstep(rz - aa, rz + aa, z) * smoothstep(fz + aa, fz - aa, z) * vv; sg *= 1.0 - ln(z - ${f(K.pil[0])}, 0.036); float ws = smoothstep(0.065, 0.09, v) * smoothstep(0.985, 0.955, v) * smoothstep(${f(K.top + 0.02)} * mix(1.24, 1.0, v), ${f(K.top)} * mix(1.24, 1.0, v), ax) * step(0.22, abs(n.z)); ${name === 'van' ? 'ws *= step(0.0, z) + step(z, 0.0) * step(ax, 0.72) * step(0.30, v) * step(0.6, -n.z);' : ''} gl = mix(ws, sg, step(0.60, abs(n.x)));
        float rubber = max(vv * step(0.60, abs(n.x)) * smoothstep(rz - 0.05, rz - 0.02, z) * smoothstep(fz + 0.05, fz + 0.02, z), gl); c = mix(c, vec3(0.014), rubber * (1.0 - gl)); }
    if (gl > 0.0) { vec3 in0 = vec3(0.020, 0.023, 0.026) + vec3(0.05, 0.045, 0.04) * smoothstep(0.35, 0.10, v) * 0.6; c = mix(c, in0, gl); cR = mix(cR, 0.03, gl); cM = mix(cM, 0.0, gl); cE += vec3(0.30, 0.38, 0.46) * gl * 0.02 * (1.0 - uNight); }
    // Nose and tail
    if (z > ${f(z1 - 0.75)}) { float fr = step(0.02, n.z); float lamp = bx(vec2(ax, y), vec2(${f(K.lamp[2] + 0.17)}, ${f((K.lamp[0] + K.lamp[1]) / 2)}), vec2(0.20, ${f((K.lamp[1] - K.lamp[0]) / 2)}), 0.045) * fr; float gr = bx(vec2(vR.x, y), vec2(0.0, ${f(K.lamp[0] - 0.045)}), vec2(0.30, 0.070), 0.03) * fr, lowg = bx(vec2(vR.x, y), vec2(0.0, 0.345), vec2(0.52, 0.045), 0.03) * fr; c = mix(c, vec3(0.012) + 0.20 * step(0.72, fract(y * 34.0)), gr); c = mix(c, vec3(0.012), lowg);
      vec2 q = vec2(ax - ${f(K.lamp[2] + 0.17)}, y - ${f((K.lamp[0] + K.lamp[1]) / 2)}); float bulb = smoothstep(0.055, 0.035, length(q - vec2(0.04, 0.0))) + smoothstep(0.045, 0.03, length(q + vec2(0.08, 0.0))); c = mix(c, mix(vec3(0.16, 0.17, 0.18), vec3(0.9), clamp(bulb, 0.0, 1.0)), lamp); if (lamp > 0.4) { cR = 0.06; cM = 0.2; } cE += vec3(1.0, 0.90, 0.72) * lamp * (0.10 + bulb) * (0.10 + 9.0 * uNight);
      float pl = bx(vec2(vR.x, y), vec2(0.0, 0.445), vec2(0.17, 0.040), 0.008) * fr; c = mix(c, vec3(0.70), pl); }
    if (z < ${f(z0 + 0.55)}) { float bk = step(n.z, -0.02); float t = bx(vec2(ax, y), vec2(${f(K.tail[2] + (name === 'van' ? 0.12 : 0.20))}, ${f((K.tail[0] + K.tail[1]) / 2)}), vec2(${name === 'van' ? '0.075' : '0.22'}, ${f((K.tail[1] - K.tail[0]) / 2)}), 0.03) * bk; c = mix(c, vec3(0.30, 0.012, 0.010), t); if (t > 0.4) cR = 0.10; cE += vec3(1.0, 0.035, 0.02) * t * (0.05 + 3.4 * uNight); float pl = bx(vec2(vR.x, y), vec2(0.0, ${f(K.tail[0] - 0.09)}), vec2(0.17, 0.045), 0.008) * bk; c = mix(c, vec3(0.70), pl); float lid = ln(y - ${f(K.tail[0] - 0.19)}, 0.006) * bk; c = mix(c, vec3(0.015), lid); }
  }
  diffuseColor.rgb = c;
}`,
    fRough: 'roughnessFactor = cR; metalnessFactor = cM;', fEmissive: 'totalEmissiveRadiance += cE;',
  });
}
export const CAR_KINDS = ['sedan', 'sport', 'van', 'taxi'];
export const carModel = (name) => ({ geo: carGeo(name), far: carGeo(name, true), mat: carMat(name) });

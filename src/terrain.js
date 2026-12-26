// The island: height field, zones, chunked mesh and the ground shader (beach, meadow, rock, snow, streets).
import * as THREE from 'three';
import { fbm, ridged, vnoise, smooth, lerp, clamp } from './util.js';
import { U, WORLD, HALF, patch } from './lib.js';

export const RES = 1024;
const STEP = WORLD / RES;
const H = new Float32Array((RES + 1) * (RES + 1));

// City street grid
export const CITY = { x0: -950, z0: -1485, pitch: 110, nx: 17, nz: 27, road: 18, y: 5 };
CITY.x1 = CITY.x0 + CITY.nx * CITY.pitch; CITY.z1 = CITY.z0 + CITY.nz * CITY.pitch;
export const NEST = { x: 1610, z: -420 };
export const ISLE = { x: -2150, z: -1250 };
export const LEDGE = { x: 1984, z: -632, y: 712 };                    // Sol's shelf, facing the sunset

const bump = (x, z, cx, cz, r) => { const d = Math.hypot(x - cx, z - cz) / r; return d < 1 ? (1 - d * d) ** 2 : 0; };

function shape(x, z) {
  const inCity = smooth(260, 0, Math.max(CITY.z0 - z, z - CITY.z1, 0));
  const wob = (fbm(x / 620 + 9, z / 620, 4) - 0.5) * 900;
  const west = x - (-1062 + Math.sin(z / 700) * 26 + (1 - inCity) * (wob * 0.9 - 40));
  const edge = Math.min(west, 3650 - x + wob, z + 3500 + wob, 3500 - z + wob);
  let h = edge < 0 ? Math.max(-42, edge * 0.055) : edge < 80 ? edge * 0.045 : 3.6 + Math.min(edge - 80, 200) * 0.012;
  if (edge > 0) {
    const inland = smooth(0, 700, edge);
    h += inland * (1 - inCity * smooth(1150, 900, x)) * fbm(x / 420, z / 420, 5) * 62 * smooth(850, 1700, Math.max(x, Math.abs(z)));
    const mm = smooth(1150, 2450, x + (vnoise(x / 700, z / 700) - 0.5) * 700) * smooth(0, 1100, edge);
    if (mm > 0) h += mm * (ridged(x / 1500 + 2.2, z / 1500 + 5.1, 7) * 930 + fbm(x / 300, z / 300, 4) * 70);
    h += bump(x, z, 2650, -700, 1250) * 420;
    h += bump(x, z, 600, -2650, 900) * 190 * fbm(x / 260, z / 260, 4) * 1.6;
    h += bump(x, z, 500, 2600, 800) * 120 * fbm(x / 300, z / 300, 4) * 1.5;
  }
  // Nest crag, lighthouse island and the keys
  h = Math.max(h, lerp(-40, 330 + fbm(x / 60, z / 60, 4) * 26, smooth(165, 30, Math.hypot(x - NEST.x, z - NEST.z) + (vnoise(x / 22, z / 22) - 0.5) * 46)));
  h = Math.max(h, -40 + bump(x, z, ISLE.x, ISLE.z, 430) * 66 + fbm(x / 50, z / 50, 3) * 5);
  for (const [kx, kz, r, a] of [[-2000, 900, 330, 47], [-2350, 1450, 260, 46], [-1750, 1950, 380, 48], [-2700, 300, 230, 45], [-1900, -2500, 420, 60]])
    h = Math.max(h, -40 + bump(x + wob * 0.05, z, kx, kz, r) * a + (fbm(x / 60, z / 60, 3) - 0.5) * 5);
  { const d = Math.hypot(x - LEDGE.x, z - LEDGE.z); if (d < 34) h = lerp(h, LEDGE.y, smooth(33, 15, d)); }
  // Flat ground for the city
  const c = smooth(150, 10, Math.max(CITY.x0 + 30 - x, x - CITY.x1, CITY.z0 - z, z - CITY.z1));
  if (x > CITY.x0 - 6) h = lerp(h, CITY.y, c);
  return h;
}

export function buildHeights() {
  for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) H[j * (RES + 1) + i] = shape(i * STEP - HALF, j * STEP - HALF);
}

export function heightAt(x, z) {
  const fx = clamp((x + HALF) / STEP, 0, RES - 0.001), fz = clamp((z + HALF) / STEP, 0, RES - 0.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (RES + 1) + i;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + RES + 1] * (1 - u) + H[k + RES + 2] * u) * v;
}
export function normalAt(x, z, out = new THREE.Vector3()) {
  const e = STEP;
  return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
}
export const inCity = (x, z, pad = 0) => x > CITY.x0 - pad && x < CITY.x1 + pad && z > CITY.z0 - pad && z < CITY.z1 + pad;
export const forestAt = (x, z) => {
  const h = heightAt(x, z);
  if (h < 5 || h > 520 || inCity(x, z, 20)) return 0;
  return smooth(0.46, 0.62, fbm(x / 330 + 40, z / 330 + 7, 4)) * smooth(5, 14, h) * smooth(520, 400, h);
};

export function buildTerrain(scene, parks) {
  // Height (R) texture for shaders
  const hd = new Float32Array(RES * RES), zd = new Uint8Array(RES * RES * 4);
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const x = (i + 0.5) * STEP - HALF, z = (j + 0.5) * STEP - HALF, k = j * RES + i;
    hd[k] = heightAt(x, z);
    zd[k * 4] = inCity(x, z) ? 255 : 0;
    zd[k * 4 + 1] = forestAt(x, z) * 255;
    zd[k * 4 + 2] = parks(x, z) ? 255 : 0;
    zd[k * 4 + 3] = 255;
  }
  const ht = new THREE.DataTexture(new Uint16Array(hd.length), RES, RES, THREE.RedFormat, THREE.HalfFloatType);
  for (let i = 0; i < hd.length; i++) ht.image.data[i] = THREE.DataUtils.toHalfFloat(hd[i]);
  ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
  const zt = new THREE.DataTexture(zd, RES, RES, THREE.RGBAFormat);
  zt.magFilter = zt.minFilter = THREE.LinearFilter; zt.needsUpdate = true;
  U.uHeightTex.value = ht; U.uZoneTex.value = zt;

  const mat = groundMaterial();
  const N = 64, C = 16, size = WORLD / C, vp = N + 1;
  const indices = [1, 2, 4, 8].map((s) => {
    const a = [];
    for (let j = 0; j < N; j += s) for (let i = 0; i < N; i += s) {
      const p = j * vp + i, q = p + s, r = p + s * vp, t = r + s;
      a.push(p, r, q, q, r, t);
    }
    const base = vp * vp, rim = (k) => base + k;
    for (let i = 0; i < N; i += s) { // skirts hide the seams between detail levels
      const n = i + s;
      a.push(i, n, rim(i), n, rim(n), rim(i));
      const b0 = N * vp + i, b1 = N * vp + n; a.push(b0, rim(vp + i), b1, b1, rim(vp + i), rim(vp + n));
      const l0 = i * vp, l1 = n * vp; a.push(l0, rim(2 * vp + i), l1, l1, rim(2 * vp + i), rim(2 * vp + n));
      const r0 = i * vp + N, r1 = n * vp + N; a.push(r0, r1, rim(3 * vp + i), r1, rim(3 * vp + n), rim(3 * vp + i));
    }
    return new THREE.BufferAttribute(new Uint32Array(a), 1);
  });
  const chunks = [];
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
    const x0 = ci * size - HALF, z0 = cj * size - HALF, total = vp * vp + vp * 4;
    const pos = new Float32Array(total * 3), nor = new Int8Array(total * 4), n = new THREE.Vector3();
    let lo = 1e9, hi = -1e9;
    const put = (k, i, j, drop) => {
      const x = x0 + (i / N) * size, z = z0 + (j / N) * size, h = heightAt(x, z) - drop;
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; lo = Math.min(lo, h); hi = Math.max(hi, h);
      normalAt(x, z, n); nor[k * 4] = n.x * 127; nor[k * 4 + 1] = n.y * 127; nor[k * 4 + 2] = n.z * 127;
    };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) put(j * vp + i, i, j, 0);
    for (let i = 0; i <= N; i++) { const b = vp * vp; put(b + i, i, 0, 14); put(b + vp + i, i, N, 14); put(b + 2 * vp + i, 0, i, 14); put(b + 3 * vp + i, N, i, 14); }
    if (hi < -30) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setIndex(indices[2]);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, lo, z0), new THREE.Vector3(x0 + size, hi, z0 + size));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
    scene.add(m); chunks.push({ m, cx: x0 + size / 2, cz: z0 + size / 2, lod: -1 });
  }
  return {
    update(cam) {
      for (const c of chunks) {
        const d = Math.max(0, Math.hypot(cam.x - c.cx, cam.z - c.cz) - size * 0.7) + cam.y * 0.3;
        const lod = d < 700 ? 0 : d < 1700 ? 1 : d < 3200 ? 2 : 3;
        if (lod !== c.lod) { c.lod = lod; c.m.geometry.setIndex(indices[lod]); }
      }
    },
  };
}

function groundMaterial() {
  const f = (n) => n.toFixed(1);
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), {
    vPars: 'varying vec3 vW; varying vec3 vN;',
    vMain: 'vW = transformed; vN = objectNormal;',
    fPars: /* glsl */`
varying vec3 vW; varying vec3 vN; uniform vec3 uHorizon, uZenith;
float gRough = 0.95; vec3 gGlow = vec3(0.0); float gBump = 1.0; float gCity = 0.0;
vec3 tri(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  return texture2D(uNoiseTex, p.zy * s).rgb * w.x + texture2D(uNoiseTex, p.xz * s).rgb * w.y + texture2D(uNoiseTex, p.xy * s).rgb * w.z;
}
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// Broken rock: distance to the nearest crack, and a tone and tilt for the block you are on
vec4 blocks(vec2 p) { vec2 c = floor(p), f = p - c, id = vec2(0.0), mr = vec2(0.0); float d = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = h22(c + g), r = g + o * 0.86 + 0.07 - f; float q = dot(r, r); if (q < d) { d = q; mr = r; id = c + g; } }
  float e = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = floor(id - c) + vec2(float(i), float(j)), r = g + h22(c + g) * 0.86 + 0.07 - f; vec2 k = r - mr; if (dot(k, k) > 1e-4) e = min(e, dot(0.5 * (mr + r), normalize(k))); } return vec4(e, h22(id + 7.3), h22(id + 19.1).x); }
// Wind ripples: height of the sand, about a hand apart
float ripple(vec2 p) { float w = texture2D(uNoiseTex, p / 34.0).r * 26.0 + texture2D(uNoiseTex, p / 9.0).g * 5.0; float s = sin(p.x * 7.6 + p.y * 3.1 + w); return (s * 0.5 + 0.5) * (s * 0.5 + 0.5) * smoothstep(0.36, 0.62, texture2D(uNoiseTex, p / 61.0 + 0.3).g); }
vec4 gBlk = vec4(1.0, 0.5, 0.5, 0.5); float gRk = 0.0, gSand = 0.0;
float line(float d, float w) { float a = fwidth(d) + 1e-4; return clamp((w - abs(d)) / a + 0.5, 0.0, 1.0) * min(1.0, w * 2.0 / a); }
vec3 streets(vec3 base, vec3 w, float park, vec3 fine) {
  vec2 g = (w.xz - vec2(${f(CITY.x0)}, ${f(CITY.z0)})) / ${f(CITY.pitch)};
  vec2 cell = floor(g + 0.5);
  vec2 d = (g - cell) * ${f(CITY.pitch)};           // metres from nearest road centre line, per axis
  vec2 ad = abs(d);
  float hw = ${f(CITY.road / 2)};
  float road = min(ad.x, ad.y);
  float aa = fwidth(road) + 0.02;
  float onRoad = smoothstep(hw + aa, hw - aa, road);
  float walk = smoothstep(hw + 5.0 + aa, hw + 5.0 - aa, road) * (1.0 - onRoad);
  bool vert = ad.x < ad.y;                             // road running along z
  float across = vert ? d.x : d.y, along = vert ? d.y : d.x;
  float junction = smoothstep(hw + 0.6, hw, max(ad.x, ad.y));
  vec3 asphalt = vec3(0.078, 0.077, 0.078) * (0.80 + fine.g * 0.40) * (0.85 + 0.3 * fine.r); { float grit = texture2D(uNoiseTex, w.xz * 0.61).a, old = texture2D(uNoiseTex, w.xz / 23.0).r, tar = texture2D(uNoiseTex, w.xz / 7.3 + 0.21).g; asphalt *= 0.82 + 0.36 * grit; asphalt = mix(asphalt, asphalt * 0.62, smoothstep(0.58, 0.60, old)); asphalt *= 1.0 - 0.55 * (1.0 - smoothstep(0.004, 0.014, abs(tar - 0.5))) * smoothstep(0.40, 0.55, old) * clamp(1.4 - fwidth(w.x) * 6.0, 0.0, 1.0); }
  asphalt = mix(asphalt, asphalt * 0.6, line(abs(across) - 4.5, 1.1) * 0.35);
  float far = clamp(1.4 - fwidth(across) * 1.2, 0.0, 1.0);
  float marks = line(across - 0.22, 0.09) + line(across + 0.22, 0.09);
  vec3 paint = vec3(0.75, 0.48, 0.06) * marks;
  float dash = step(0.5, fract(along / 9.0));
  paint += vec3(0.62) * (line(abs(across) - 4.4, 0.08) * dash + line(abs(across) - 8.3, 0.07));
  float zebraZone = step(hw + 1.0, abs(along)) * step(abs(along), hw + 4.4);
  paint = mix(paint, vec3(0.66) * step(0.5, fract(across / 1.5)), zebraZone);
  asphalt = mix(asphalt, paint, clamp(max(paint.r, paint.g) * 1.5, 0.0, 0.9) * (1.0 - junction) * far);
  vec2 tile = abs(fract(w.xz / 1.6) - 0.5);
  float joint = smoothstep(0.47, 0.5, max(tile.x, tile.y)) * clamp(1.0 - fwidth(w.x) * 2.0, 0.0, 1.0);
  vec3 pave = vec3(0.36, 0.335, 0.31) * (0.8 + fine.g * 0.35) * (1.0 - joint * 0.35);
  pave *= mix(0.55, 1.0, smoothstep(0.0, 0.35, road - hw));
  vec3 lot = mix(vec3(0.24, 0.23, 0.22) * (0.75 + fine.r * 0.5), base, park);
  vec3 c = mix(lot, pave, walk); c = mix(c, asphalt, onRoad);
  gRough = mix(0.92, 0.84, onRoad); gBump = mix(0.035, park, (1.0 - onRoad) * (1.0 - walk));
  // Sodium street light pools, 27.5 m apart on both kerbs
  vec2 lp = vec2(abs(across) - (hw + 1.0), (fract(along / 27.5) - 0.5) * 27.5);
  float pool = exp(-dot(lp, lp) / 46.0) * (1.0 - junction * 0.3);
  gGlow = c * vec3(1.0, 0.62, 0.30) * pool * 3.4 * uNight * step(road, hw + 11.0);
  gGlow += c * vec3(0.9, 0.35, 0.7) * uNight * 0.22;
  return c;
}`,
    fColor: /* glsl */`
{
  vec3 N = normalize(vN);
  float dist = length(cameraPosition - vW);
  vec3 macro = texture2D(uNoiseTex, vW.xz / 900.0).rgb;
  vec3 mid = tri(vW, N, 1.0 / 46.0);
  vec3 fine = tri(vW, N, 1.0 / 7.0);
  vec4 zone = texture2D(uZoneTex, vW.xz / ${f(WORLD)} + 0.5);
  float slope = 1.0 - N.y;
  float dry = smoothstep(0.35, 0.65, macro.r * 0.6 + mid.r * 0.4); vec3 grass = mix(vec3(0.080, 0.120, 0.032), vec3(0.240, 0.205, 0.092), dry);
  grass = mix(grass, vec3(0.30, 0.245, 0.130), smoothstep(0.62, 0.78, mid.g * 0.6 + macro.g * 0.4) * 0.6); grass *= 0.70 + fine.g * 0.55;
  vec3 speck = texture2D(uNoiseTex, vW.xz / 2.3).rgb; grass *= 0.80 + 0.40 * mix(0.5, speck.g, clamp(1.6 - fwidth(vW.x) * 3.0, 0.0, 1.0));
  grass = mix(grass, vec3(0.052, 0.062, 0.022) * (0.7 + fine.r * 0.7), zone.g * 0.75);
  vec3 rock = mix(vec3(0.20, 0.165, 0.135), vec3(0.34, 0.29, 0.245), mid.g);
  { float side = clamp(slope * 2.4, 0.0, 1.0), warp = (mid.r - 0.5) * 16.0 + (macro.r - 0.5) * 70.0, yy = vW.y + warp + dot(vW.xz, vec2(0.11, 0.07));
    float bed = texture2D(uNoiseTex, vec2(yy / 61.0, 0.37)).r, thin = texture2D(uNoiseTex, vec2(yy / 13.0, 0.71)).g; vec2 ab = abs(N.xz) + 1e-3; ab = pow(ab, vec2(3.0)); ab /= ab.x + ab.y; float cw = (fine.g - 0.5) * 5.0;
    float crack = texture2D(uNoiseTex, vec2((vW.z + cw) / 47.0, yy / 83.0)).g * ab.x + texture2D(uNoiseTex, vec2((vW.x + cw) / 47.0, yy / 83.0)).g * ab.y, gully = texture2D(uNoiseTex, vec2(vW.z / 210.0, yy / 520.0)).r * ab.x + texture2D(uNoiseTex, vec2(vW.x / 210.0, yy / 520.0)).r * ab.y, chip = texture2D(uNoiseTex, vec2(vW.z / 13.0, yy / 7.0)).b * ab.x + texture2D(uNoiseTex, vec2(vW.x / 13.0, yy / 7.0)).b * ab.y, show = smoothstep(0.40, 0.62, macro.b * 0.5 + mid.g * 0.5);
    rock = mix(rock, mix(vec3(0.205, 0.150, 0.120), mix(vec3(0.40, 0.315, 0.245), vec3(0.30, 0.285, 0.275), smoothstep(0.4, 0.6, macro.g)), mix(0.5, smoothstep(0.30, 0.70, bed), 0.35 + 0.45 * show)), side * 0.8);
    rock *= mix(1.0, 0.76 + 0.36 * smoothstep(0.30, 0.62, thin), side * (0.30 + 0.6 * show)); rock *= mix(1.0, 0.58 + 0.52 * smoothstep(0.32, 0.54, crack), side * 0.7); rock *= mix(1.0, 0.62 + 0.66 * smoothstep(0.34, 0.62, gully), side * 0.8); rock *= mix(1.0, 0.95 + 0.09 * chip, side); rock *= 0.88 + 0.22 * fine.r;
    if (dist < 700.0 && slope > 0.12) { vec2 sp = ab.x > 0.5 ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y); sp = vec2(sp.x * 1.55 + sp.y * 0.45, sp.y * 0.50 - sp.x * 0.22) + (mid.rg - 0.5) * 7.0; float nk = smoothstep(700.0, 260.0, dist), nk2 = smoothstep(150.0, 40.0, dist); vec4 B = blocks(sp / 9.5); gBlk = B;
      rock *= mix(1.0, (0.78 + 0.42 * B.y) * (0.80 + 0.20 * smoothstep(0.0, 0.05, B.x + (fine.b - 0.5) * 0.05)), nk * 0.85);
      if (nk2 > 0.0) { vec4 D = blocks(sp / 2.3 + 11.0); rock *= mix(1.0, (0.84 + 0.32 * D.y) * (0.78 + 0.22 * smoothstep(0.0, 0.06, D.x)), nk2 * 0.8); gBlk.yz = mix(gBlk.yz, D.yz, nk2 * 0.45); } } }
  vec3 sand = mix(vec3(0.70, 0.545, 0.365), vec3(0.82, 0.675, 0.475), fine.g) * (0.88 + mid.r * 0.22); sand *= 0.93 + 0.10 * smoothstep(0.35, 0.65, texture2D(uNoiseTex, vW.xz / 3.1).g) * clamp(1.5 - fwidth(vW.x) * 2.0, 0.0, 1.0);
  float wet = smoothstep(0.75, 0.15, vW.y);
  sand *= 0.96 + 0.10 * (texture2D(uNoiseTex, vW.xz * 0.77).b - 0.5) * clamp(1.4 - fwidth(vW.x) * 5.0, 0.0, 1.0) * 4.0; float nearS = smoothstep(150.0, 25.0, dist); sand *= 1.0 - 0.07 * nearS * (1.0 - ripple(vW.xz)); 
  { vec2 sc = vW.xz * 1.35, si = floor(sc), sr = h22(si); float sd = length(fract(sc) - 0.2 - sr * 0.6); float peb = step(0.90, h22(si + 5.0).x) * smoothstep(0.07 + 0.05 * sr.y, 0.04, sd) * nearS; sand = mix(sand, mix(vec3(0.92, 0.86, 0.76), vec3(0.34, 0.25, 0.19), step(0.5, sr.x)), peb * 0.85); }
  float tide = smoothstep(0.42, 0.62, texture2D(uNoiseTex, vec2(vW.x / 5.0, vW.z / 31.0)).g) * smoothstep(0.30, 0.0, abs(vW.y - 1.25 - (fine.r - 0.5) * 0.7)); sand = mix(sand, vec3(0.16, 0.115, 0.055), tide * 0.62);
  sand *= mix(1.0, 0.45, wet);
  float rk = smoothstep(0.20, 0.36, slope + (mid.r - 0.5) * 0.22);
  vec3 c = mix(grass, rock, rk);
  float shore = vW.x < -935.0 && vW.x > -1200.0 ? 1.7 : 0.0;
  c = mix(c, sand, smoothstep(4.4 + shore, 3.0 + shore, vW.y + (mid.g - 0.5) * 1.8) * (1.0 - rk * 0.8));
  float snow = smoothstep(540.0, 700.0, vW.y + (macro.g - 0.5) * 240.0 + (mid.r - 0.5) * 90.0) * smoothstep(0.52, 0.28, slope);
  float dr = texture2D(uNoiseTex, vec2(vW.x * 0.050 + vW.z * 0.018, vW.z * 0.21 - vW.x * 0.03)).g, cr = texture2D(uNoiseTex, vW.xz * 0.9).b;
  c = mix(c, mix(vec3(0.42, 0.52, 0.68), vec3(0.74, 0.79, 0.86), smoothstep(0.32, 0.66, dr * 0.62 + mid.r * 0.38)) * (0.93 + 0.14 * cr), snow);
  gRough = mix(0.94, 0.55, max(snow * 0.7, wet * smoothstep(4.0, 1.0, vW.y)));
  gBump = mix(mix(0.10, 1.0, rk), 0.10 + snow * 0.16, max(snow, smoothstep(5.0 + shore, 3.6 + shore, vW.y)));
  gRk = rk * (1.0 - snow); gSand = smoothstep(4.4 + shore, 3.0 + shore, vW.y + (mid.g - 0.5) * 1.8) * (1.0 - wet) * (1.0 - rk) * (1.0 - zone.r);
  gGlow = c * (uHorizon * 0.36 + uZenith * 0.22) * (1.0 - rk) * (1.0 - zone.r) * smoothstep(4.0, 7.0, vW.y);
  gCity = zone.r;
  if (zone.r > 0.5) c = streets(grass * 1.15, vW, zone.b, texture2D(uNoiseTex, vW.xz / 5.0).rgb);
  diffuseColor.rgb = c;
}`,
    fRough: 'roughnessFactor = gRough;',
    fNormal: /* glsl */`
{
  float fade = exp(-length(vViewPosition) / 420.0);
  vec3 N = normalize(vN);
  vec2 e = vec2(0.35, 0.0);
  float s = 1.0 / 9.0;
  float b0 = tri(vW, N, s).g, l0 = tri(vW, N, 0.02).r; vec2 q = vec2(4.0, 0.0);
  float bx = tri(vW + e.xyy, N, s).g;
  float bz = tri(vW + e.yyx, N, s).g;
  float by = tri(vW + e.yxy, N, s).g;
  vec3 gr = vec3(bx - b0, by - b0, bz - b0) / 0.35 + vec3(tri(vW + q.xyy, N, 0.02).r - l0, tri(vW + q.yxy, N, 0.02).r - l0, tri(vW + q.yyx, N, 0.02).r - l0) * 0.95;
  gr -= N * dot(gr, N);
  N = normalize(N - gr * 0.62 * gBump * (0.25 + 0.75 * fade));
  float vd = length(vViewPosition);
  if (gRk > 0.05) { vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N + vec3(1e-3, 0.0, 0.0))), Bt = cross(N, T); float kb = gRk * smoothstep(700.0, 200.0, vd); N = normalize(N + (T * (gBlk.y - 0.5) + Bt * (gBlk.z - 0.42)) * 0.95 * kb); }
  if (gSand > 0.05 && vd < 160.0) { float r0 = ripple(vW.xz), ks = gSand * smoothstep(160.0, 20.0, vd) * 0.026; N = normalize(N - vec3(ripple(vW.xz + vec2(0.07, 0.0)) - r0, 0.0, ripple(vW.xz + vec2(0.0, 0.07)) - r0) / 0.07 * ks); }
  normal = normalize((viewMatrix * vec4(N, 0.0)).xyz);
}`,
    fEmissive: 'totalEmissiveRadiance += gGlow;',
  });
}

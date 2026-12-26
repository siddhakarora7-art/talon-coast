// People: one sculpted body, bent on the graphics card. Hips, knees, ankles, shoulders and elbows follow a real gait and the feet stay planted.
import * as THREE from 'three';
import { patch, depthMat } from './lib.js';

const TAU = Math.PI * 2, HIP = 0.92, KNEE = 0.50, ANK = 0.085, SH = 1.405, ELB = 1.125, L1 = HIP - KNEE, L2 = KNEE - ANK;
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Limb: 0 torso, 1 and 2 legs, 3 and 4 arms, 5 head, 6 skirt.  Mask: 0 shoe, 1 shirt, 2 skin, 3 trousers, 4 hair, 5 long hair, 6 bun, 7 sleeve, 8 skirt, 9 dark, 10 lips, 11 eye white */
function bodyGeo(low = false) {
  const pos = [], limb = [], mask = [], idx = [];
  // Stack of rings from the bottom up. Each ring: y, half width, half depth, centre z, centre x, squareness
  const loft = (rings, L, M, seg = 12, arc = null) => { if (low) { seg = Math.max(5, Math.round(seg * 0.42)); rings = rings.filter((_, i) => i % 2 === 0 || i === rings.length - 1); }
    const b = pos.length / 3, n = arc ? seg + 1 : seg;
    for (const [y, rx, rz, cz = 0, cx = 0, sq = 1] of rings) for (let i = 0; i < n; i++) { const a = arc ? arc[0] + (arc[1] - arc[0]) * (i / seg) : (i / seg) * TAU, s = Math.sin(a), c = Math.cos(a), p = (v) => Math.sign(v) * Math.abs(v) ** sq; pos.push(cx + p(s) * rx, y, cz + p(c) * rz); limb.push(L); mask.push(M); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const i2 = arc ? i + 1 : (i + 1) % seg, a = b + j * n + i, c = b + j * n + i2, d = a + n, e = c + n; idx.push(a, c, d, c, e, d); }
  };
  const blob = (rx, ry, rz, x, y, z, L, M, w = 10, h = 8, fix = null) => { if (low) { if (rx < 0.024) return; w = 6; h = 4; } const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position, b = pos.length / 3; for (let i = 0; i < p.count; i++) { const v = [p.getX(i) * rx, p.getY(i) * ry, p.getZ(i) * rz]; fix?.(v); pos.push(v[0] + x, v[1] + y, v[2] + z); limb.push(L); mask.push(M); } for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + b); };
  // Torso in a loose shirt, with a hem that hangs over the waistband
  loft([[0.885, 0.160, 0.112, -0.004, 0, 0.86], [0.90, 0.166, 0.120, -0.004, 0, 0.86], [0.98, 0.156, 0.112, 0, 0, 0.88], [1.07, 0.144, 0.102, 0.004, 0, 0.9], [1.17, 0.152, 0.106, 0.004, 0, 0.9], [1.27, 0.165, 0.114, 0.004, 0, 0.88], [1.35, 0.172, 0.113, 0, 0, 0.86], [1.41, 0.168, 0.098, -0.006, 0, 0.88], [1.445, 0.134, 0.082, -0.012], [1.468, 0.096, 0.070, -0.012], [1.480, 0.064, 0.060, -0.008]], 0, 1, 18);
  loft([[0.80, 0.030, 0.050, 0], [0.82, 0.110, 0.090, -0.004, 0, 0.9], [0.86, 0.152, 0.106, -0.006, 0, 0.88], [0.94, 0.153, 0.106, -0.004, 0, 0.88], [1.0, 0.145, 0.100]], 0, 3, 16);
  loft([[1.43, 0.066, 0.058, -0.010], [1.49, 0.052, 0.052, -0.004], [1.53, 0.049, 0.052, 0.002], [1.575, 0.050, 0.058, 0.006], [1.60, 0.046, 0.058, 0.006]], 5, 2, 12);
  // Head: chin, jaw, cheekbones, brow, crown
  loft([[1.556, 0.012, 0.016, 0.060], [1.562, 0.030, 0.036, 0.050], [1.580, 0.045, 0.062, 0.030, 0, 0.94], [1.605, 0.057, 0.078, 0.016, 0, 0.94], [1.635, 0.064, 0.088, 0.008, 0, 0.95], [1.665, 0.069, 0.093, 0.004], [1.695, 0.071, 0.094, 0.001], [1.725, 0.072, 0.096, -0.002], [1.755, 0.071, 0.095, -0.005], [1.785, 0.066, 0.087, -0.008], [1.810, 0.054, 0.070, -0.010], [1.828, 0.034, 0.044, -0.012], [1.836, 0.006, 0.008, -0.012]], 5, 2, 18);
  blob(0.0115, 0.024, 0.017, 0, 1.672, 0.098, 5, 2, 8, 6, (v) => { if (v[1] > 0) v[2] *= 0.45; else v[0] *= 1.25; });
  blob(0.022, 0.0065, 0.008, 0, 1.628, 0.0935, 5, 10, 8, 5);
  for (const s of [-1, 1]) {
    blob(0.012, 0.0070, 0.007, s * 0.0275, 1.698, 0.0860, 5, 11, 8, 6); blob(0.0058, 0.0062, 0.005, s * 0.0275, 1.698, 0.0905, 5, 9, 6, 5); blob(0.017, 0.0032, 0.006, s * 0.028, 1.7165, 0.0885, 5, 9, 6, 4);
    blob(0.008, 0.021, 0.013, s * 0.072, 1.688, -0.002, 5, 2, 6, 6);
    // Legs: bare underneath, trousers over the top. The hem is pulled up on the card for shorts
    const x = s * 0.086, L = s < 0 ? 1 : 2;
    loft([[0.07, 0.030, 0.034, -0.012, x], [0.12, 0.032, 0.037, -0.012, x], [0.20, 0.040, 0.046, -0.014, x], [0.30, 0.050, 0.058, -0.016, x], [0.38, 0.051, 0.058, -0.012, x], [0.45, 0.048, 0.052, 0, x], [0.50, 0.051, 0.055, 0.004, x], [0.56, 0.055, 0.059, 0.002, x], [0.68, 0.066, 0.071, 0, x], [0.80, 0.075, 0.083, -0.002, x], [0.88, 0.074, 0.086, -0.004, x]], L, 2, 12);
    loft([[0.075, 0.058, 0.066, -0.006, x], [0.13, 0.056, 0.064, -0.008, x], [0.24, 0.058, 0.066, -0.010, x], [0.36, 0.061, 0.069, -0.010, x], [0.44, 0.062, 0.067, -0.004, x], [0.50, 0.064, 0.069, 0.002, x], [0.56, 0.068, 0.073, 0.002, x], [0.68, 0.076, 0.083, 0, x], [0.80, 0.083, 0.094, -0.002, x], [0.88, 0.080, 0.096, -0.004, x], [0.95, 0.060, 0.080, -0.004, x]], L, 3, 14);
    blob(0.043, 0.050, 0.128, x, 0.044, 0.044, L, 0, 12, 8, (v) => { if (v[1] < -0.020) v[1] = -0.036; if (v[2] > 0.05) v[1] *= 0.72; v[0] *= 1 + Math.max(0, v[2]) * 0.9; });
    // Arms: a sleeve over a tapered arm, a relaxed hand with a thumb
    const A = s < 0 ? 3 : 4, ax = (y) => s * (0.186 + (SH - y) * 0.075);
    loft([[0.862, 0.019, 0.024, 0.012], [0.90, 0.023, 0.026, 0.010], [0.98, 0.031, 0.034, 0.006], [1.06, 0.037, 0.039, 0], [1.12, 0.034, 0.037, -0.004], [1.18, 0.038, 0.041, -0.002], [1.28, 0.044, 0.049, 0], [1.36, 0.046, 0.052, 0], [1.41, 0.040, 0.046, -0.002]].map(([y, a, b, z]) => [y, a, b, z, ax(y)]), A, 2, 10);
    loft([[0.89, 0.031, 0.034, 0.010], [0.99, 0.040, 0.043, 0.006], [1.08, 0.046, 0.048, 0], [1.14, 0.046, 0.049, -0.002], [1.21, 0.053, 0.056, 0], [1.30, 0.056, 0.062, 0], [1.37, 0.057, 0.064, -0.002], [1.42, 0.049, 0.056, -0.006], [1.45, 0.024, 0.034, -0.010]].map(([y, a, b, z]) => [y, a, b, z, ax(y)]), A, 7, 12);
    blob(0.017, 0.046, 0.034, ax(0.83), 0.828, 0.016, A, 2, 8, 6); blob(0.014, 0.040, 0.028, ax(0.77) - s * 0.006, 0.772, 0.026, A, 2, 8, 6); blob(0.010, 0.028, 0.011, ax(0.83) - s * 0.010, 0.822, 0.048, A, 2, 6, 5, (v) => { v[2] -= v[1] * 0.35; });
  }
  // Hair: a cap that leaves the face open, a long fall, a bun
  loft([[1.600, 0.056, 0.066, -0.026], [1.640, 0.070, 0.086, -0.012], [1.690, 0.079, 0.096, -0.006], [1.735, 0.081, 0.100, -0.006]], 5, 4, 14, [TAU * 0.215, TAU * 0.785]);
  loft([[1.728, 0.080, 0.100, -0.007], [1.755, 0.081, 0.104, -0.007], [1.785, 0.077, 0.099, -0.009], [1.815, 0.065, 0.083, -0.012], [1.840, 0.044, 0.056, -0.014], [1.855, 0.008, 0.010, -0.014]], 5, 4, 18);
  loft([[1.33, 0.050, 0.016, -0.098], [1.40, 0.072, 0.030, -0.088], [1.48, 0.082, 0.052, -0.062], [1.56, 0.084, 0.072, -0.036], [1.64, 0.084, 0.090, -0.016], [1.72, 0.083, 0.100, -0.008]], 5, 5, 14, [TAU * 0.20, TAU * 0.80]);
  blob(0.042, 0.040, 0.040, 0, 1.782, -0.118, 5, 6, 10, 8);
  loft([[0.46, 0.225, 0.205, 0], [0.60, 0.205, 0.180, 0], [0.76, 0.182, 0.146, 0], [0.90, 0.166, 0.122, -0.002], [1.02, 0.148, 0.106, 0]], 6, 8, 20);
  for (let i = 0; i < limb.length; i++) if (limb[i] === 5) pos[i * 3 + 1] -= 0.042 * clamp((pos[i * 3 + 1] - 1.40) / 0.14);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const B = new Float32Array(limb.length * 2); limb.forEach((l, i) => { B[i * 2] = l; B[i * 2 + 1] = mask[i]; }); g.setAttribute('aBone', new THREE.BufferAttribute(B, 2)); return g;
}

// aAnim: gait phase, effort 0..1, run 0..1, hold (1 in front, 2 hanging).  aPose: head yaw, head pitch, arms over head, own clock
const SKIN = /* glsl */`
attribute vec2 aBone; attribute vec4 aAnim, aPose, aShirt, aPants, aHair;
void fwd(inout vec3 p, inout vec3 n, vec3 o, float a) { float c = cos(a), s = sin(a); p -= o; p.yz = vec2(p.y * c + p.z * s, -p.y * s + p.z * c); n.yz = vec2(n.y * c + n.z * s, -n.y * s + n.z * c); p += o; }
void out2(inout vec3 p, inout vec3 n, vec3 o, float a) { float c = cos(a), s = sin(a); p -= o; p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); p += o; }
void turn(inout vec3 p, inout vec3 n, float a) { float c = cos(a), s = sin(a); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c); }
// hip, knee, world pitch of the foot, height of the lowest point of the shoe
vec4 gait(float ph, float amp, float run) {
  float s = sin(ph), sw = pow(max(cos(ph + 0.35), 0.0), 1.35);
  float hip = amp * (mix(0.40, 0.74, run) * s + mix(0.05, 0.24, run)), knee = 0.05 + amp * (mix(0.98, 1.70, run) * sw + mix(0.10, 0.42, run) * max(s, 0.0));
  float ft = amp * (0.30 * pow(max(s, 0.0), 3.0) * (1.0 - run * 0.7) - mix(0.62, 0.95, run) * pow(max(-sin(ph - 0.30), 0.0), 2.0));
  float y = ${HIP} - ${L1.toFixed(4)} * cos(hip) - ${L2.toFixed(4)} * cos(hip - knee); return vec4(hip, knee, ft, y - 0.080 * cos(ft) + min(-0.075 * sin(ft), 0.165 * sin(ft)));
}
void pose(inout vec3 p, inout vec3 n) {
  float L = aBone.x, M = aBone.y, ph = aAnim.x, amp = aAnim.y, run = aAnim.z, hold = aAnim.w, clk = uTime + aPose.w * 40.0, style = aHair.w, fit = mod(aPants.w, 10.0), slim = max(step(1.5, fit), step(0.5, style) * step(style, 2.5));
  if (M == 3.0 && L > 0.5) p.y = max(p.y, fit > 1.5 ? 0.80 : fit > 0.5 ? 0.0 : 0.53); if (M == 7.0) p.y = max(p.y, aPants.w > 9.5 ? 0.0 : 1.20);
  if ((M == 8.0 && fit < 1.5) || (M == 4.0 && style > 2.5) || (M == 5.0 && abs(style - 1.0) > 0.4) || (M == 6.0 && abs(style - 2.0) > 0.4)) { p = vec3(0.0, 1.2, 0.0); L = 0.0; }
  if (L < 0.5) { float w = smoothstep(1.12, 1.38, p.y); p.x *= 1.0 - 0.13 * slim * w; p.x *= 1.0 - 0.07 * slim * smoothstep(0.14, 0.0, abs(p.y - 1.07)); }
  vec4 gl = gait(ph, amp, run), gr = gait(ph + 3.14159, amp, run); float idle = 1.0 - min(amp * 3.0, 1.0), sway = sin(clk * 0.55) * idle;
  if (L > 0.5 && L < 2.5) {
    vec4 g = L < 1.5 ? gl : gr; float sx = L < 1.5 ? -1.0 : 1.0, bend = max(0.0, sway * sx) * 0.22; vec3 o = vec3(sx * 0.086, 0.0, 0.0);
    float y0 = p.y; fwd(p, n, vec3(o.x, ${ANK}, -0.012), (g.z - g.x + g.y) * smoothstep(0.125, 0.075, y0)); fwd(p, n, vec3(o.x, ${KNEE}, 0.0), -(g.y + bend) * smoothstep(${KNEE + 0.07}, ${KNEE - 0.07}, y0)); fwd(p, n, vec3(o.x, ${HIP}, 0.0), (g.x + bend * 0.5) * smoothstep(${HIP + 0.05}, ${HIP - 0.09}, y0));
  } else if (L > 5.5) { float k = smoothstep(0.98, 0.50, p.y), a = mix(gl.x, gr.x, smoothstep(-0.12, 0.12, p.x)); fwd(p, n, vec3(0.0, ${HIP}, 0.0), a * k * 0.85); p.xz *= 1.0 + 0.05 * k * sin(clk * 1.7 + p.x * 9.0 + ph); }
  else if (L > 2.5 && L < 4.5) {
    float sx = L < 3.5 ? -1.0 : 1.0, s = sin(ph) * sx, y0 = p.y, front = L > 3.5 ? step(0.5, hold) * step(hold, 1.5) : 0.0, hang = L > 3.5 ? step(1.5, hold) : 0.0; p.x -= sx * 0.020 * slim;
    float sh = amp * mix(0.36, 0.72, run) * s + 0.04 + sin(clk * 0.8 + sx) * 0.03 * idle, el = mix(0.22 + 0.14 * amp * max(s, 0.0), 1.62, run);
    sh = mix(sh, 0.55 + 0.05 * s * amp, front * (1.0 - run * 0.4)); el = mix(el, 1.25, front); sh = mix(sh, sh * 0.35, hang * (1.0 - run)); el = mix(el, 0.12, hang * (1.0 - run)); float ov = aPose.z; sh = mix(sh, 2.45 + 0.10 * s, ov); el = mix(el, 1.75, ov);
    fwd(p, n, vec3(p.x, ${ELB}, 0.0), el * smoothstep(${ELB + 0.06}, ${ELB - 0.06}, y0)); out2(p, n, vec3(sx * 0.17, ${SH}, 0.0), sx * (0.05 + 0.10 * run - 0.25 * ov)); fwd(p, n, vec3(0.0, ${SH}, 0.0), sh);
  } else if (L > 4.5 && L < 5.5) { float k = smoothstep(1.44, 1.54, p.y); if (M == 5.0) k = smoothstep(1.38, 1.58, p.y); vec3 o = vec3(0.0, 1.51, -0.005); fwd(p, n, o, aPose.y * k); turn(p, n, aPose.x * k); }
  float up = L > 2.5 && L < 5.5 ? 1.0 : L < 0.5 ? smoothstep(0.86, 1.10, p.y) : 0.0; if (L < 0.5) p.z += n.z * 0.006 * sin(clk * 1.6) * smoothstep(1.1, 1.3, p.y);
  turn(p, n, -0.20 * amp * sin(ph) * (L > 0.5 && L < 2.5 ? -0.25 : up)); fwd(p, n, vec3(0.0, ${HIP}, 0.0), -(0.045 * amp + 0.20 * run) * up); out2(p, n, vec3(0.0, ${HIP}, 0.0), sway * 0.035 * up);
  float s2 = sin(ph); p.y += -min(gl.w, gr.w) * (1.0 - idle * 0.4) + 0.085 * run * amp * s2 * s2; p.x += (cos(ph) * 0.018 * amp + sway * 0.03) * smoothstep(0.1, 0.8, p.y);
}`;

// The same gait in plain numbers, so what they hold stays in the hand
function gait(ph, amp, run) { const s = Math.sin(ph), sw = Math.max(Math.cos(ph + 0.35), 0) ** 1.35, hip = amp * (mix(0.40, 0.74, run) * s + mix(0.05, 0.24, run)), knee = 0.05 + amp * (mix(0.98, 1.70, run) * sw + mix(0.10, 0.42, run) * Math.max(s, 0)), ft = amp * (0.30 * Math.max(s, 0) ** 3 * (1 - run * 0.7) - mix(0.62, 0.95, run) * Math.max(-Math.sin(ph - 0.30), 0) ** 2); return HIP - L1 * Math.cos(hip) - L2 * Math.cos(hip - knee) - 0.080 * Math.cos(ft) + Math.min(-0.075 * Math.sin(ft), 0.165 * Math.sin(ft)); }
/** Offset of the right hand (or the top of the head) from the feet: { x, y, z } in the person's own frame */
export function anchor(ph, amp, run, hold, over, head, out) {
  const idle = 1 - Math.min(amp * 3, 1), s = Math.sin(ph); let x = 0.235, y, z;
  if (head) { y = 1.765; z = -0.012; x = 0; } else {
    const front = hold === 1 ? 1 : 0, hang = hold === 2 ? 1 : 0; let sh = amp * mix(0.36, 0.72, run) * s + 0.04, el = mix(0.22 + 0.14 * amp * Math.max(s, 0), 1.62, run); sh = mix(sh, 0.55 + 0.05 * s * amp, front * (1 - run * 0.4)); el = mix(el, 1.25, front); sh = mix(sh, sh * 0.35, hang * (1 - run)); el = mix(el, 0.12, hang * (1 - run)); sh = mix(sh, 2.45 + 0.10 * s, over); el = mix(el, 1.75, over);
    y = SH - 0.28 * Math.cos(sh) - 0.33 * Math.cos(sh + el); z = 0.28 * Math.sin(sh) + 0.33 * Math.sin(sh + el);
  }
  const l = 0.045 * amp + 0.20 * run, dy = y - HIP, c = Math.cos(l), q = Math.sin(l); out.y = HIP + dy * c - z * q; out.z = dy * q + z * c; out.x = x + Math.cos(ph) * 0.018 * amp;
  out.y += -Math.min(gait(ph, amp, run), gait(ph + Math.PI, amp, run)) * (1 - idle * 0.4) + 0.085 * run * amp * s * s; return out;
}
/** How fast the gait turns over for a given speed, so shoes do not slide */
export const cadence = (v, run) => (Math.PI * v) / mix(2 * 0.835 * Math.sin(0.40), 2.15, run);

const HAIR = [0x17100c, 0x2a1a10, 0x3c2414, 0x5a3820, 0x8a6236, 0xb08a4c, 0x6e6a66, 0x20140e], CLOTH = [0xe9e5dc, 0xd9d2c2, 0x2b3444, 0x47586b, 0x7d8f86, 0xb5533c, 0xc98b4a, 0x5d7a94, 0x8f3f46, 0xd6b25e, 0x3f5a48, 0xa9b7c4, 0x1f2226, 0xc77f8a, 0x6f5d86, 0x4f8f96], LEG = [0x2a3342, 0x3b4a60, 0x54606c, 0xb09a78, 0x8c7a5e, 0x1e2023, 0x6b6f58, 0xc9bda4];

export class People {
  constructor(scene, n, rnd) {
    // One record per person here; flush() deals them out to a detailed body up close and a simple one further off
    this.n = n; this.keys = ['aAnim', 'aPose', 'aShirt', 'aPants', 'aHair']; const at = () => new THREE.BufferAttribute(new Float32Array(n * 4), 4); this.anim = at(); this.pose = at(); this.shirt = at(); this.pants = at(); this.hair = at(); this.mat = new Float32Array(n * 16); this.mesh = { count: n, setMatrixAt: (i, m) => m.toArray(this.mat, i * 16) };
    const pick = (l) => l[Math.floor(rnd() * l.length)], c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const fem = rnd() < 0.5, tone = rnd() ** 1.35, fit = fem && rnd() < 0.42 ? 2 : rnd() < 0.52 ? 0 : 1, long = rnd() < 0.16 ? 10 : 0, style = fem ? (rnd() < 0.66 ? 1 : 2) : rnd() < 0.10 ? 3 : 0;
      c.set(pick(CLOTH)).multiplyScalar(0.85 + rnd() * 0.2); this.shirt.setXYZW(i, c.r, c.g, c.b, tone); c.set(fit === 2 ? pick(CLOTH) : pick(LEG)); this.pants.setXYZW(i, c.r, c.g, c.b, fit + long); c.set(pick(tone > 0.45 ? [HAIR[0], HAIR[7], HAIR[1]] : HAIR)); this.hair.setXYZW(i, c.r, c.g, c.b, style); this.pose.setW(i, rnd());
    }
    const v = { vPars: SKIN };
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.8 }), {
      vPars: `${SKIN}\nvarying vec4 vShirt, vPants, vHair; varying float vMask; varying vec3 vRest; vec3 gP;`, vNormal: 'gP = position; pose(gP, objectNormal);', vMain: 'transformed = gP; vShirt = aShirt; vPants = aPants; vHair = aHair; vMask = aBone.y; vRest = position;',
      fPars: 'varying vec4 vShirt, vPants, vHair; varying float vMask; varying vec3 vRest; float gR = 0.85;',
      fColor: /* glsl */`{ float m = floor(vMask + 0.5), seed = fract(dot(vShirt.rgb, vec3(12.9, 78.2, 37.7)) * 3.1); vec2 q = vec2(atan(vRest.x, vRest.z) * 0.16, vRest.y); float fold = texture2D(uNoiseTex, q * vec2(1.1, 0.8) + seed).r, weave = texture2D(uNoiseTex, q * 7.0).g;
        vec3 skin = mix(mix(vec3(0.62, 0.385, 0.265), vec3(0.40, 0.215, 0.125), smoothstep(0.0, 0.5, vShirt.a)), vec3(0.085, 0.043, 0.026), smoothstep(0.45, 1.0, vShirt.a)); vec3 shirt = vShirt.rgb;
        if (seed > 0.72) shirt = mix(shirt, vec3(0.82, 0.80, 0.75), step(0.5, fract(vRest.y * 13.0)) * 0.85); else if (seed < 0.12) shirt = mix(shirt, shirt * 0.45, step(0.62, texture2D(uNoiseTex, q * 1.9 + 0.3).b));
        vec3 c = m == 0.0 ? mix(vec3(0.72, 0.70, 0.66), vec3(0.06), step(0.55, fract(seed * 7.0))) : m == 1.0 || m == 7.0 ? shirt : m == 3.0 ? vPants.rgb : m == 8.0 ? vPants.rgb : m == 9.0 ? vHair.rgb * 0.35 : m == 10.0 ? mix(skin, vec3(0.42, 0.13, 0.12), 0.45) : m == 11.0 ? vec3(0.74, 0.71, 0.67) : m > 3.5 && m < 6.5 ? vHair.rgb : skin;
        bool cloth = m == 1.0 || m == 7.0 || m == 3.0 || m == 8.0; if (cloth) c *= (0.72 + 0.56 * smoothstep(0.30, 0.70, fold)) * (0.92 + 0.16 * weave); if (m > 3.5 && m < 6.5) { c *= 0.55 + 0.9 * texture2D(uNoiseTex, vec2(atan(vRest.x, vRest.z) * 3.0, vRest.y * 0.7)).g; gR = 0.42; }
        if (m == 2.0) { c *= 0.90 + 0.18 * fold; c = mix(c, c * vec3(1.16, 0.90, 0.86), smoothstep(0.035, 0.0, abs(vRest.y - 1.623)) * step(1.46, vRest.y)); c *= mix(1.0, 0.62, smoothstep(1.535, 1.495, vRest.y) * step(1.40, vRest.y)); gR = 0.52; } if (m == 9.0) gR = 0.2;
        diffuseColor.rgb = c; }`,
      fRough: 'roughnessFactor = gR;',
      fEmissive: '{ float rimS = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0); if (vMask > 1.5 && vMask < 2.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.30, 0.10, 0.06) * rimS * (1.0 - uNight); }',
    });
    const dep = depthMat({ ...v, vMain: '{ vec3 zn = vec3(0.0, 1.0, 0.0); pose(transformed, zn); }' }); this.lods = [false, true].map((low) => { const g = bodyGeo(low); for (const k of this.keys) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(g, mat, n); m.customDepthMaterial = dep; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; scene.add(m); return m; });
  }
  flush(cam) {
    const src = [this.anim, this.pose, this.shirt, this.pants, this.hair], M = this.mat, k = [0, 0];
    for (let i = 0; i < this.n; i++) { const b = i * 16; if (Math.abs(M[b + 5]) < 0.01 || M[b + 13] < -50) continue; const d = Math.hypot(M[b + 12] - cam.x, M[b + 13] - cam.y, M[b + 14] - cam.z), q = d < 38 ? 0 : 1, L = this.lods[q], j = k[q]++; for (let e = 0; e < 16; e++) L.instanceMatrix.array[j * 16 + e] = M[b + e]; src.forEach((s, a) => { const t = L.geometry.attributes[this.keys[a]].array; for (let e = 0; e < 4; e++) t[j * 4 + e] = s.array[i * 4 + e]; }); }
    this.lods.forEach((L, q) => { L.count = k[q]; L.instanceMatrix.needsUpdate = true; for (const a of this.keys) L.geometry.attributes[a].needsUpdate = true; });
  }
}

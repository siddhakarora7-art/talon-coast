// The eagle. Forward is +Z, up is +Y. Each wing is a shoulder/elbow/wrist chain solved every frame;
// flight feathers, coverts and tail are separate blades that fan, fold, twist and bend with air load.
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, damp, Spring, TAU } from './util.js';
import { patch, depthMat } from './lib.js';

const D = Math.PI / 180, V3 = THREE.Vector3;
// A little sky fill and rim light so the lead always reads, day or night
const HERO_P = 'uniform vec3 uZenith, uHorizon; uniform float uStorm;', HERO = 'float hr = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0); vec3 hf = mix(uHorizon, uZenith, 0.5) + vec3(0.42, 0.40, 0.56) * uNight + vec3(0.34, 0.38, 0.44) * uStorm; totalEmissiveRadiance += diffuseColor.rgb * hf * 0.80 + hf * hr * 0.035;';
export const SKINS = {
  bald: { name: 'Bald eagle', price: 0, body: 0x5c3a22, wing: 0x46301f, fringe: 0x9c7450, head: 0xe9e3d7, tail: 0xe6dfd2, beak: 0xf5b21c, feet: 0xf0b020, eye: 0xf7d774 },
  golden: { name: 'Golden eagle', price: 1500, body: 0x4a2c14, wing: 0x38220f, fringe: 0xc28a3c, head: 0xb8772c, tail: 0x5a3c20, beak: 0x4a4440, feet: 0xe8b83a, eye: 0xd98a2b },
  harpy: { name: 'Harpy eagle', price: 3500, body: 0xd9dadb, wing: 0x33373d, fringe: 0x9aa0a8, head: 0x9da2a8, tail: 0x3b4047, beak: 0x2b2c30, feet: 0xd8c04a, eye: 0xb8c4cc },
  flamingo: { name: 'Flamingo job', price: 6000, body: 0xf0709a, wing: 0x2a2030, fringe: 0xff9cc0, head: 0xffd3e0, tail: 0xff86ae, beak: 0x241a20, feet: 0xff7aa6, eye: 0x4fe0d4 },
  river: { hidden: true, name: 'River', body: 0x2f2724, wing: 0x261f1c, fringe: 0x6b5648, head: 0x40352f, tail: 0xf6f1e6, beak: 0xff9414, feet: 0xffa51f, eye: 0xffe28c, shoulder: 0xfaf5ea, thigh: 0xf2ece0 },
  sol: { hidden: true, name: 'Sol', body: 0x4d3119, wing: 0x3a2716, fringe: 0xb98f52, head: 0xb98544, tail: 0x553a22, beak: 0x3b342f, feet: 0xf2c43c, eye: 0xe8901f },
  juno: { hidden: true, name: 'Juno', body: 0xeae8e4, back: 0x2f343c, wing: 0x2a2e36, fringe: 0x98a0aa, head: 0xb4b8be, tail: 0x343a42, band: 0x1f2227, beak: 0x23242a, feet: 0xe6cc50, eye: 0xe2b850, crest: 0x4a4f58 },
};

// Body profile: z, y, half-width, half-height
const RINGS = [[-0.50, 0.030, 0.012, 0.010], [-0.44, 0.026, 0.040, 0.030], [-0.34, 0.016, 0.076, 0.058], [-0.20, 0.000, 0.112, 0.094], [-0.04, -0.012, 0.137, 0.126], [0.10, -0.012, 0.144, 0.138], [0.22, 0.000, 0.130, 0.128], [0.31, 0.022, 0.104, 0.106], [0.39, 0.046, 0.082, 0.086], [0.46, 0.064, 0.071, 0.076], [0.52, 0.076, 0.068, 0.073], [0.58, 0.082, 0.064, 0.067], [0.64, 0.080, 0.053, 0.055], [0.685, 0.073, 0.038, 0.041], [0.71, 0.068, 0.022, 0.026]];
// Shorten the neck and enlarge the head without disturbing the profile above
const HS = 1.13, HC = 0.60, HY = 0.08, SH = 0.125, zmap = (z) => (z <= 0.20 ? z : z >= 0.50 ? HC + HS * (z - HC) - SH : lerp(0.20, HC + HS * (0.50 - HC) - SH, (z - 0.20) / 0.30));
for (const r of RINGS) { const k = smooth(0.40, 0.52, r[0]), z = r[0]; r[0] = zmap(z); r[1] = lerp(r[1], HY + HS * (r[1] - HY), k); r[2] *= lerp(1, HS, k); r[3] *= lerp(1, HS, k); }
const ZEND = RINGS[RINGS.length - 1][0], PIV = new V3(0, 0.035, 0.275);
function ring(z) {
  let i = 0; while (i < RINGS.length - 2 && z > RINGS[i + 1][0]) i++;
  const p = RINGS[Math.max(0, i - 1)], a = RINGS[i], b = RINGS[i + 1], q = RINGS[Math.min(RINGS.length - 1, i + 2)], t = clamp((z - a[0]) / (b[0] - a[0]));
  const h = (k) => { const m0 = ((b[k] - p[k]) / (b[0] - p[0] || 1)) * (b[0] - a[0]), m1 = ((q[k] - a[k]) / (q[0] - a[0] || 1)) * (b[0] - a[0]), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * m1; };
  return [h(1), Math.max(0.004, h(2)), Math.max(0.004, h(3))];
}
const onBody = (z, a, k = 1) => { const [y, rx, ry] = ring(z); return new V3(Math.sin(a) * rx * k, y + Math.cos(a) * ry * k * (Math.cos(a) < 0 ? 1.04 : 1), z); };

// A vane of single barbs: hooked together along the middle, frayed at the edge, split here and there
function featherTexture() {
  const W = 256, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), r = rng(1), splits = [-1, 1].map(() => Array.from({ length: 7 }, () => [r() * H, 5 + r() * 13, 0.30 + r() * 0.45]));
  x.fillStyle = 'rgb(188,188,188)'; x.fillRect(34, 0, W - 68, H); x.globalCompositeOperation = 'destination-out'; splits.forEach((l, q) => { const s = q ? 1 : -1; for (const [y, w, d] of l) { x.beginPath(); x.moveTo(128 + s * 128, y - 74 - w); x.lineTo(128 + s * 128 * (1 - d), y - 74 * (1 - d) ** 1.4); x.lineTo(128 + s * 128, y - 74 + w); x.fill(); } }); x.globalCompositeOperation = 'source-over';
  let tone = 0; for (let y = -90; y < H + 110; y += 1.7) { tone = tone * 0.93 + (r() - 0.5) * 9; for (const s of [-1, 1]) { const sp = splits[s > 0 ? 1 : 0].find(([q, w, d]) => Math.abs(y - q) < w * 0.8), e = sp ? 128 * (1 - sp[2]) : 112 + r() * 15, g = 196 + tone + (r() - 0.5) * 62, k = e / 128; x.strokeStyle = `rgba(${g | 0},${g | 0},${g | 0},${0.55 + r() * 0.4})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(128, y); x.quadraticCurveTo(128 + s * 58 * k, y - 20 * k, 128 + s * e, y - 74 * k * k - r() * 5); x.stroke(); } }
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 120; i++) { const u = r() * W, k = Math.abs(u - 128) / 128; x.lineWidth = 1 + r() * 2.4; x.beginPath(); x.moveTo(u, -4); x.lineTo(u + (u - 128) * -0.10, 8 + r() * (16 + 34 * k)); x.stroke(); } x.globalCompositeOperation = 'source-over';
  const sh = x.createLinearGradient(100, 0, 156, 0); sh.addColorStop(0, 'rgba(70,64,58,0)'); sh.addColorStop(0.42, 'rgba(70,64,58,.42)'); sh.addColorStop(0.58, 'rgba(70,64,58,.42)'); sh.addColorStop(1, 'rgba(70,64,58,0)'); x.fillStyle = sh; x.fillRect(100, 40, 56, H - 40); x.strokeStyle = '#d8d2c6'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(128, 60); x.lineTo(128, H); x.stroke();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

// One feather blade: unit length along Y, half-width 0.5 along X
function bladeGeo(rows = 9, round = 0.6) {
  const p = [], n = [], u = [], ix = [], C = [-1, -0.5, 0, 0.5, 1];
  for (let j = 0; j <= rows; j++) { const t = j / rows, w = 0.5 * Math.min(1, 0.32 + t * 3.2) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - round) / (1 - round)), 2.4)), 0.55); for (const c of C) { p.push(c * w, t, -c * c * 0.0045); n.push(c * 0.35, 0, 1); u.push(0.5 + c * 0.5 * Math.min(1, w * 2.2), t); } }
  const k = C.length; for (let j = 0; j < rows; j++) for (let i = 0; i < k - 1; i++) { const a = j * k + i; ix.push(a, a + 1, a + k, a + 1, a + k + 1, a + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}

const NSEC = 15, NPRI = 10, NST = 17;
const PRI = [0.40, 0.45, 0.50, 0.545, 0.575, 0.59, 0.585, 0.555, 0.50, 0.43];
// Coverts: chord position, length, width, count, underside
const ROWS = [[0.82, 0.225, 0.060, 27, 0], [0.66, 0.170, 0.050, 34, 0], [0.52, 0.128, 0.042, 40, 0], [0.39, 0.102, 0.036, 46, 0], [0.27, 0.084, 0.032, 50, 0], [0.16, 0.070, 0.029, 54, 0], [0.06, 0.058, 0.026, 56, 0], [-0.02, 0.046, 0.024, 56, 0], [0.78, 0.195, 0.058, 26, 1], [0.54, 0.140, 0.046, 34, 1], [0.32, 0.100, 0.038, 42, 1], [0.14, 0.076, 0.032, 48, 1], [0.02, 0.058, 0.028, 50, 1]];
const PER_WING = NSEC + NPRI + 3 + ROWS.reduce((s, r) => s + r[3], 0), NTAIL = 12, NTC = 14;

// Joint angles in the wing plane. 0 points out to the side, + swings forward. hum, ulna, hand, inner sec, outer sec, inner pri, outer pri, plane drop
const POSE = {
  glide: [-14, 17, -6, -86, -90, -88, -13, 0],
  soar: [-8, 14, 2, -86, -90, -86, -2, 0],
  up: [-40, 46, -46, -86, -92, -95, -52, 0],
  tuck: [-66, 50, -74, -89, -92, -94, -84, 14],
  fold: [-80, 68, -102, -91, -94, -99, -103, 80],
};

export class Eagle {
  constructor(scene, skin = 'bald') {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.root.scale.setScalar(1.32); scene.add(this.root);
    this.phase = 0; this.t = 0; this.scr = 0; this.blinkAt = 2;
    this.s = {}; for (const [k, f, z] of [['amp', 2.2, 0.85], ['tuck', 2.4, 0.8], ['fold', 1.7, 0.85], ['spread', 2, 0.8], ['bank', 2.4, 0.7], ['pitch', 2.6, 0.65], ['yaw', 2, 0.7], ['legs', 2.8, 0.7], ['stand', 2.3, 0.75], ['grip', 4.5, 0.65], ['brake', 2.6, 0.7], ['hy', 2.6, 0.8], ['hp', 2.6, 0.8], ['fan', 2.4, 0.7], ['load', 3.2, 0.5], ['crouch', 4, 0.5]]) this.s[k] = new Spring(0, f, z);
    this.s.fold.x = 0;
    this.neck = { uYaw: { value: 0 }, uPitch: { value: 0 }, uRoll: { value: 0 }, uPuff: { value: 0 } };
    this.tex = featherTexture();
    this.build(); this.setSkin(skin);
    this.m = new THREE.Matrix4(); this.X = new V3(); this.Y = new V3(); this.Z = new V3(); this.P = new V3();
  }

  build() {
    const neckV = {
      uniforms: this.neck,
      vPars: `uniform float uYaw, uPitch, uRoll, uPuff; mat3 neckRot(float b){ float cy=cos(uYaw*b), sy=sin(uYaw*b), cx=cos(uPitch*b), sx=sin(uPitch*b), cz=cos(uRoll*b), sz=sin(uRoll*b); return mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy) * mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx) * mat3(cz,sz,0., -sz,cz,0., 0.,0.,1.); } const vec3 PIV = vec3(0.0, ${PIV.y}, ${PIV.z});`,
      vNormal: 'float nb = smoothstep(0.20, 0.355, position.z); mat3 nR = neckRot(nb); objectNormal = nR * objectNormal;',
      vMain: 'transformed = PIV + neckRot(smoothstep(0.20, 0.355, position.z)) * (transformed - PIV); transformed += normalize(vec3(position.x, position.y, 0.0) + 1e-5) * uPuff * 0.012; { vec3 rp = position - PIV; float bell = smoothstep(0.11, 0.25, position.z) * smoothstep(0.385, 0.29, position.z); transformed += neckRot(0.45) * vec3(0.0, -1.0, 0.30) * bell * smoothstep(0.015, -0.055, rp.y) * max(uPitch, 0.0) * 0.066; transformed.x += sign(uYaw) * bell * smoothstep(0.0, 0.05, rp.x * sign(uYaw)) * abs(uYaw) * 0.034; }',
    };
    const nd = depthMat({ ...neckV });
    // Skin under the feathers
    const N = 44, K = 26, p = [], ix = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= K; i++) { const v = onBody(lerp(-0.50, ZEND, j / N), (i / K) * TAU, 0.95); p.push(v.x, v.y, v.z); }
    for (let j = 0; j < N; j++) for (let i = 0; i < K; i++) { const a = j * (K + 1) + i, b = a + K + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(ix); g.computeVertexNormals();
    this.skin = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { ...neckV, vPars: `varying vec3 vS; ${neckV.vPars}`, vMain: `vS = position; ${neckV.vMain.replace('0.066', '0.036').replace('0.034', '0.016')}`, fPars: `varying vec3 vS; ${HERO_P}`, fEmissive: HERO, fColor: '{ float sa = atan(vS.x, vS.y - 0.02), n1 = texture2D(uNoiseTex, vec2(sa * 1.5, vS.z * 1.1)).g, n2 = texture2D(uNoiseTex, vec2(sa * 0.5, vS.z * 0.9)).r; diffuseColor.rgb *= (0.55 + 0.75 * n1) * (0.80 + 0.28 * fract(vS.z * 46.0 + n2 * 2.6 + n1 * 0.8)); }' })); this.skin.customDepthMaterial = nd; this.skin.castShadow = this.skin.receiveShadow = true; this.body.add(this.skin);

    // Contour feathers, overlapped like shingles from tail to brow
    const r = rng(31), fp = [], fn = [], fu = [], fi = []; this.cz = []; const ROW = 5, COL = 3;
    for (let z = -0.45; z < ZEND - 0.014; z += z < 0.26 ? 0.0225 : z < 0.50 ? 0.0130 : 0.0078) {
      const [, rx, ry] = ring(z), big = clamp((0.34 - z) / 0.16), tiny = smooth(0.48, 0.56, z), L = lerp(lerp(0.058, 0.094, big), 0.026, tiny), W = lerp(lerp(0.0175, 0.037, big), 0.0120, tiny), n = Math.max(7, Math.round((TAU * (rx + ry) * 0.5) / (W * 0.52)));
      for (let i = 0; i < n; i++) {
        const a = ((i + (Math.round(z * 1000) % 2 ? 0.5 : 0) + r.range(-0.18, 0.18)) / n) * TAU, zz = z + r.range(-0.008, 0.008), o = onBody(zz, a), e = 0.012;
        const dz = onBody(zz - e, a).sub(o).normalize(), da = onBody(zz, a + 0.05).sub(o).normalize(), nn = new V3().crossVectors(da, dz).normalize(); if (nn.dot(new V3(o.x, o.y - ring(zz)[0], 0)) < 0) nn.negate();
        const dir = dz.clone().addScaledVector(nn, 0.10 + r() * 0.05).normalize(), sx = new V3().crossVectors(dir, nn).normalize(), b = fp.length / 3, l = L * r.range(0.85, 1.15), w = W * r.range(0.9, 1.1);
        for (let j = 0; j < ROW; j++) { const t = j / (ROW - 1), wd = w * 0.5 * Math.pow(Math.sin(Math.PI * (0.18 + 0.78 * t)), 0.55), lift = 0.003 + 0.007 * Math.sin(t * 2.6) * big; for (let c = -1; c < COL - 1; c++) { const q = o.clone().addScaledVector(dir, t * l).addScaledVector(sx, c * wd).addScaledVector(nn, lift - Math.abs(c) * wd * 0.22 - t * t * l * 0.16); fp.push(q.x, q.y, q.z); const m = nn.clone().addScaledVector(sx, c * 0.22).normalize(); fn.push(m.x, m.y, m.z); fu.push(0.5 + c * 0.5, t); this.cz.push(zz, t, r() * 0 + i * 0.618 % 1); } }
        for (let j = 0; j < ROW - 1; j++) for (let c = 0; c < COL - 1; c++) { const k = b + j * COL + c; fi.push(k, k + 1, k + COL, k + 1, k + COL + 1, k + COL); }
      }
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); cg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(fp.length), 3)); cg.setIndex(fi);
    this.contour = new THREE.Mesh(cg, patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: this.tex, alphaTest: 0.42, roughness: 0.80, side: THREE.DoubleSide }), { ...neckV, fPars: HERO_P, fEmissive: HERO, fNormal: 'normal = normalize(vNormal);', defines: { TRANSLUCENT: '0.30' } })); this.contour.customDepthMaterial = nd; this.contour.castShadow = this.contour.receiveShadow = true; this.body.add(this.contour);

    // Wing, tail blades
    const count = PER_WING * 2 + NTAIL + NTC, bg = bladeGeo(); this.bend = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); this.bend.setUsage(THREE.DynamicDrawUsage); bg.setAttribute('aBend', this.bend);
    this.tip = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); bg.setAttribute('aTip', this.tip);
    const bv = { vPars: 'attribute vec2 aBend; attribute vec3 aTip; varying vec3 vTip; varying float vL;', vMain: 'transformed.z += aBend.x * position.y * position.y; transformed.x += aBend.y * position.y * position.y; vTip = aTip; vL = position.y;' };
    this.blades = new THREE.InstancedMesh(bg, patch(new THREE.MeshStandardMaterial({ map: this.tex, alphaTest: 0.42, roughness: 0.66, side: THREE.DoubleSide }), { ...bv, fEmissive: HERO, defines: { TRANSLUCENT: '0.75' }, fPars: `varying vec3 vTip; varying float vL; ${HERO_P}`, fColor: 'diffuseColor.rgb = mix(diffuseColor.rgb, vTip * diffuseColor.g / max(vColor.g, 0.02), clamp(smoothstep(0.86, 1.0, vL) * 0.34 + smoothstep(0.34, 0.5, abs(vMapUv.x - 0.5)) * 0.16, 0.0, 1.0));' }), count);
    this.blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.blades.customDepthMaterial = depthMat(bv); this.blades.castShadow = this.blades.receiveShadow = true; this.blades.frustumCulled = false; this.body.add(this.blades); this.blades.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);

    // Wing arms
    this.arms = [-1, 1].map((s) => {
      const C = 11, g2 = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(NST * C * 3), 3), idx = []; pos.setUsage(THREE.DynamicDrawUsage); g2.setAttribute('position', pos); g2.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NST * C * 3), 3));
      for (let j = 0; j < NST - 1; j++) for (let i = 0; i < C - 1; i++) { const a = j * C + i, b = a + C; idx.push(a, b, a + 1, a + 1, b, b + 1); } g2.setIndex(idx);
      const mesh = new THREE.Mesh(g2, patch(new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), { vPars: 'varying vec3 vA;', vMain: 'vA = position;', fPars: `varying vec3 vA; ${HERO_P}`, fColor: 'diffuseColor.rgb *= 0.70 + 0.55 * texture2D(uNoiseTex, vec2(vA.x * 5.5, vA.z * 1.6 + vA.y)).g;', fEmissive: HERO })); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.body.add(mesh);
      return { s, C, mesh, pos, LE: Array.from({ length: NST }, () => new V3()), back: Array.from({ length: NST }, () => new V3()), nrm: Array.from({ length: NST }, () => new V3()), chord: new Float32Array(NST), thick: new Float32Array(NST), bend: 0 };
    });

    // Head
    this.head = new THREE.Group(); this.head.position.copy(PIV); this.head.rotation.order = 'YXZ'; this.body.add(this.head); const H = new THREE.Group(); H.position.copy(PIV).negate().add(new V3(0, HY - HS * HY, HC - HS * HC - SH)); H.scale.setScalar(HS); this.head.add(H);
    this.beakMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.28, side: THREE.DoubleSide }), { vPars: 'varying vec3 vB;', vMain: 'vB = position;', fPars: 'varying vec3 vB;', fColor: 'diffuseColor.rgb *= 0.86 + 0.25 * texture2D(uNoiseTex, vB.zy * 3.0).g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.04, 0.035), smoothstep(0.785, 0.815, vB.z) * 0.55);' });
    const beak = (pts) => { const q = [], id = [], M = 14; pts.forEach(([z, y, rx, up, dn]) => { for (let i = 0; i <= M; i++) { const a = (i / M) * TAU, c = Math.cos(a); q.push(Math.sin(a) * rx * (c < 0 ? 0.92 : 1), y + (c > 0 ? c * up : c * dn), z); } }); for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + M + 1; id.push(a, a + 1, b, a + 1, b + 1, b); } const g3 = new THREE.BufferGeometry(); g3.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g3.setIndex(id); g3.computeVertexNormals(); return new THREE.Mesh(g3, this.beakMat); };
    const upper = beak([[0.655, 0.070, 0.036, 0.034, 0.010], [0.690, 0.069, 0.033, 0.034, 0.012], [0.725, 0.066, 0.028, 0.032, 0.014], [0.758, 0.058, 0.0225, 0.030, 0.017], [0.785, 0.043, 0.0165, 0.029, 0.022], [0.800, 0.024, 0.0105, 0.026, 0.022], [0.802, 0.006, 0.0055, 0.018, 0.014], [0.797, -0.010, 0.001, 0.006, 0.004]]);
    this.jaw = new THREE.Group(); this.jaw.position.set(0, 0.052, 0.650); const lower = beak([[0.655, 0.052, 0.031, 0.006, 0.020], [0.70, 0.050, 0.026, 0.006, 0.018], [0.74, 0.046, 0.019, 0.005, 0.014], [0.768, 0.041, 0.009, 0.004, 0.008], [0.776, 0.039, 0.002, 0.002, 0.002]]); lower.position.set(0, -0.052, -0.650); this.jaw.add(lower);
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6).scale(1, 0.35, 3.2), new THREE.MeshStandardMaterial({ color: 0xb5434a, roughness: 0.4 })); tongue.position.set(0, 0.004, 0.05); this.jaw.add(tongue);
    H.add(upper, this.jaw); this.eyeMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.04 }), { vPars: 'varying vec3 vE;', vMain: 'vE = normalize(position);', fPars: 'varying vec3 vE;', fColor: 'vec3 ve = normalize(vE); float ea = acos(clamp(ve.z, -1.0, 1.0)); diffuseColor.rgb *= 0.65 + 0.6 * texture2D(uNoiseTex, vec2(atan(vE.y, vE.x) * 0.5, ea * 0.15)).g; diffuseColor.rgb = mix(vec3(0.004), diffuseColor.rgb, smoothstep(0.40, 0.46, ea)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01), smoothstep(0.86, 1.0, ea));' });
    this.lids = []; const lidMat = this.browMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.85 }), { fPars: HERO_P, fEmissive: HERO });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0205, 32, 22), this.eyeMat); eye.position.set(s * 0.0490, 0.098, 0.622); eye.rotation.set(-0.02, s * 1.0, 0, 'YXZ');
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0202, 0.0026, 8, 28), new THREE.MeshStandardMaterial({ color: 0x4a3a1c, roughness: 0.55 })); rim.position.copy(eye.position).add(new V3(s * 0.0022, 0, 0.0014)); rim.rotation.copy(eye.rotation);
      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.02, 18, 12).scale(0.72, 0.30, 1.46), lidMat); brow.position.set(s * 0.0510, 0.1124, 0.6240); brow.rotation.set(0.17, s * -0.22, s * -0.30, 'YXZ');
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0212, 16, 10, 0, TAU, 0, Math.PI / 2), lidMat); lid.position.copy(eye.position); this.lids.push(lid);
      const cere = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2a1d0a })); cere.scale.set(0.5, 0.7, 1.4); cere.position.set(s * 0.0285, 0.083, 0.700); H.add(eye, rim, brow, lid, cere);
    }
    // Crest: long feathers on the crown that lift when the bird is stirred
    { const P = [], NR = [], UV = [], C = [], I = [], bl = bladeGeo(5), bp = bl.attributes.position, bn = bl.attributes.normal, bu = bl.attributes.uv, m = new THREE.Matrix4(), e = new THREE.Euler(), v = new V3(); let base = 0; const q = rng(5);
      for (let i = 0; i < 15; i++) { const u = (i / 14) * 2 - 1, back = i % 2, L = (0.150 - Math.abs(u) * 0.035) * q.range(0.9, 1.1); m.compose(new V3(u * 0.034, 0.128 - Math.abs(u) * 0.010, 0.600 - back * 0.030), new THREE.Quaternion().setFromEuler(e.set(-1.15 - back * 0.22 + Math.abs(u) * 0.1, 0, -u * 0.75, 'YXZ')), new V3(0.040, L, 0.040)); for (let k = 0; k < bp.count; k++) { v.fromBufferAttribute(bp, k).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(bn, k).transformDirection(m); NR.push(v.x, v.y, v.z); UV.push(bu.getX(k), bu.getY(k)); const c = 0.55 + 0.6 * bu.getY(k); C.push(c, c, c); } for (let k = 0; k < bl.index.count; k++) I.push(bl.index.getX(k) + base); base += bp.count; }
      const g4 = new THREE.BufferGeometry(); g4.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g4.setAttribute('normal', new THREE.Float32BufferAttribute(NR, 3)); g4.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g4.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g4.setIndex(I); g4.translate(0, -0.128, -0.60); this.crest = new THREE.Mesh(g4, new THREE.MeshStandardMaterial({ map: this.tex, alphaTest: 0.42, vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })); this.crest.position.set(0, 0.128, 0.60); this.crest.visible = false; H.add(this.crest); }
    H.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });

    // Legs
    this.footMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.55 }), { vPars: 'varying vec3 vB;', vMain: 'vB = position;', fPars: 'varying vec3 vB;', fColor: 'diffuseColor.rgb *= 0.62 + 0.5 * smoothstep(0.0, 0.35, abs(fract(vB.y * 95.0) - 0.5)) * (0.7 + 0.5 * texture2D(uNoiseTex, vB.xy * 6.0).g);' });
    this.thighMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.92 }), { vPars: 'varying vec3 vT;', vMain: 'vT = position;', fPars: 'varying vec3 vT;', fColor: '{ float ta = atan(vT.x, vT.z), n1 = texture2D(uNoiseTex, vec2(ta * 1.4, vT.y * 1.7)).g, n2 = texture2D(uNoiseTex, vec2(ta * 0.6, vT.y * 1.2)).r; diffuseColor.rgb *= (0.55 + 0.80 * n1) * (0.78 + 0.32 * fract(-vT.y * 34.0 + n2 * 2.6 + n1 * 0.9)); }' }); const claw = new THREE.MeshStandardMaterial({ color: 0x120f0e, roughness: 0.22 });
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * 0.070, -0.070, -0.060); const thigh = new THREE.Mesh(new THREE.LatheGeometry([[0.001, -0.196], [0.020, -0.188], [0.030, -0.165], [0.040, -0.130], [0.052, -0.080], [0.060, -0.030], [0.056, 0.010], [0.030, 0.045]].map((q) => new THREE.Vector2(q[0], q[1])), 16), this.thighMat); hip.add(thigh);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 8), this.thighMat); hip.add(cap); const knee = new THREE.Group(); knee.position.y = -0.165; hip.add(knee);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0125, 0.125, 10).translate(0, -0.0625, 0), this.footMat); knee.add(shin); const foot = new THREE.Group(); foot.position.y = -0.125; knee.add(foot); foot.add(new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), this.footMat));
      const toes = [[0, 1], [0.62, 0.92], [-0.62, 0.92], [Math.PI, 0.85]].map(([a, k]) => { const base = new THREE.Group(); base.rotation.order = 'YXZ'; base.rotation.y = a; foot.add(base); const l1 = 0.050 * k, l2 = 0.042 * k, m1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, l1, 4, 8).rotateX(Math.PI / 2).translate(0, 0, l1 / 2), this.footMat), j = new THREE.Group(); j.position.z = l1; const m2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0082, l2, 4, 8).rotateX(Math.PI / 2).translate(0, 0, l2 / 2), this.footMat); const cp = []; for (let i = 0; i <= 6; i++) { const t = i / 6; cp.push(new V3(0, -0.034 * t * t, 0.036 * Math.sin(t * 1.5))); } const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cp), 8, 0.0062, 7), claw); { const a2 = c.geometry.attributes.position; for (let i = 0; i <= 8; i++) for (let q = 0; q <= 7; q++) { const id = i * 8 + q, ctr = new THREE.CatmullRomCurve3(cp).getPointAt(i / 8), f = 1 - (i / 8) * 0.94; a2.setXYZ(id, ctr.x + (a2.getX(id) - ctr.x) * f, ctr.y + (a2.getY(id) - ctr.y) * f, ctr.z + (a2.getZ(id) - ctr.z) * f); } } c.position.z = l2 + 0.003; j.add(m2, c); base.add(m1, j); return { base, j }; });
      hip.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); this.body.add(hip); return { s, hip, knee, foot, toes };
    });
    this.grip = new THREE.Group(); this.body.add(this.grip);  // carried loot hangs here
  }

  setSkin(name) {
    const S = SKINS[name] || SKINS.bald, c = (h) => new THREE.Color(h); this.skinName = name; const body = c(S.body), head = c(S.head), tail = c(S.tail), fr = c(S.fringe), wing = c(S.wing), t = new THREE.Color(), w = new THREE.Color();
    const col = (z, out, j = 0) => { const k = smooth(0.255, 0.295, z + j), b = smooth(-0.31, -0.37, z + j); return out.copy(body).lerp(head, k).lerp(tail, b); };
    { const a = this.contour.geometry.attributes.color, cp = this.contour.geometry.attributes.position, z = this.cz, bk = S.back != null && c(S.back), bd = S.band != null && c(S.band); for (let i = 0; i < a.count; i++) { const zz = z[i * 3], tt = z[i * 3 + 1], q = z[i * 3 + 2]; { const jz = zz + (q - 0.5) * 0.062; t.copy(jz > 0.272 ? head : jz < -0.342 ? tail : body); } if (bk) t.lerp(bk, smooth(-0.01, 0.05, cp.getY(i) - ring(zz)[0] + (q - 0.5) * 0.03) * smooth(0.285, 0.24, zz) * smooth(-0.36, -0.30, zz)); if (bd) t.lerp(bd, smooth(0.15, 0.19, zz + (q - 0.5) * 0.03) * smooth(0.285, 0.255, zz + (q - 0.5) * 0.03)); const isBody = zz > -0.33 && zz < 0.27; t.multiplyScalar(isBody ? 0.76 + tt * 0.24 + q * 0.20 : 0.84 + tt * 0.12 + q * 0.09); if (isBody && !bk) t.lerp(fr, smooth(0.6, 1, tt) * 0.20); a.setXYZ(i, t.r, t.g, t.b); } a.needsUpdate = true; }
    { const a = this.skin.geometry.attributes.color, p = this.skin.geometry.attributes.position; for (let i = 0; i < a.count; i++) { { const z = p.getZ(i); col(z, t).multiplyScalar(lerp(0.62, 0.92, smooth(0.16, 0.30, z))); } a.setXYZ(i, t.r, t.g, t.b); } a.needsUpdate = true; }
    const ic = this.blades.instanceColor; let k = 0; const put = (base, tip, m) => { w.copy(base).multiplyScalar(m * 1.25); ic.setXYZ(k, w.r, w.g, w.b); this.tip.setXYZ(k, tip.r, tip.g, tip.b); k++; }, q = rng(8);
    for (let s = 0; s < 2; s++) { for (let i = 0; i < NSEC; i++) put(wing, fr, q.range(0.85, 1.15)); for (let i = 0; i < NPRI; i++) put(t.copy(wing).multiplyScalar(0.72), wing, q.range(0.9, 1.1)); for (let i = 0; i < 3; i++) put(wing, fr, 0.9); for (const R of ROWS) for (let i = 0; i < R[3]; i++) if (S.shoulder != null && !R[4] && R[0] < 0.5) put(t.setHex(S.shoulder).multiplyScalar(0.82), t, q.range(0.9, 1.06)); else put(R[4] ? t.copy(wing).lerp(body, 0.5) : t.copy(body).lerp(wing, 0.25 + Math.max(0, R[0]) * 0.4), fr, q.range(0.84, 1.16)); }
    for (let i = 0; i < NTAIL + NTC; i++) put(tail, tail, q.range(0.88, 1.05)); ic.needsUpdate = this.tip.needsUpdate = true;
    this.arms.forEach((a) => a.mesh.material.color.copy(body).multiplyScalar(1.12)); this.beakMat.color.set(S.beak); this.footMat.color.set(S.feet); this.eyeMat.color.set(S.eye); if (S.thigh != null) this.thighMat.color.setHex(S.thigh); else this.thighMat.color.copy(body).multiplyScalar(1.5); this.crest.visible = S.crest != null; if (S.crest != null) this.crest.material.color.setHex(S.crest).multiplyScalar(1.4); this.browMat.color.copy(head).multiplyScalar(0.80);
  }

  screech() { this.scr = 1; }
  /** One-off body language: preen, shake, stretch, mantle, bow, tilt, nod, laugh, droop, nuzzle, look */
  gesture(name, d, side = 1) { this.act = { name, t: 0, d: d || { preen: 3.6, shake: 1.25, stretch: 3.2, mantle: 2.4, bow: 1.8, tilt: 1.7, nod: 0.9, laugh: 1.5, droop: 3, nuzzle: 3.2, look: 2.2 }[name] || 2, side }; }
  overlay(dt, stand) {
    const G = this.G || (this.G = {}); G.yaw = G.pitch = G.roll = G.puff = G.bx = G.bz = G.by = G.jaw = G.crest = G.tail = 0; G.open = [0, 0]; const T = this.t;
    // Left alone on a perch, a bird fidgets
    if (stand > 0.9 && !this.act && !this.still) { this.idleT = (this.idleT ?? 3) - dt; if (this.idleT < 0) { this.idleT = 3.5 + ((T * 3.71) % 5); const k = Math.floor(T * 7.7) % 9; this.gesture(['tilt', 'preen', 'look', 'shake', 'tilt', 'stretch', 'look', 'preen', 'nod'][k], 0, Math.floor(T * 5.3) % 2 ? 1 : -1); } }
    this.talk = Math.max(0, (this.talk || 0) - dt); if (this.talk > 0) { const k = Math.min(1, this.talk * 5); G.jaw += Math.max(0, Math.sin(T * 17) * 0.5 + Math.sin(T * 11.3) * 0.5) * 0.30 * k; G.pitch += Math.sin(T * 6.1) * 0.05 * k; G.yaw += Math.sin(T * 2.3) * 0.06 * k; G.crest += 0.25 * k; }
    const A = this.act; if (!A) return G; A.t += dt; if (A.t >= A.d || (stand < 0.5 && A.name !== 'laugh')) { this.act = null; return G; } const u = A.t / A.d, e = smooth(0, 0.18, u) * smooth(1, 0.80, u), s = A.side, w = s > 0 ? 1 : 0;
    if (A.name === 'preen') { G.yaw += s * 1.18 * e; G.pitch += (0.62 + Math.sin(T * 21) * 0.05 * (Math.sin(T * 2.2) > -0.3)) * e; G.roll += s * 0.35 * e; G.puff += 1.1 * e; G.open[w] = 0.16 * e; G.jaw += Math.max(0, Math.sin(T * 21)) * 0.14 * e; G.bz += s * -0.05 * e; }
    else if (A.name === 'shake') { const q = Math.sin(A.t * 40) * e; G.bz += q * 0.13; G.yaw += Math.sin(A.t * 40 - 0.8) * 0.28 * e; G.roll += q * 0.3; G.puff += 3.2 * e; G.open[0] = G.open[1] = (0.10 + Math.abs(q) * 0.06) * e; G.tail += Math.sin(A.t * 34) * 0.35 * e; }
    else if (A.name === 'stretch') { G.open[w] = 0.92 * e; G.bz += s * 0.16 * e; G.yaw += -s * 0.4 * e; G.pitch -= 0.15 * e; G.by -= 0.03 * e; }
    else if (A.name === 'mantle') { G.open[0] = G.open[1] = 0.62 * e; G.puff += 1.6 * e; G.crest += e; G.pitch += 0.12 * e; }
    else if (A.name === 'bow') { G.bx += 0.62 * e; G.pitch += 0.25 * e; G.crest += e; G.open[0] = G.open[1] = 0.12 * e; G.puff += 0.6 * e; }
    else if (A.name === 'tilt') { G.roll += s * 0.55 * e; G.yaw += s * 0.22 * e; G.crest += 0.5 * e; }
    else if (A.name === 'nod') { G.pitch += Math.abs(Math.sin(u * Math.PI * 2)) * 0.42; }
    else if (A.name === 'laugh') { G.pitch += (-0.30 + Math.sin(A.t * 26) * 0.12) * e; G.jaw += (0.30 + Math.sin(A.t * 26) * 0.16) * e; G.bz += Math.sin(A.t * 26) * 0.03 * e; G.crest += e; }
    else if (A.name === 'droop') { G.pitch += 0.55 * e; G.crest -= 0.4 * e; G.by -= 0.02 * e; G.puff += 0.7 * e; }
    else if (A.name === 'nuzzle') { G.yaw += s * (0.85 + Math.sin(A.t * 3.4) * 0.12) * e; G.pitch += (0.18 + Math.sin(A.t * 2.7) * 0.10) * e; G.roll += s * (0.42 + Math.sin(A.t * 2.1) * 0.12) * e; G.puff += 1.3 * e; G.bz += -s * 0.10 * e; }
    else if (A.name === 'look') { G.yaw += s * 0.85 * e; G.pitch -= 0.12 * e; }
    return G;
  }

  /** a: { flap (0..1 effort), rate, tuck, fold, bank, pitch, yaw, legs, grip, stand, brake, headYaw, headPitch, fan, load, walk, crouch } */
  update(dt, a) {
    const S = this.s, k = (n, v) => S[n].to(v ?? 0, dt); this.t += dt; const T = this.t;
    const amp = k('amp', a.flap), tuck = clamp(k('tuck', a.tuck), 0, 1.1), fold = clamp(k('fold', a.fold), 0, 1), bank = k('bank', a.bank), pit = k('pitch', a.pitch), yaw = k('yaw', a.yaw), legs = k('legs', a.legs), stand = clamp(k('stand', a.stand), 0, 1.05), grip = clamp(k('grip', a.grip), 0, 1.1), brake = clamp(k('brake', a.brake), 0, 1.1), load = k('load', a.load), crouch = k('crouch', a.crouch);
    this.phase = (this.phase + dt * lerp(1.6, a.rate || 2.6, clamp(amp * 1.5))) % 1; const ph = this.phase * TAU, down = this.phase < 0.54;
    const G = this.overlay(dt, stand), breathe = Math.sin(T * 2.1) * 0.5 + 0.5, gust = Math.sin(T * 1.7) * 0.5 + Math.sin(T * 2.9 + 1) * 0.3;

    // Body posture: heave against the wingbeat in flight, upright on the ground
    const heave = -Math.cos(ph - 0.35) * 0.082 * amp * (1 - fold), walk = a.walk || 0, step = Math.sin(T * 9.5) * walk;
    const surge = Math.sin(ph - 0.6) * 0.022 * amp * (1 - fold); this.body.position.set(0, heave + stand * (0.388 + Math.abs(step) * 0.018 - crouch * 0.11 + G.by), surge);
    this.body.rotation.set(-stand * 0.72 - brake * 0.62 * (1 - stand) + Math.sin(ph - 0.9) * 0.05 * amp * (1 - fold) + crouch * 0.42 + G.bx, step * 0.06, step * 0.05 + G.bz + Math.sin(T * 0.83) * 0.018 * (1 - stand));
    const bodyPitch = this.body.rotation.x;

    let n = 0; for (const w of this.arms) n = this.wing(w, n, { ph, down, amp, tuck, fold: clamp(fold - G.open[w.s > 0 ? 1 : 0], 0, 1), bank, pit, brake, load, gust, T, stand, speed: a.speed || 0 });
    this.tail(n, { wag: G.tail, stand, fan: clamp(k('fan', a.fan), 0, 1), pit, yaw, bank, fold, brake, amp, ph, T, tuck });
    this.blades.instanceMatrix.needsUpdate = true; this.bend.needsUpdate = true;

    // Head: gyro-stabilised against body motion, looks where it is going
    this.scr = Math.max(0, this.scr - dt * 0.95); const sc = Math.sin(clamp(this.scr) * Math.PI) ** 0.6, hy = k('hy', a.headYaw), hp = k('hp', a.headPitch);
    const saccade = stand > 0.5 ? Math.round(Math.sin(T * 0.7) * 1.6 + Math.sin(T * 1.9)) * 0.32 * (1 - walk) : 0; this.sac = damp(this.sac || 0, saccade, 14, dt);
    const N = this.neck; N.uYaw.value = clamp(hy + this.sac * (this.act || this.still ? 0 : 1) + G.yaw, -1.35, 1.35); N.uPitch.value = clamp(-bodyPitch * 0.98 - pit * 0.15 + hp - sc * 0.35 - Math.sin(ph) * 0.05 * amp + G.pitch, -1.0, 1.5); N.uRoll.value = clamp(a.level || 0, -0.9, 0.9) * (1 - stand) + G.roll; N.uPuff.value = breathe * 0.25 + stand * 0.5 + sc * 0.5 + G.puff; if (this.crest.visible) this.crest.rotation.x = damp(this.crest.rotation.x, clamp(0.30 + sc * 0.9 + G.crest * 0.85 + stand * 0.15 - smooth(20, 45, a.speed || 0) * 0.35, -0.1, 1.25), 7, dt);
    this.head.rotation.set(N.uPitch.value, N.uYaw.value, N.uRoll.value); this.jaw.rotation.x = -0.115 + sc * 0.74 + G.jaw * 1.2;
    this.blinkAt -= dt; if (this.blinkAt < 0) this.blinkAt = 1.5 + ((T * 7.13) % 3); const bl = this.blinkAt < 0.12 ? 1 : 0; for (const l of this.lids) { l.rotation.set(bl ? 0.5 : -1.05, 0, 0); l.visible = bl > 0; }

    // Legs: tucked under the tail, swung forward to strike, or standing
    for (const L of this.legs) {
      const st = L.s * step, hip = lerp(lerp(1.30, -0.95, legs), 0.50 + st * 0.45 + crouch * 0.4, stand), kn = lerp(lerp(0.18, -0.12, legs), 0.30 - Math.max(0, -st) * 0.5 - crouch * 0.6, stand), sp = lerp(0.03, 0.12, stand);
      L.hip.rotation.set(hip, 0, L.s * -sp * 0.6); L.knee.rotation.x = kn; const flat = -(bodyPitch + hip + kn); L.foot.rotation.x = lerp(lerp(0.95, -0.25, legs), flat, stand);
      const cl = lerp(lerp(0.95, -0.12 + grip * 1.25, legs), 0.03, stand) + grip * 0.7 * (1 - legs) * (1 - stand);
      L.toes.forEach((q, i) => { q.base.rotation.x = cl * (i === 3 ? 0.9 : 0.75); q.j.rotation.x = cl * 1.05 + 0.08; });
    }
    const f = this.legs[0].hip.rotation.x + 0.0; this.grip.position.set(0, -0.07 - Math.cos(f) * 0.30, -0.06 + -Math.sin(f) * 0.30 * 1);
  }

  // Each wing works on its own: the inside wing draws in through a turn, and both make small corrections to the air
  wing(w, n, o) {
    { const s = w.s, T = o.T * 1.0 + s * 3.7, busy = (1 - o.fold) * (1 - o.stand), fast = clamp((o.speed || 0) / 60), inside = Math.max(0, -o.bank * s); o = { ...o, tuck: clamp(o.tuck + (inside * 0.20 + (Math.sin(T * 0.9) * Math.sin(T * 0.37 + 1) * 0.045 + 0.02)) * busy * (1 - o.brake), 0, 1.1), gust: o.gust + (Math.sin(T * 2.3) * 1.1 + Math.sin(T * 5.1 + 2) * 0.7 * (0.4 + fast)) * busy, twist: (Math.sin(T * 1.9 + 0.6) * 2.4 + Math.sin(T * 4.3) * 1.5) * busy * (0.5 + fast), fast }; }
    const { s } = w, A = (i) => { const h1 = 0, up = o.down ? 0 : Math.sin(((this.phase - 0.54) / 0.46) * Math.PI) * clamp(o.amp * 1.15), g = lerp(POSE.glide[i], POSE.soar[i], clamp(o.brake + (1 - o.tuck) * 0.35 * (1 - o.amp))); return lerp(lerp(lerp(g, POSE.up[i], up * 0.9 + h1), POSE.tuck[i], o.tuck), POSE.fold[i], o.fold) * (i < 7 ? 1 : 1); };
    const live = (1 - o.fold), beat = o.amp * live * (1 - o.tuck * 0.8), aileron = o.bank * s;
    const e1 = (lerp(7, 15, 1 - o.tuck) * live + (Math.cos(o.ph) * 38 + 5) * beat + aileron * 7 + o.load * 9 + o.gust * 1.1 * live + o.brake * 24 * live) * D;
    const e2 = ((Math.cos(o.ph - 0.55) * 17 - 7) * beat - 5 * live + o.load * 5) * D, e3 = ((Math.cos(o.ph - 1.0) * 26 - 3) * beat + 3 * live + o.load * 9 + o.gust * 1.6 * live) * D;
    const tw = ((o.down ? -13 : 17) * Math.abs(Math.sin(o.ph)) * beat - aileron * 9 + o.brake * 30 - o.pit * 5 + o.twist) * D * live, drop = A(7) * D;
    const out = new V3(s * Math.cos(drop), -Math.sin(drop), 0), nr0 = new V3(s * Math.sin(drop), Math.cos(drop), 0), fw = new V3(0, 0, 1), basis = (e, t) => { const u = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(nr0, Math.sin(e)), v = nr0.clone().multiplyScalar(Math.cos(e)).addScaledVector(out, -Math.sin(e)); return { u, f: fw.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)), n: v.multiplyScalar(Math.cos(t)).addScaledVector(fw, -Math.sin(t)) }; };
    const dirOf = (b, a, v = new V3()) => v.copy(b.u).multiplyScalar(Math.cos(a)).addScaledVector(b.f, Math.sin(a));
    const b1 = basis(e1, tw * 0.3), b2 = basis(e1 + e2, tw * 0.6), b3 = basis(e1 + e2 + e3, tw);
    const p0 = new V3(s * (0.088 + o.fold * 0.052), 0.062 + o.fold * 0.022, 0.205 - o.fold * 0.105), p1 = p0.clone().addScaledVector(dirOf(b1, (A(0) - Math.cos(o.ph) * 8 * beat) * D), 0.225), p2 = p1.clone().addScaledVector(dirOf(b2, A(1) * D), 0.335), p3 = p2.clone().addScaledVector(dirOf(b3, A(2) * D), 0.205);
    const L0 = p0.clone().addScaledVector(b1.f, 0.055), L2 = p2.clone().addScaledVector(b2.f, 0.018), wr = 0.70, tmp = this.P;
    const [, , , si, so, pi, po] = [0, 1, 2, 3, 4, 5, 6].map(A), feather = (t) => (t < wr ? lerp(si, so, t / wr) : lerp(pi, po, Math.pow((t - wr) / (1 - wr), 0.85))) * D;
    const mixB = (t) => { const k = t < 0.45 ? 0 : smooth(0.45, 0.85, t); return { u: b2.u.clone().lerp(b3.u, k).normalize(), f: b2.f.clone().lerp(b3.f, k).normalize(), n: (t < 0.35 ? b1.n.clone().lerp(b2.n, t / 0.35) : b2.n.clone().lerp(b3.n, k)).normalize() }; };
    // Stations along the span: leading edge, chord direction, normal, thickness
    for (let j = 0; j < NST; j++) {
      const t = j / (NST - 1), le = w.LE[j]; if (t < wr) { const q = t / wr; le.copy(L0).lerp(L2, q); tmp.copy(p1).sub(L0).multiplyScalar(0.16 * Math.sin(q * Math.PI)); le.add(tmp); } else le.copy(L2).lerp(p3, (t - wr) / (1 - wr));
      const b = mixB(t); w.nrm[j].copy(b.n); dirOf(b, t < wr ? feather(t) : lerp(feather(wr * 0.99), feather(t), 0.45), w.back[j]); w.chord[j] = t < wr ? lerp(0.215, 0.125, t / wr) : lerp(0.125, 0.035, (t - wr) / (1 - wr)); w.thick[j] = lerp(0.040, 0.010, Math.pow(t, 0.8));
    }
    const { pos, C } = w; for (let j = 0; j < NST; j++) for (let i = 0; i < C; i++) { const a = (i / (C - 1)) * TAU, c = 0.5 - 0.5 * Math.cos(a), h = Math.sin(a) * w.thick[j] * (Math.sin(a) > 0 ? 1 : 0.55) * (1.25 - c * 0.7); tmp.copy(w.LE[j]).addScaledVector(w.back[j], c * w.chord[j]).addScaledVector(w.nrm[j], h); pos.setXYZ(j * C + i, tmp.x, tmp.y, tmp.z); } pos.needsUpdate = true; w.mesh.geometry.computeVertexNormals();
    const at = (arr, t, v) => { const q = clamp(t) * (NST - 1), i = Math.min(NST - 2, q | 0); return v.copy(arr[i]).lerp(arr[i + 1], q - i); }, num = (arr, t) => { const q = clamp(t) * (NST - 1), i = Math.min(NST - 2, q | 0); return lerp(arr[i], arr[i + 1], q - i); };
    const X = this.X, Y = this.Y, Z = this.Z, P = this.P, M = this.m, N0 = new V3();
    const set = (P0, dir, nrm, L, W, tilt, bx, by) => { Y.copy(dir).normalize(); Z.copy(nrm).addScaledVector(Y, -nrm.dot(Y)).normalize(); X.crossVectors(Y, Z); if (tilt) { const c = Math.cos(tilt), q = Math.sin(tilt), x = X.x, y = X.y, z = X.z; X.multiplyScalar(c).addScaledVector(Z, q); Z.multiplyScalar(c); Z.x -= x * q; Z.y -= y * q; Z.z -= z * q; } M.set(X.x * W, Y.x * L, Z.x, P0.x, X.y * W, Y.y * L, Z.y, P0.y, X.z * W, Y.z * L, Z.z, P0.z, 0, 0, 0, 1); this.blades.setMatrixAt(n, M); this.bend.setXY(n, bx, by); n++; };
    // Air load bends the feathers up on the downstroke and lets them trail on the upstroke
    const lift = (Math.sin(o.ph) * 0.17 * beat + 0.035 * live + o.load * 0.10 + o.brake * 0.05) * (1 - o.tuck * 0.6); w.bend = lift; const dir = new V3();
    for (let i = 0; i < NSEC; i++) { const t = ((i + 0.5) / NSEC) * wr, b = mixB(t); at(w.LE, t, P); at(w.back, t, dir); at(w.nrm, t, N0); P.addScaledVector(dir, num(w.chord, t) * 0.62).addScaledVector(N0, -0.004 - i * 0.0007 - o.fold * i * 0.0009); const fl = Math.sin(o.T * 13 + i * 1.9) * (0.005 + 0.010 * o.fast) * live; dirOf(b, feather(t), dir); set(P, dir, N0, lerp(0.315, 0.345, i / NSEC) * lerp(1, 0.92, o.fold), 0.082, s * 0.13, lift * 0.35 + fl - 0.018, 0); }
    for (let i = 0; i < NPRI; i++) { const q = (i + 0.4) / NPRI, t = wr + (1 - wr) * q, b = mixB(t); P.copy(p2).lerp(p3, q); N0.copy(b.n); const fl = (Math.sin(o.T * 17 + i * 1.3) + Math.sin(o.T * 27 + i * 2.7) * 0.6) * (0.007 + 0.012 * o.fast) * live * (0.3 + q); dirOf(b, feather(t), dir).addScaledVector(b.n, (0.02 + q * 0.05) * live * (0.5 + o.brake) - 0.20 * o.fold); P.addScaledVector(N0, -0.004 - (NPRI - i) * 0.0011 * (1 - o.fold) - i * 0.0014 * o.fold); set(P, dir, N0, PRI[i] * lerp(1, 0.94, o.fold), lerp(0.072, 0.056, q), s * 0.13, lift * (0.75 + q * 1.15) + fl, s * -0.018 * live); }
    for (let i = 0; i < 3; i++) { const b = mixB(0.74); P.copy(L2).addScaledVector(b.n, 0.008 + i * 0.002).addScaledVector(b.f, 0.004); const pop = clamp(o.brake * 1.2 + o.amp * 0.25) * live; dirOf(b, lerp(lerp(-55, -96, o.fold), -8 - i * 10, pop) * D, dir).addScaledVector(b.n, pop * 0.45); set(P, dir, b.n, 0.15 - i * 0.02, 0.040, 0, 0.01, 0); }
    ROWS.forEach(([c, L, W, cnt, under], ri) => { for (let i = 0; i < cnt; i++) { const t = ((i + (ri % 2 ? 0.75 : 0.35)) / cnt) * 0.985, q = smooth(0.62, 1, t); at(w.LE, t, P); at(w.back, t, dir); at(w.nrm, t, N0); const ch = num(w.chord, t), th = num(w.thick, t) * (1.25 - c * 0.7) * Math.sqrt(Math.max(0.05, 1 - (2 * c - 1) ** 2)); P.addScaledVector(dir, ch * c * 0.92); if (under) N0.negate(); P.addScaledVector(N0, th * (under ? 0.55 : 1) + 0.0015 + (1 - c) * 0.003 + (i % 2) * 0.0006); const b = mixB(t); if (t > wr) dirOf(b, lerp(feather(wr * 0.99), feather(t), 0.75), dir); const j1 = Math.sin(i * 12.99 + ri * 78.2) * 43758.5, j = j1 - Math.floor(j1) - 0.5, j2 = Math.sin(i * 39.3 + ri * 11.1) * 24634.6, jl = j2 - Math.floor(j2) - 0.5; dir.addScaledVector(b.u, j * 0.11); dir.addScaledVector(N0, -0.06 - 0.10 * (1 - c) + (under ? 0.02 : 0)); const ruffle = Math.max(0, Math.sin(o.T * 11 + i * 2.1 + ri)) * 0.012 * live * (o.brake + o.amp * 0.5); set(P, dir, N0, L * lerp(1, 0.62, q) * (1 + jl * 0.15), W * lerp(1, 0.74, q) * (1 + j * 0.15), (under ? -1 : 1) * s * (0.07 + jl * 0.10), -0.014 + ruffle + jl * 0.010, 0); } });
    return n;
  }

  tail(n, o) {
    const M = this.m, X = this.X, Y = this.Y, Z = this.Z, P = this.P, spread = lerp(0.055, 0.98, clamp(o.fan + o.brake * 0.6)) * (1 - o.fold * 0.75), base = -o.pit * 0.30 - o.brake * 0.55 + Math.sin(o.ph - 1.2) * 0.10 * o.amp * (1 - o.fold) + 0.04 + o.stand * 0.40, roll = o.bank * 0.45 + o.yaw * 0.3, side = o.yaw * 0.25 + (o.wag || 0);
    for (let i = 0; i < NTAIL + NTC; i++) {
      const cov = i >= NTAIL, m = cov ? NTC : NTAIL, k = cov ? i - NTAIL : i, u = m > 1 ? (k / (m - 1)) * 2 - 1 : 0, a = u * spread * 0.62 * (cov ? 0.8 : 1) + side, under = cov && k % 2, fl = Math.sin(o.T * 12 + i * 1.7) * 0.006;
      P.set(u * 0.026, 0.028 + (cov ? (under ? -0.014 : 0.012) : 0) - Math.abs(u) * 0.006, cov ? -0.405 : -0.44); Y.set(Math.sin(a), base * 1.0 - Math.abs(u) * 0.05 * spread, -Math.cos(a)).normalize(); Z.set(Math.sin(roll) + u * 0.16, (under ? -1 : 1) * Math.cos(roll), 0); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
      P.addScaledVector(Z, -Math.abs(u) * 0.004); const L = cov ? 0.13 : 0.335 - Math.abs(u) * 0.030, W = cov ? 0.058 : 0.070; M.set(X.x * W, Y.x * L, Z.x, P.x, X.y * W, Y.y * L, Z.y, P.y, X.z * W, Y.z * L, Z.z, P.z, 0, 0, 0, 1); this.blades.setMatrixAt(n, M); this.bend.setXY(n, cov ? -0.01 : o.pit * -0.05 + fl + o.brake * 0.05, 0); n++;
    }
  }
  wingtip(side, out) { const w = this.arms[side], q = this.root; out.copy(w.LE[NST - 1]).addScaledVector(w.back[NST - 1], 0.42); return this.body.localToWorld(out); }
}

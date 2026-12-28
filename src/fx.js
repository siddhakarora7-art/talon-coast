// Soft particles, wingtip vapour, light beams and mission beacons. Drawn after the haze with manual depth tests.
import * as THREE from 'three';
import { U, NOISE_GLSL } from './lib.js';
import { clamp } from './util.js';

export const SOFT = `uniform sampler2D tDepth; uniform vec2 uRes; uniform float uNear, uFar;
float softFade(float vz, float range) { float d = texture2D(tDepth, gl_FragCoord.xy / uRes).r; float z = (uNear * uFar) / (uFar - (uFar - uNear) * d); return clamp((z - vz) / range, 0.0, 1.0); }`;
export const PREMUL = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };

export class FX {
  constructor(scene, cu) {
    this.scene = scene; this.u = { ...U, tDepth: cu.tDepth, uRes: cu.uRes, uNear: cu.uNear, uFar: cu.uFar }; this.N = 5000; this.i = 0; this.now = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = this.N;
    this.at = {}; for (const [k, n] of [['aP', 3], ['aV', 3], ['aT', 4], ['aC', 4], ['aM', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.N * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.at[k] = a; }
    for (let i = 0; i < this.N; i++) this.at.aT.setXYZW(i, -100, 0.01, 0, 0);
    this.pm = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uNow: { value: 0 } }, ...PREMUL,
      vertexShader: `attribute vec3 aP, aV; attribute vec4 aT, aC, aM; uniform float uNow; varying vec2 vQ; varying vec4 vC; varying float vA, vZ, vK; varying float vS;
        void main() { float t = uNow - aT.x, k = t / aT.y; vK = aM.w; vS = fract(aT.x * 7.31 + aP.x); if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float dr = max(aM.x, 0.001); vec3 p = aP + aV * (1.0 - exp(-dr * t)) / dr; p.y -= aM.y * t * t * 0.5; if (aM.w > 1.5 && aM.w < 2.5) { p.x += sin(t * 3.0 + vS * 20.0) * 0.35 * k; p.z += cos(t * 2.4 + vS * 9.0) * 0.35 * k; }
          float s = mix(aT.z, aT.w, 1.0 - (1.0 - k) * (1.0 - k)), a = aM.z * t + vS * 6.28; vec4 v = viewMatrix * vec4(p, 1.0); vec2 q = position.xy; if (aM.w > 1.5 && aM.w < 2.5) q *= vec2(0.30 + 0.25 * sin(t * 5.0 + vS * 6.0), 1.0);
          v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * q * s; vQ = position.xy; vC = aC; vA = (1.0 - k) * min(1.0, k * 9.0 + 0.25); vZ = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `${SOFT} ${NOISE_GLSL} uniform vec3 uLightCol, uHorizon, uZenith; uniform float uNight; varying vec2 vQ; varying vec4 vC; varying float vA, vZ, vK, vS;
        void main() { float r = length(vQ), a; vec3 c = vC.rgb; vec3 lit = uLightCol * 0.28 + mix(uHorizon, uZenith, 0.4) * 0.9 + 0.012;
          if (vK < 0.5) { float n = texture2D(uNoiseTex, vQ * 0.16 + vS * 3.0).r; a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9) * vA; c *= lit; }
          else if (vK < 1.5) { a = pow(max(0.0, 1.0 - r), 2.2) * vA; gl_FragColor = vec4(c * a * vC.a * softFade(vZ, 0.4), 0.0); return; }
          else if (vK < 2.5) { float w = 0.42 * sqrt(max(0.0, 1.0 - vQ.y * vQ.y)); a = smoothstep(w, w - 0.12, abs(vQ.x)) * min(1.0, vA * 3.0); c *= lit * (0.65 + 0.35 * step(0.05, abs(vQ.x))) * (0.8 + 0.2 * sin(vQ.y * 30.0 + abs(vQ.x) * 18.0)); }
          else { a = smoothstep(1.0, 0.35, r) * vA; c *= lit * 1.25; }
          a *= vC.a * softFade(vZ, vK < 0.5 ? 1.6 : 0.25) * smoothstep(0.2, 1.0, vZ); if (a < 0.003) discard; gl_FragColor = vec4(c * a, a); }`,
    });
    const m = new THREE.Mesh(g, this.pm); m.frustumCulled = false; scene.add(m); this.pmesh = m;

    // Wingtip vapour ribbons
    this.R = 46; this.trails = [0, 1].map(() => { const tg = new THREE.BufferGeometry(), n = this.R; const pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3), al = new THREE.BufferAttribute(new Float32Array(n * 2), 1), ix = []; pos.setUsage(THREE.DynamicDrawUsage); al.setUsage(THREE.DynamicDrawUsage); tg.setAttribute('position', pos); tg.setAttribute('aA', al); for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(ix); const mesh = new THREE.Mesh(tg, this.tm || (this.tm = new THREE.ShaderMaterial({ uniforms: this.u, ...PREMUL, side: THREE.DoubleSide, vertexShader: 'attribute float aA; varying float vA, vZ, vX; void main(){ vA = aA; vX = mod(float(gl_VertexID), 2.0); vec4 v = viewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `${SOFT} uniform vec3 uLightCol, uHorizon; varying float vA, vZ, vX; void main(){ float a = vA * sin(vX * 3.1416) * softFade(vZ, 0.3); a *= 0.30; gl_FragColor = vec4((uLightCol * 0.22 + uHorizon * 0.75) * a, a * 0.7); }` }))); mesh.frustumCulled = false; scene.add(mesh); return { mesh, pos, al, pts: [] }; });

    const cone = (r1, r2, h) => new THREE.CylinderGeometry(r1, r2, h, 28, 1, true).translate(0, -h / 2, 0);
    this.beamMat = (col, k) => new THREE.ShaderMaterial({ uniforms: { ...this.u, uC: { value: new THREE.Color(col) }, uK: { value: k } }, ...PREMUL, side: THREE.DoubleSide, vertexShader: 'varying vec3 vN, vV; varying float vZ, vH; void main(){ vH = 1.0 - uv.y; vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = v.xyz; vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `${SOFT} uniform vec3 uC; uniform float uK; varying vec3 vN, vV; varying float vZ, vH; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 1.6) * pow(1.0 - vH, 1.7) * uK * softFade(vZ, 8.0) * smoothstep(1.0, 14.0, vZ); gl_FragColor = vec4(uC * a, 0.0); }` });
    this.lamp = [0, 1].map((k) => { const m2 = new THREE.Mesh(cone(1.2, 26, 520), this.beamMat(0xfff0cc, 0.5)); m2.rotation.order = 'YXZ'; m2.frustumCulled = false; scene.add(m2); return m2; });
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ uniforms: { ...this.u, uC: { value: new THREE.Color(0xffb52e) }, uK: { value: 1 } }, ...PREMUL, side: THREE.DoubleSide, vertexShader: 'varying float vH, vZ; varying vec2 vQ; void main(){ vH = uv.y; vQ = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `${SOFT} uniform vec3 uC; uniform float uTime, uK; varying float vH, vZ; varying vec2 vQ; void main(){ float a = pow(1.0 - vH, 2.5) * (0.32 + 0.22 * sin(vH * 290.0 - uTime * 3.0) * exp(-vH * 9.0)) * uK; a *= softFade(vZ, 3.0) * smoothstep(2.0, 22.0, vZ); gl_FragColor = vec4(uC * a * 1.5, a * 0.1); }` })); this.beacon.frustumCulled = false; this.beacon.visible = false; scene.add(this.beacon);
    this.v = new THREE.Vector3();
  }

  /** kind: 0 smoke, 1 glow, 2 feather, 3 droplet */
  emit(p, v, { life = 1, s0 = 0.2, s1 = 0.6, c = [1, 1, 1], a = 1, drag = 1, g = 0, spin = 0, kind = 0 } = {}) {
    const i = this.i, A = this.at; this.i = (i + 1) % this.N; A.aP.setXYZ(i, p.x, p.y, p.z); A.aV.setXYZ(i, v.x, v.y, v.z); A.aT.setXYZW(i, this.now, life, s0, s1); A.aC.setXYZW(i, c[0], c[1], c[2], a); A.aM.setXYZW(i, drag, g, spin, kind); this.dirty = true;
  }
  burst(p, n, sp, o, base) { const v = this.v; for (let k = 0; k < n; k++) { v.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar(sp * (0.3 + Math.random() * 0.9)); if (base) v.add(base); this.emit(p, v, { ...o, life: (o.life || 1) * (0.6 + Math.random() * 0.8), spin: (Math.random() - 0.5) * 5 }); } }
  feathers(p, n = 10, c = [0.16, 0.10, 0.06]) { this.burst(p, n, 3.4, { kind: 2, life: 2.6, s0: 0.10, s1: 0.13, c, drag: 2.4, g: 0.7 }); }
  splash(p, k = 1, dir) { this.burst(p, 16 * k | 0, 5 * Math.sqrt(k), { kind: 3, life: 0.9, s0: 0.05, s1: 0.02, c: [1, 1, 1], a: 0.9, drag: 0.4, g: 9 }, dir); this.burst(p, 5 * k | 0, 2 * Math.sqrt(k), { kind: 0, life: 0.9, s0: 0.3, s1: 1.3, c: [1, 1, 1], a: 0.35, drag: 2, g: 1.5 }, dir); }
  boom(p, k = 1) { this.burst(p, 26, 13 * k, { kind: 1, life: 0.7, s0: 1.1 * k, s1: 0.1, c: [16, 6, 1.4], a: 1, drag: 2.6 }); this.burst(p, 44, 24 * k, { kind: 1, life: 1.2, s0: 0.14, s1: 0.03, c: [30, 14, 4], a: 1, drag: 1, g: 9 }); this.burst(p, 18, 6 * k, { kind: 0, life: 2.8, s0: 0.8 * k, s1: 4.2 * k, c: [0.13, 0.12, 0.12], a: 0.8, drag: 1.7, g: -1 }); }

  update(dt, eagle, strength, cam) {
    this.now += dt; this.pm.uniforms.uNow.value = this.now;
    if (this.dirty) { const a = this.sent || 0, b = this.i; for (const k in this.at) { const q = this.at[k], n = q.itemSize; q.clearUpdateRanges(); if (b > a) q.addUpdateRange(a * n, (b - a) * n); else { q.addUpdateRange(a * n, (this.N - a) * n); if (b) q.addUpdateRange(0, b * n); } q.needsUpdate = true; } this.sent = b; this.dirty = false; }
    this.trails.forEach((t, k) => {
      const p = t.pts.length >= this.R ? t.pts.pop() : { p: new THREE.Vector3() }; eagle.wingtip(k, p.p); p.a = strength; t.pts.unshift(p);
      const { pos, al, pts } = t; for (let i = 0; i < this.R; i++) { const q = pts[Math.min(i, pts.length - 1)], w = 0.010 + i * 0.0016; pos.setXYZ(i * 2, q.p.x, q.p.y - w, q.p.z); pos.setXYZ(i * 2 + 1, q.p.x, q.p.y + w, q.p.z); const a = q.a * (1 - i / this.R) * Math.min(1, i / 4) * 0.8; al.setX(i * 2, a); al.setX(i * 2 + 1, a); } pos.needsUpdate = al.needsUpdate = true;
    });
    if (this.lampPos) this.lamp.forEach((m, k) => { m.visible = U.uNight.value > 0.1; m.position.copy(this.lampPos); m.rotation.set(-Math.PI / 2 + 0.03, U.uTime.value * 0.55 + k * Math.PI, 0); m.material.uniforms.uK.value = 0.55 * U.uNight.value; });
    if (this.beacon.visible) { const d = this.beacon.position.distanceTo(cam.position), r = Math.max(this.beaconR || 9, d * 0.007); this.beacon.scale.set(r, 260 + d * 0.12, r); const q = clamp((Math.hypot(this.beacon.position.x - cam.position.x, this.beacon.position.z - cam.position.z) - r * 1.1) / (r * 4)); this.beacon.material.uniforms.uK.value = 0.12 + 0.88 * q; }
  }
}

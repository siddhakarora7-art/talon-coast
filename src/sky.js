// Time of day, sun and moon light, three shadow cascades, terrain/cloud shadow map and environment light.
import * as THREE from 'three';
import { U, WORLD, SKY_GLSL, NOISE_GLSL, COVER_GLSL } from './lib.js';
import { clamp, lerp, smooth } from './util.js';

// Colour script by sun elevation (degrees). All values linear.
const KEYS = [
  { e: -20, zen: [0.0050, 0.0095, 0.030], hor: [0.020, 0.028, 0.060], glow: [0.004, 0.004, 0.012], sun: [0, 0, 0], amb: 0.95 },
  { e: -9, zen: [0.010, 0.014, 0.052], hor: [0.075, 0.035, 0.085], glow: [0.13, 0.035, 0.055], sun: [0, 0, 0], amb: 0.80 },
  { e: -2, zen: [0.045, 0.060, 0.175], hor: [0.42, 0.155, 0.185], glow: [0.95, 0.27, 0.10], sun: [0.7, 0.16, 0.05], amb: 0.62 },
  { e: 3, zen: [0.052, 0.118, 0.370], hor: [0.80, 0.350, 0.200], glow: [1.70, 0.52, 0.12], sun: [3.3, 1.18, 0.38], amb: 0.85 },
  { e: 11, zen: [0.044, 0.165, 0.520], hor: [0.76, 0.530, 0.360], glow: [1.15, 0.54, 0.18], sun: [4.9, 2.85, 1.35], amb: 1.0 },
  { e: 28, zen: [0.034, 0.165, 0.600], hor: [0.450, 0.630, 0.790], glow: [0.55, 0.45, 0.30], sun: [5.3, 4.35, 3.10], amb: 1.05 },
  { e: 60, zen: [0.028, 0.150, 0.580], hor: [0.350, 0.580, 0.820], glow: [0.40, 0.38, 0.32], sun: [5.5, 4.95, 4.10], amb: 1.1 },
];
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.hour = 17.4; this.envAt = -1; this.frame = 0;
    this.lights = [38, 230, 1300].map((half, i) => {
      const l = new THREE.DirectionalLight(0xffffff, 1);
      const size = i === 2 ? 2048 : 2048;
      l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.radius = [1.6, 1.3, 1.0][i];
      const c = l.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = [900, 1800, 4200][i];
      l.shadow.bias = [-0.0004, -0.0006, -0.0009][i]; l.shadow.normalBias = [0.03, 0.25, 1.6][i];
      l.userData = { half, size, dist: c.far * 0.6 }; c.updateProjectionMatrix();
      l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
      scene.add(l, l.target); return l;
    });
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uAmb: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; uniform float uAmb; ${SKY_GLSL}
        void main(){ vec3 d = normalize(vD); vec3 c = skyBase(d); c = mix(vec3(dot(c, vec3(0.30, 0.52, 0.18))) * vec3(1.05, 1.0, 0.98), c, 0.50) * 1.12;
          vec3 g = (uHorizon * 0.55 + uLightCol * 0.105 * max(uLightDir.y, 0.0)) * vec3(0.90, 0.68, 0.48) + vec3(0.022, 0.012, 0.018) * uNight;
          c = mix(c, g, smoothstep(0.03, -0.08, d.y)); gl_FragColor = vec4(c * uAmb, 1.0); }`,
    });
    this.envMat = envMat; this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), envMat));

    // Terrain self-shadow height + drifting cloud shadow, marched on the GPU
    this.shadeRT = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false });
    U.uShadeTex.value = this.shadeRT.texture;
    this.shadeMat = new THREE.ShaderMaterial({
      uniforms: { ...U }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uHeightTex; uniform vec3 uLightDir; uniform float uTime, uStorm; ${NOISE_GLSL} ${COVER_GLSL}
        void main(){
          vec2 w = (vUv - 0.5) * ${WORLD.toFixed(1)}; vec2 dir = normalize(uLightDir.xz + 1e-5);
          float tanE = max(uLightDir.y, 0.02) / max(length(uLightDir.xz), 1e-3);
          float top = -60.0, t = 14.0;
          for (int i = 0; i < 70; i++) {
            vec2 uv = (w + dir * t) / ${WORLD.toFixed(1)} + 0.5;
            if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
            top = max(top, texture2D(uHeightTex, uv).r - t * tanE); t *= 1.075; t += 3.0;
          }
          float cl = cloudCover(w + uLightDir.xz / max(uLightDir.y, 0.15) * 900.0);
          gl_FragColor = vec4(max(top, 0.0) / 1200.0, 1.0 - smoothstep(0.18, 0.75, cl) * mix(0.72, 0.35, uStorm), 0.0, 1.0);
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.shadeMat);
    this.quad.frustumCulled = false; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fsScene = new THREE.Scene(); this.fsScene.add(this.quad);
    this.lx = new THREE.Vector3(); this.ly = new THREE.Vector3(); this.f = new THREE.Vector3();
  }

  get clock() { const m = Math.floor(this.hour * 60) % 1440; return `${String((m / 60) | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

  update(dt, focus, minutesPerSecond = 0.7) {
    this.hour = (this.hour + (dt * minutesPerSecond) / 60) % 24;
    U.uTime.value += dt; U.uFocus.value.copy(focus);
    const a = ((this.hour - 6.3) / 24) * Math.PI * 2, sun = U.uSunDir.value;   // rises 06:18, sets about 18:30
    sun.set(Math.cos(a), Math.sin(a) * 0.86, 0.38 * Math.sin(a) + 0.16).normalize();
    const el = Math.asin(sun.y) * 57.2958;
    let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1].e) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = clamp((el - A.e) / (B.e - A.e));
    U.uZenith.value.setRGB(...mix3(A.zen, B.zen, t)); U.uHorizon.value.setRGB(...mix3(A.hor, B.hor, t)); U.uGlow.value.setRGB(...mix3(A.glow, B.glow, t));
    U.uNight.value = smooth(5, -5, el);
    const L = U.uLightDir.value, col = U.uLightCol.value;
    if (el > -3.5) { L.copy(sun); L.y = Math.max(L.y, 0.03); L.normalize(); const c = mix3(A.sun, B.sun, t), k = smooth(-3.5, -1, el); col.setRGB(c[0] * k, c[1] * k, c[2] * k); }
    else { L.set(-0.45, 0.72, 0.52).normalize(); const k = smooth(-3.5, -9, el) * 0.80; col.setRGB(0.55 * k, 0.75 * k, 1.25 * k); }
    this.amb = lerp(A.amb, B.amb, t); this.elevation = el;
    { const k = U.uStorm.value; if (k > 0.001) { // slate skies: keep the light level, lose the colour, let a bruise of green through
        const day = lerp(0.62, 1, smooth(-12, 10, el)), f = U.uFlash.value * 0.55, g = (c, r, q, b) => { c.r = lerp(c.r, r * day + f * 0.55, k); c.g = lerp(c.g, q * day + f * 0.66, k); c.b = lerp(c.b, b * day + f * 0.95, k); };
        g(U.uZenith.value, 0.046, 0.060, 0.080); g(U.uHorizon.value, 0.165, 0.200, 0.215); U.uGlow.value.multiplyScalar(1 - k * 0.95); const w = 0.20 * day + f * 1.6; col.r = lerp(col.r, w * 0.86, k); col.g = lerp(col.g, w * 0.96, k); col.b = lerp(col.b, w * 1.12, k); L.lerp(this.f.set(-0.35, 0.86, 0.36), k).normalize(); this.amb = lerp(this.amb, 1.75, k); U.uNight.value = lerp(U.uNight.value, 0.42, k * 0.9); } }
    this.lx.set(0, 1, 0).cross(L).normalize(); this.ly.crossVectors(L, this.lx);
    this.lights.forEach((l, k) => {
      l.color.copy(col); l.intensity = 1;
      const due = k === 0 || (k === 1 ? this.frame % ((this.easy || 0) > 1 ? 4 : 2) === 1 : this.frame % 8 === 4) || this.frame < 9;
      if (!due) return;
      const { half, size, dist } = l.userData, tx = (half * 2) / size, f = this.f.copy(focus);
      if (k === 2) f.y *= 0.4;
      const u = Math.round(f.dot(this.lx) / tx) * tx, v = Math.round(f.dot(this.ly) / tx) * tx, w = f.dot(L);
      f.set(0, 0, 0).addScaledVector(this.lx, u).addScaledVector(this.ly, v).addScaledVector(L, w);
      l.target.position.copy(f); l.position.copy(f).addScaledVector(L, dist);
      l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true;
    });
    { // the ground's own shadow map, one strip at a time so no single frame pays for all of it
      const T = this.shadeRT, r = this.r, all = this.frame < 3 || Math.abs(this.hour - (this.shadeAt ?? -9)) > 0.12 || Math.abs(U.uStorm.value - (this.shadeStorm || 0)) > 0.12, n = 16, k = (this.frame >> 1) % n; if (all || this.frame % 2 === 0) { const auto = r.autoClear; r.autoClear = false; T.scissorTest = !all; T.scissor.set(0, all ? 0 : (k * 1024) / n, 1024, all ? 1024 : 1024 / n); r.setRenderTarget(T); r.render(this.fsScene, this.cam); r.setRenderTarget(null); r.autoClear = auto; if (all || k === n - 1) { this.shadeAt = this.hour; this.shadeStorm = U.uStorm.value; } } }
    if (this.envAt < 0 || Math.abs(this.hour - this.envAt) > 0.10 || Math.abs(U.uStorm.value - (this.envStorm || 0)) > 0.06) {
      this.envAt = this.hour; this.envStorm = U.uStorm.value; this.envMat.uniforms.uAmb.value = this.amb;
      const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, 0.1, 50);
      this.scene.environment = this.env.texture; old?.dispose();
    }
    this.frame++;
  }
}

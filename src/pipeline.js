// Frame pipeline: opaque HDR scene -> ambient occlusion -> volumetric clouds -> sky/water/haze composite
// -> soft particles -> bloom + light shafts -> film grade.
import * as THREE from 'three';
import { U, WORLD, SKY_GLSL, NOISE_GLSL, COVER_GLSL, CLOUD_LO, CLOUD_HI } from './lib.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const RAY = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam; uniform vec2 uRes; uniform float uNear, uFar;
varying vec2 vUv;
vec3 rayDir(vec2 uv) { vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0); return (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz; }
float viewZ(float d) { return (uNear * uFar) / ((uFar - uNear) * d - uFar); }
`;

// Tiling Perlin-Worley noise, drawn slice by slice on the GPU: R billowy base, G mid puffs, B fine wisps
function cloudVolume(r, n = 128) {
  const rt = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false }), t = rt.texture;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uZ: { value: 0 } }, vertexShader: VS, fragmentShader: /* glsl */`varying vec2 vUv; uniform float uZ;
    vec3 h33(vec3 p, float m) { p = mod(p, m); uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u); q = (q.x ^ q.y ^ q.z) * uvec3(1597334673u, 3812015801u, 2798796415u); return vec3(q) / 4294967295.0; }
    float worley(vec3 p, float f) { p *= f; vec3 c = floor(p), q = p - c; float d = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(float(x), float(y), float(z)); vec3 v = o + h33(c + o, f) - q; d = min(d, dot(v, v)); } return 1.0 - min(1.0, sqrt(d)); }
    float perlin(vec3 p, float f) { p *= f; vec3 c = floor(p), q = p - c, u = q * q * q * (q * (q * 6.0 - 15.0) + 10.0); float r = 0.0; for (int i = 0; i < 8; i++) { vec3 o = vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1)); vec3 g = h33(c + o + 0.0, f) * 2.0 - 1.0; vec3 w = mix(1.0 - u, u, o); r += dot(g, q - o) * w.x * w.y * w.z; } return r; }
    void main() { vec3 p = vec3(vUv, uZ); float pf = 0.0, a = 1.0, n = 0.0; for (int i = 0; i < 4; i++) { pf += perlin(p, 4.0 * exp2(float(i))) * a; n += a; a *= 0.55; } pf = clamp(pf / n * 1.9 + 0.5, 0.0, 1.0);
      float w1 = worley(p, 4.0), w2 = worley(p, 8.0), w3 = worley(p, 16.0), w4 = worley(p, 32.0); float wf = w1 * 0.60 + w2 * 0.27 + w3 * 0.13;
      gl_FragColor = vec4(clamp((pf - (wf - 1.0)) / (2.0 - wf), 0.0, 1.0) , w2 * 0.58 + w3 * 0.29 + w4 * 0.13, w3 * 0.62 + w4 * 0.38, 1.0); }` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; sc.add(q); for (let z = 0; z < n; z++) { m.uniforms.uZ.value = (z + 0.5) / n; r.setRenderTarget(rt, z); r.render(sc, cam); } r.setRenderTarget(null); m.dispose(); return t;
}

export class Pipeline {
  constructor(renderer, scene, fx, camera) {
    Object.assign(this, { r: renderer, scene, fx, camera, scale: 1, quality: 2, frame: 0 });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.look = { speed: 0, focus: 0, damage: 0, fade: 0, flash: 0, dof: 0, dofAt: 5 };
    const cu = this.cu = {
      tDepth: { value: null }, uInvProj: { value: camera.projectionMatrixInverse }, uCamWorld: { value: camera.matrixWorld }, uCam: { value: new THREE.Vector3() },
      uRes: { value: new THREE.Vector2() }, uNear: { value: camera.near }, uFar: { value: camera.far }, uProj: { value: camera.projectionMatrix }, uView: { value: camera.matrixWorldInverse },
      uFrame: { value: 0 },
    };
    const sm = (frag, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms: { ...U, ...cu, ...uniforms }, depthTest: false, depthWrite: false, ...extra });

    this.aoMat = sm(/* glsl */`${RAY} uniform float uFrame; ${NOISE_GLSL}
      vec3 vp(vec2 uv) { uv = (floor(uv * uRes) + 0.5) / uRes; float d = texture2D(tDepth, uv).r; vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
      void main() {
        // Sample at texel centres: this pass is half size, so its own centres fall on texel edges and flip with rounding
        vec2 px = 1.0 / uRes, uv0 = (floor(vUv * uRes - 0.25) + 0.5) * px;
        float d0 = texture2D(tDepth, uv0).r; if (d0 >= 1.0) { gl_FragColor = vec4(1.0); return; }
        vec3 p = vp(uv0);
        vec3 l = p - vp(uv0 - vec2(px.x, 0.0)), r = vp(uv0 + vec2(px.x, 0.0)) - p, b = p - vp(uv0 - vec2(0.0, px.y)), t = vp(uv0 + vec2(0.0, px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float rad = clamp(-p.z * 0.06, 0.5, 9.0), sr = clamp(rad / -p.z * 0.9, 0.004, 0.10), a = ign(gl_FragCoord.xy) * 6.2832, o = 0.0;
        for (int i = 0; i < 12; i++) {
          float k = (float(i) + 0.6) / 12.0, an = a + float(i) * 2.39996; vec2 off = vec2(cos(an), sin(an) * uRes.x / uRes.y) * sr * sqrt(k);
          vec3 q = vp(uv0 + off) - p; float len = length(q) + 1e-4;
          o += max(0.0, dot(n, q / len) - 0.12) * smoothstep(rad * 1.6, rad * 0.3, len);
        }
        gl_FragColor = vec4(clamp(1.0 - o / 12.0 * 2.5, 0.0, 1.0));
      }`);
    this.aoBlur = sm(/* glsl */`uniform sampler2D tAO, tDepth; uniform vec2 uDir; uniform float uNear, uFar; varying vec2 vUv;
      float z(vec2 u) { float d = texture2D(tDepth, u).r; return (uNear * uFar) / (uFar - (uFar - uNear) * d); }
      void main() { float c = z(vUv), s = 0.0, w = 0.0;
        for (int i = -3; i <= 3; i++) { vec2 u = vUv + uDir * float(i); float k = exp(-abs(z(u) - c) / (0.03 * c + 0.05)) * (1.0 - abs(float(i)) * 0.2); s += texture2D(tAO, u).r * k; w += k; }
        gl_FragColor = vec4(s / w); }`, { tAO: { value: null }, uDir: { value: new THREE.Vector2() } });

    this.cloudMat = sm(/* glsl */`precision highp sampler3D; ${RAY} ${SKY_GLSL} ${NOISE_GLSL} ${COVER_GLSL}
      uniform sampler3D tVol; uniform sampler2D tPrev; uniform mat4 uPrevVP; uniform float uFrame, uBlend; uniform int uSteps;
      const float LO = ${CLOUD_LO.toFixed(1)}, HI = ${CLOUD_HI.toFixed(1)};
      float rm(float v, float a, float b) { return clamp((v - a) / (b - a), 0.0, 1.0); }
      // Flat bases, cauliflower tops: the more cover there is, the taller the cloud grows
      float dens(vec3 p, bool fine) {
        float h = (p.y - LO) / (HI - LO); if (h <= 0.0 || h >= 1.0) return 0.0;
        float cov = cloudCover(p.xz); if (cov < 0.02) return 0.0;
        float top = mix(0.16, 0.98, cov * cov) * mix(1.0, 0.62, uStorm), hh = h / top; if (hh >= 1.0) return 0.0;
        vec3 q = p + vec3(uTime * 9.0, 0.0, uTime * 3.0); q.xz += h * vec2(110.0, 40.0);
        float base = textureLod(tVol, q / vec3(1750.0, 1350.0, 1750.0), 0.0).r, puff = textureLod(tVol, q.zxy / 690.0, 0.0).g; base = base * 0.62 + puff * 0.50;
        float prof = smoothstep(0.0, 0.10, hh) * (1.0 - smoothstep(0.30, 1.0, hh) * 0.62);
        float d = rm(base * mix(0.72, 1.0, prof), 1.0 - cov * 0.66 * prof - 0.06, 1.02 - cov * 0.20); if (d <= 0.0) return 0.0;
        if (fine) { float e1 = textureLod(tVol, q / 255.0 - vec3(0.0, uTime * 0.006, 0.0), 0.0).g, e2 = textureLod(tVol, q.yzx / 82.0, 0.0).b, e = e1 * 0.68 + e2 * 0.32; e = mix(e, 1.0 - e, smoothstep(0.22, 0.02, hh)); d = rm(d, (1.0 - e) * 0.58 * (1.0 - d * 0.55), 1.0); }
        return d * mix(0.75, 1.25, hh);
      }
      float hg(float mu, float g) { float k = 1.0 + g * g - 2.0 * g * mu; return (1.0 - g * g) / (k * sqrt(k)); }
      void main() {
        vec3 rd = normalize(rayDir(vUv)), ro = uCam; float d = texture2D(tDepth, vUv).r, tMax = 16000.0;
        if (d < 1.0) { vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); float l = length(v.xyz / v.w); if (l > 40.0) tMax = l; }
        float a = (LO - ro.y) / rd.y, b = (HI - ro.y) / rd.y; float t0 = min(a, b), t1 = max(a, b);
        if (abs(rd.y) < 1e-4) { t0 = ro.y > LO && ro.y < HI ? 0.0 : 1e9; t1 = 9000.0; }
        t0 = max(t0, 0.0); t1 = min(t1, tMax); if (rd.y < 0.0) t1 = min(t1, -ro.y / rd.y);
        vec3 col = vec3(0.0); float T = 1.0, avg = 0.0, wsum = 0.0;
        if (t1 > t0 && t0 < 13000.0) {
          float st0 = 1500.0 / float(uSteps) * (1.0 + t0 * 0.00022), t = t0 + st0 * ign(gl_FragCoord.xy + 5.588238 * uFrame), mu = dot(rd, uLightDir), miss = 0.0;
          float p1 = hg(mu, 0.72) * 0.55 + hg(mu, -0.18) * 0.45, p2 = hg(mu, 0.36) * 0.6 + 0.4, p3 = 1.0;
          vec3 aTop = mix(uHorizon, uZenith, 0.55) * 1.25 + vec3(0.012, 0.009, 0.018) * uNight, aLow = uHorizon * 0.62 + uGlow * 0.05 + vec3(0.030, 0.018, 0.012) * uNight * (1.0 - uStorm);
          for (int i = 0; i < uSteps * 2; i++) {
            if (T < 0.015 || t > t1) break;
            vec3 p = ro + rd * t; float st = st0 * (1.0 + (t - t0) * 0.00030); if (dens(p, false) <= 0.0) { miss += 1.0; t += st * (miss > 2.0 ? 2.4 : 1.2); continue; }
            if (miss > 2.0) { t -= st * 1.3; miss = 0.0; continue; } miss = 0.0;
            float k = dens(p, true) * smoothstep(15.0, 190.0, t);
            if (k > 0.0) {
              float od = 0.0, lj = 0.55 + 0.9 * fract(ign(gl_FragCoord.xy * 1.37 + 11.0) + uFrame * 0.618), s = 26.0 * lj, x = s * 0.5; for (int j = 0; j < 4; j++) { if (j > 2 && uStorm > 0.5) break; od += dens(p + uLightDir * x, j < 2) * s; x += s * 0.5; s *= 2.1; x += s * 0.5; }
              float hh = rm(p.y, LO, HI); od *= 0.030;
              vec3 sun = uLightCol * (exp(-od) * p1 * 0.62 + exp(-od * 0.38) * p2 * 0.34 + exp(-od * 0.12) * p3 * 0.16) * (1.0 - 0.55 * exp(-k * st * 0.10) * (0.5 - 0.5 * mu));
              float sky = mix(0.42, 1.0, smoothstep(0.0, 0.55, hh)) * (0.62 + 0.38 * exp(-k * 2.2));
              vec3 L = sun * 0.62 + mix(aLow, aTop, smoothstep(0.02, 0.5, hh)) * sky + vec3(0.62, 0.74, 1.1) * uFlash * (0.35 + 1.3 * exp(-od * 0.3));
              float dT = exp(-k * st * 0.030), w = T * (1.0 - dT); col += L * w; avg += t * w; wsum += w; T *= dT;
            }
            t += st;
          }
          if (T < 0.015) T = 0.0;
        }
        float mt = wsum > 0.0 ? avg / wsum : max(t0, 3000.0);
        if (wsum > 0.0) { float f = 1.0 - exp(-max(mt - 1500.0, 0.0) / mix(7200.0, 4200.0, uStorm)); col = mix(col, skyBase(normalize(vec3(rd.x, max(rd.y, 0.02), rd.z))) * (1.0 - T), f); }
        vec4 cur = vec4(col, T);
        vec4 pc = uPrevVP * vec4(ro + rd * mt, 1.0); vec2 pu = pc.xy / pc.w * 0.5 + 0.5;
        if (uBlend > 0.0 && pc.w > 0.0 && all(greaterThan(pu, vec2(0.0))) && all(lessThan(pu, vec2(1.0)))) cur = mix(cur, texture2D(tPrev, pu), uBlend);
        gl_FragColor = cur;
      }`, { tVol: { value: cloudVolume(this.r) }, tPrev: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uBlend: { value: 0 }, uSteps: { value: 34 } });

    this.compMat = sm(/* glsl */`${RAY} ${SKY_GLSL} ${NOISE_GLSL}
      uniform sampler2D tScene, tAO, tCloud, uHeightTex; uniform mat4 uProj, uView; uniform float uFrame; uniform int uSSR;
      vec3 stars(vec3 d) {
        if (d.y < 0.0 || uNight < 0.05) return vec3(0.0);
        vec2 u = d.xz / (1.0 + d.y) * 190.0; vec2 c = floor(u); vec3 h = h23(c); vec2 q = fract(u) - 0.5 - (h.xy - 0.5) * 0.7;
        float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h.y * 4.0) + h.x * 40.0);
        float s = smoothstep(0.09, 0.0, length(q)) * step(0.86, h.z) * (0.3 + h.x * 1.6) * tw;
        float mw = texture2D(uNoiseTex, u / 260.0).r * exp(-pow((d.x * 0.7 + d.z * 0.5 - 0.1) * 2.6, 2.0));
        return (vec3(0.8, 0.9, 1.15) * s + vec3(0.030, 0.026, 0.050) * mw * mw * 3.0) * uNight * (1.0 - uStorm) * smoothstep(0.0, 0.25, d.y);
      }
      vec3 sky(vec3 d, float disc) {
        vec3 c = skyBase(d); float s = dot(d, uSunDir);
        c += uGlow * smoothstep(0.99985, 0.99996, s) * 40.0 * (1.0 - uStorm) * disc * smoothstep(-0.03, 0.01, d.y);
        vec3 m = normalize(vec3(-0.45, 0.72, 0.52)); float mm = dot(d, m);
        vec2 mu = vec2(dot(d, normalize(cross(m, vec3(0.0, 1.0, 0.0)))), d.y - m.y) * 40.0;
        c += uNight * (1.0 - uStorm) * disc * vec3(0.9, 0.95, 1.05) * smoothstep(0.99945, 0.99955, mm) * (0.65 + 0.6 * texture2D(uNoiseTex, mu * 0.18).r) * 1.4;
        c += uNight * (1.0 - uStorm) * vec3(0.05, 0.07, 0.11) * pow(max(mm, 0.0), 90.0);
        return c + stars(d) * disc;
      }
      float haze(vec3 ro, vec3 rd, float t) {
        float H = 230.0, k = rd.y / H, y = max(ro.y, 0.0);
        float od = abs(k) < 1e-5 ? t : (1.0 - exp(-clamp(k * t, -30.0, 30.0))) / k;
        return 1.0 - exp(-(0.000098 * exp(-y / H) * od + 0.000012 * t));
      }
      vec3 hazeCol(vec3 rd) { vec3 d = normalize(vec3(rd.x, abs(rd.y) * 0.35 + 0.02, rd.z)); return skyBase(d) * 0.94 + vec3(0.030, 0.012, 0.030) * uNight * 0.35; }
      float waveH(vec2 p, float t) {
        float h = 0.0;
        h += sin(dot(p, vec2(0.86, 0.50)) * 0.085 + t * 0.92) * 0.46; h += sin(dot(p, vec2(0.40, -0.92)) * 0.140 + t * 1.17) * 0.24;
        h += sin(dot(p, vec2(0.98, -0.18)) * 0.270 + t * 1.63) * 0.13; h += sin(dot(p, vec2(-0.60, 0.80)) * 0.520 + t * 2.26) * 0.055;
        return h;
      }
      vec3 waveN(vec2 p, float t, float dist) {
        float e = 0.25, k = exp(-dist / 1400.0);
        float h = waveH(p, t); vec2 g = vec2(waveH(p + vec2(e, 0.0), t) - h, waveH(p + vec2(0.0, e), t) - h) / e * k;
        vec2 u = p / 23.0, v = p / 61.0; float q = 1.0 / 512.0;
        vec2 a1 = u + vec2(t * 0.021, t * 0.013), a2 = v * mat2(0.8, 0.6, -0.6, 0.8) - vec2(t * 0.011, -t * 0.009);
        #define DN(uv, s) (vec2(texture2D(uNoiseTex, uv + vec2(q, 0.0)).g - texture2D(uNoiseTex, uv - vec2(q, 0.0)).g, texture2D(uNoiseTex, uv + vec2(0.0, q)).g - texture2D(uNoiseTex, uv - vec2(0.0, q)).g) * s)
        g += DN(a1, 1.05) + DN(a2, 1.15) + DN(p / 7.0 + vec2(-t * 0.05, t * 0.04), 0.75 * exp(-dist / 160.0));
        return normalize(vec3(-g.x, 1.0, -g.y));
      }
      vec3 ssr(vec3 p, vec3 r, out float hit) {
        hit = 0.0; vec3 o = (uView * vec4(p, 1.0)).xyz, d = (uView * vec4(r, 0.0)).xyz; float t = 1.5 + length(o) * 0.012, prev = 0.0; float jit = ign(gl_FragCoord.xy + uFrame * 5.3);
        t *= 0.7 + jit * 0.6;
        for (int i = 0; i < uSSR; i++) {
          vec3 q = o + d * t; if (q.z > -uNear) break; vec4 c = uProj * vec4(q, 1.0); vec2 u = c.xy / c.w * 0.5 + 0.5;
          if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) break;
          float dz = texture2D(tDepth, u).r; float z = viewZ(dz);
          if (dz < 1.0 && q.z < z && q.z > z - max(4.0, (t - prev) * 2.0)) {
            float a = prev, b = t; for (int j = 0; j < 5; j++) { float m = (a + b) * 0.5; vec3 k = o + d * m; vec4 e = uProj * vec4(k, 1.0); vec2 w = e.xy / e.w * 0.5 + 0.5; if (k.z < viewZ(texture2D(tDepth, w).r)) { b = m; u = w; } else a = m; }
            vec2 ed = smoothstep(vec2(0.0), vec2(0.08), u) * smoothstep(vec2(1.0), vec2(0.92), u); hit = ed.x * ed.y; return min(texture2D(tScene, u).rgb, vec3(12.0));
          }
          prev = t; t *= 1.27; t += 0.4;
        }
        return vec3(0.0);
      }
      void main() {
        vec3 rd = normalize(rayDir(vUv)), ro = uCam; float d = texture2D(tDepth, vUv).r; float dist = 1e5;
        vec3 col;
        if (d < 1.0) { vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); dist = length(v.xyz / v.w); col = texture2D(tScene, vUv).rgb * mix(1.0, texture2D(tAO, vUv).r, 0.85); }
        else col = sky(rd, 1.0);
        float tw = -1.0;
        if (rd.y < -0.0004 && ro.y > 0.0) {
          tw = -ro.y / rd.y;
          if (tw < 900.0 && tw - 6.0 < dist) { float a = max(0.0, (0.9 - ro.y) / rd.y), b = (-0.9 - ro.y) / rd.y; for (int i = 0; i < 11; i++) { float m = (a + b) * 0.5; vec3 p = ro + rd * m; if (p.y > waveH(p.xz, uTime)) a = m; else b = m; } tw = mix(b, tw, smoothstep(500.0, 900.0, tw)); }
        }
        if (tw > 0.0 && tw < dist && tw < 60000.0) {
          vec3 p = ro + rd * tw; vec3 n = waveN(p.xz, uTime, tw); vec3 V = -rd;
          vec2 huv = p.xz / ${WORLD.toFixed(1)} + 0.5; bool inW = all(greaterThan(huv, vec2(0.0))) && all(lessThan(huv, vec2(1.0)));
          float bed = inW ? texture2D(uHeightTex, huv).r : -42.0; float depth = max(0.0, -bed + p.y);
          vec2 ru = vUv + n.xz * vec2(0.03, 0.05) * clamp(depth * 0.4, 0.0, 1.0) / (1.0 + tw * 0.02);
          float rz = texture2D(tDepth, ru).r; vec3 below; float path;
          vec4 rv = uInvProj * vec4(ru * 2.0 - 1.0, rz * 2.0 - 1.0, 1.0); float rl = length(rv.xyz / rv.w);
          if (rz < 1.0 && rl > tw) { below = texture2D(tScene, ru).rgb; path = min(rl - tw, depth / max(-rd.y, 0.25) + 2.0); } else { below = vec3(0.0); path = 80.0; }
          vec3 sunL = uLightCol * max(uLightDir.y, 0.0);
          vec3 amb = mix(uHorizon, uZenith, 0.5);
          vec3 ext = vec3(0.34, 0.075, 0.055); vec3 Tr = exp(-ext * path);
          vec3 deep = vec3(0.005, 0.027, 0.040), shallow = vec3(0.030, 0.165, 0.165);
          vec3 scat = mix(shallow, deep, smoothstep(0.0, 24.0, depth)) * (sunL * 0.42 + amb * 1.4);
          float crest = clamp(waveH(p.xz, uTime) * 0.9 + 0.35, 0.0, 1.0) * exp(-tw / 500.0);
          scat += vec3(0.010, 0.105, 0.088) * uLightCol * crest * pow(max(dot(rd, uLightDir), 0.0), 3.0) * 0.9;
          vec3 body = below * Tr + scat * (1.0 - Tr);
          float F = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0); F = min(F, 0.92);
          vec3 R = reflect(rd, n); R.y = abs(R.y) + 0.01; R = normalize(R);
          vec3 refl = skyBase(R); float hit = 0.0; if (tw < 3500.0) { vec3 s = ssr(p, R, hit); refl = mix(refl, s, hit); }
          vec4 cl = texture2D(tCloud, vec2(vUv.x, clamp(1.0 - vUv.y, 0.0, 1.0)));
          vec3 Hh = normalize(V + uLightDir); float ro2 = mix(0.018, 0.05, smoothstep(0.0, 2500.0, tw)); float nh = max(dot(n, Hh), 0.0);
          float a2 = ro2 * ro2; float den = nh * nh * (a2 - 1.0) + 1.0; float spec = a2 / (3.14159 * den * den) * 0.25;
          col = mix(body, refl, F) + uLightCol * min(spec, 60.0) * F * 1.6 * (1.0 - hit);
          float fn = texture2D(uNoiseTex, p.xz / 13.0 + vec2(uTime * 0.02, 0.0)).g, fn2 = texture2D(uNoiseTex, p.xz / 4.1 - vec2(uTime * 0.03, 0.01)).b;
          float sw = sin(depth * 2.6 - uTime * 1.05 + fn * 5.0) * 0.5 + 0.5;
          float foam = smoothstep(2.1, 0.0, depth) * smoothstep(0.35, 0.9, sw * 0.7 + fn * 0.6) + smoothstep(0.16, 0.0, depth) * 0.7;
          foam += smoothstep(0.66, 1.05, waveH(p.xz, uTime) + (fn - 0.5) * 0.9) * 0.40 * exp(-tw / 500.0);
          { float l1 = texture2D(uNoiseTex, p.xz / 11.0 + vec2(uTime * 0.012, -uTime * 0.006)).g, l2 = texture2D(uNoiseTex, p.zx / 5.7 - vec2(uTime * 0.010, uTime * 0.014)).g, l3 = texture2D(uNoiseTex, p.xz / 1.9 + fn * 0.05).g; float web = max(1.0 - smoothstep(0.015, 0.10, abs(l1 * 0.6 + l2 * 0.4 - 0.5)), 0.85 - 0.85 * smoothstep(0.02, 0.09, abs(l2 * 0.55 + l3 * 0.45 - 0.5))); foam *= mix(web, 0.75 + 0.5 * l3, smoothstep(0.62, 1.20, foam + (l3 - 0.5) * 0.9 + (l1 - 0.5) * 0.8)); } col = mix(col, vec3(0.74) * (sunL * 0.32 + amb * 1.0) * (0.86 + 0.28 * fn), clamp(foam, 0.0, 0.86));
          dist = tw;
        }
        if (dist < 9e4) { float f = haze(ro, rd, dist); vec3 hc = hazeCol(rd); col = mix(col, hc, f); }
        else if (rd.y < 0.02) col = mix(col, hazeCol(rd), smoothstep(0.02, -0.01, rd.y));
        vec2 cp = 1.1 / vec2(textureSize(tCloud, 0)); vec4 cl = (texture2D(tCloud, vUv + cp * vec2(0.9, 0.4)) + texture2D(tCloud, vUv + cp * vec2(-0.4, 0.9)) + texture2D(tCloud, vUv + cp * vec2(-0.9, -0.4)) + texture2D(tCloud, vUv + cp * vec2(0.4, -0.9))) * 0.25; if (dist > 40.0) col = col * cl.a + cl.rgb;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`, { tScene: { value: null }, tAO: { value: null }, tCloud: { value: null }, uSSR: { value: 26 } });

    this.taaMat = sm(/* glsl */`${RAY} uniform sampler2D tIn, tHist; uniform mat4 uPrevVP, uCurVP; uniform vec3 uHero, uHeroD; uniform float uKeep;
      vec3 tm(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); } vec3 itm(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004); }
      vec3 cub(vec2 uv) { vec2 sp = uv * uRes, t1 = floor(sp - 0.5) + 0.5, f = sp - t1, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, o = w2 / w12, a = (t1 - 1.0) / uRes, b = (t1 + o) / uRes, c = (t1 + 2.0) / uRes;
        vec4 r = vec4(0.0); r += vec4(texture2D(tHist, vec2(b.x, a.y)).rgb, 1.0) * w12.x * w0.y; r += vec4(texture2D(tHist, vec2(a.x, b.y)).rgb, 1.0) * w0.x * w12.y; r += vec4(texture2D(tHist, b).rgb, 1.0) * w12.x * w12.y; r += vec4(texture2D(tHist, vec2(c.x, b.y)).rgb, 1.0) * w3.x * w12.y; r += vec4(texture2D(tHist, vec2(b.x, c.y)).rgb, 1.0) * w12.x * w3.y; return max(r.rgb / r.a, 0.0); }
      void main() {
        vec2 px = 1.0 / uRes; vec3 cur = tm(texture2D(tIn, vUv).rgb), m = vec3(0.0), m2 = vec3(0.0); float dn = 1.0; vec2 at = vUv;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = vUv + vec2(float(x), float(y)) * px; vec3 c = tm(texture2D(tIn, u).rgb); m += c; m2 += c * c; float d = texture2D(tDepth, u).r; if (d < dn) { dn = d; at = u; } }
        m /= 9.0; m2 = sqrt(max(m2 / 9.0 - m * m, 0.0));
        vec3 rd = normalize(rayDir(at)); float dist = 9000.0; if (dn < 1.0) { vec4 v = uInvProj * vec4(at * 2.0 - 1.0, dn * 2.0 - 1.0, 1.0); dist = length(v.xyz / v.w); }
        if (rd.y < -0.0004 && uCam.y > 0.0) dist = min(dist, -uCam.y / rd.y);
        vec3 wp = uCam + rd * dist; float hero = step(distance(wp, uHero), 3.4); vec4 a = uCurVP * vec4(wp, 1.0), b = uPrevVP * vec4(wp - uHeroD * hero, 1.0);
        vec2 hv = vUv + (b.xy / b.w - a.xy / a.w) * 0.5; float k = uKeep;
        if (b.w <= 0.0 || hv.x < 0.0 || hv.y < 0.0 || hv.x > 1.0 || hv.y > 1.0) k = 0.0;
        vec3 h = tm(cub(hv)), g = mix(1.25, 0.85, hero) * m2, q = clamp(h, m - g, m + g); float sp = length((hv - vUv) * uRes);
        k *= mix(1.0, 0.90, clamp(sp / 24.0, 0.0, 1.0)) * mix(1.0, 0.86, hero);
        gl_FragColor = vec4(itm(mix(cur, q, k)), 1.0);
      }`, { tIn: { value: null }, tHist: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uCurVP: { value: new THREE.Matrix4() }, uHero: { value: new THREE.Vector3() }, uHeroD: { value: new THREE.Vector3() }, uKeep: { value: 0 } });
    this.hero = new THREE.Vector3(); this.heroPrev = new THREE.Vector3();

    this.brightMat = sm(`uniform sampler2D tIn; uniform vec2 uPx; varying vec2 vUv;
      vec3 s(vec2 o){ vec3 c = min(texture2D(tIn, vUv + o * uPx).rgb, vec3(30.0)); return c / (1.0 + max(c.r, max(c.g, c.b))); }
      void main(){ vec3 c = (s(vec2(0.0)) * 4.0 + s(vec2(1.0)) + s(vec2(-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0))) / 8.0; c = c / max(1.0 - max(c.r, max(c.g, c.b)), 0.03);
        float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.75, 2.2, l), 1.0); }`, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.downMat = sm(`uniform sampler2D tIn; uniform vec2 uPx; varying vec2 vUv; void main(){ vec3 c = texture2D(tIn, vUv).rgb * 4.0;
      c += texture2D(tIn, vUv + uPx).rgb + texture2D(tIn, vUv - uPx).rgb + texture2D(tIn, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tIn, vUv + vec2(-uPx.x, uPx.y)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.upMat = sm(`uniform sampler2D tIn; uniform vec2 uPx; varying vec2 vUv; void main(){ vec3 c = vec3(0.0);
      c += texture2D(tIn, vUv + vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tIn, vUv - vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tIn, vUv + vec2(0.0, uPx.y * 2.0)).rgb + texture2D(tIn, vUv - vec2(0.0, uPx.y * 2.0)).rgb;
      c += 2.0 * (texture2D(tIn, vUv + uPx).rgb + texture2D(tIn, vUv - uPx).rgb + texture2D(tIn, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tIn, vUv + vec2(-uPx.x, uPx.y)).rgb); gl_FragColor = vec4(c / 12.0 * 0.82, 1.0); }`,
      { tIn: { value: null }, uPx: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.rayMat = sm(/* glsl */`uniform sampler2D tDepth, tCloud; uniform vec2 uSunUv; uniform float uAmt; ${NOISE_GLSL} varying vec2 vUv;
      void main(){ vec2 d = (uSunUv - vUv) / 14.0; vec2 u = vUv + d * ign(gl_FragCoord.xy); float s = 0.0, w = 1.0;
        for (int i = 0; i < 14; i++) { float k = step(1.0, texture2D(tDepth, u).r) * texture2D(tCloud, u).a; vec2 q = (u - uSunUv) * vec2(1.6, 1.0); s += k * w * exp(-dot(q, q) * 5.0); w *= 0.918; u += d; }
        vec2 e = (vUv - uSunUv) * vec2(1.6, 1.0); gl_FragColor = vec4(vec3(s / 14.0 * uAmt * (0.10 + 0.90 * exp(-dot(e, e) * 3.6))), 1.0); }`, { tCloud: { value: null }, uSunUv: { value: new THREE.Vector2() }, uAmt: { value: 0 } });

    this.finalMat = sm(/* glsl */`uniform sampler2D tIn, tSoft, tBloom, tRays; uniform vec2 uRes, uSunUv; uniform vec3 uGlow; uniform float uStop, uTime, uSpeed, uFocusAmt, uDamage, uFade, uFlash, uFlare, uNight, uDof, uDofAt, uNear, uFar; uniform sampler2D tDepth; ${NOISE_GLSL} varying vec2 vUv;
      float lz(vec2 u) { float d = texture2D(tDepth, u).r; return uNear * uFar / (uFar - d * (uFar - uNear)); }
      float coc(float z) { return clamp((1.0 - uDofAt / z) * (z > uDofAt ? 1.0 : 0.8), -1.0, 1.0) * uDof; }
      vec3 aces(vec3 v) { v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081; v = a / b;
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0); }
      vec3 flare(vec2 uv) { vec3 c = vec3(0.0); vec2 ax = vec2(uRes.x / uRes.y, 1.0); vec2 s = uSunUv - 0.5;
        for (int i = 0; i < 5; i++) { float k = -0.35 - float(i) * 0.32; vec2 q = (uv - 0.5 - s * k) * ax; float r = 0.03 + 0.035 * h11(float(i) + 2.0); float g = smoothstep(r, r * 0.75, length(q)) * 0.05 + smoothstep(r * 0.16, 0.0, abs(length(q) - r * 0.9)) * 0.05;
          c += g * (0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + float(i) * 1.3)); }
        vec2 st = (uv - uSunUv) * ax; c += vec3(1.0, 0.62, 0.35) * exp(-abs(st.y) * 130.0) * exp(-abs(st.x) * 2.6) * 0.30; return c; }
      void main() {
        vec2 c = vUv - 0.5; float r2 = dot(c, c); vec3 col = vec3(0.0);
        float blur = (uSpeed * 0.055 + uFocusAmt * 0.012) * smoothstep(0.03, 0.40, r2); float j = ign(gl_FragCoord.xy + uTime * 60.0);
        float ca = 0.0005 + uSpeed * 0.0020 + uDamage * 0.008;
        if (blur > 0.0006) { for (int i = 0; i < 9; i++) { float k = (float(i) + j) / 9.0 * blur; vec2 u = vUv - c * k; col += texture2D(tIn, u).rgb; } col /= 9.0; }
        else if (uDof > 0.01) { float c0 = abs(coc(lz(vUv))), W = 0.0; j *= 0.55; float R = 0.0135; for (int i = 0; i < 26; i++) { float a = (float(i) + j) * 2.39996, r = sqrt((float(i) + 0.5) / 26.0) * R; vec2 u = vUv + vec2(cos(a), sin(a)) * r * vec2(uRes.y / uRes.x, 1.0); float cs = abs(coc(lz(u))); float w = smoothstep(r * 0.55, r * 1.05, max(cs, 0.0) * R) * (lz(u) > lz(vUv) + 0.4 ? smoothstep(0.0, 0.25, c0) : 1.0) + (i == 0 ? 0.02 : 0.0); vec3 q = min(mix(texture2D(tIn, u).rgb, texture2D(tSoft, u).rgb, smoothstep(0.08, 0.30, cs)), vec3(14.0)); col += q * w; W += w; } col = mix(texture2D(tIn, vUv).rgb, col / max(W, 1e-3), clamp(max(c0 * 6.0, W * 0.35), 0.0, 1.0)); blur = 0.01; }
        else col = vec3(texture2D(tIn, vUv + c * ca * r2 * 6.0).r, texture2D(tIn, vUv).g, texture2D(tIn, vUv - c * ca * r2 * 6.0).b);
        { vec2 e = 1.0 / uRes; vec3 a1 = texture2D(tIn, vUv + vec2(e.x, 0.0)).rgb, a2 = texture2D(tIn, vUv - vec2(e.x, 0.0)).rgb, a3 = texture2D(tIn, vUv + vec2(0.0, e.y)).rgb, a4 = texture2D(tIn, vUv - vec2(0.0, e.y)).rgb; vec3 lo = min(col, min(min(a1, a2), min(a3, a4))), hi = max(col, max(max(a1, a2), max(a3, a4))); col = clamp(col + (col * 4.0 - a1 - a2 - a3 - a4) * 0.16 * smoothstep(0.002, 0.0, blur), lo * 0.8, hi * 1.15); }
        col += texture2D(tBloom, vUv).rgb * mix(0.115, 0.070, uStop);
        col += uGlow * texture2D(tRays, vUv).r + uGlow * flare(vUv) * uFlare;
        col *= mix(1.02, 1.75, uNight);
        col *= 1.0 - smoothstep(0.12, 0.72, r2) * (0.42 + uFocusAmt * 0.4);
        col = max(col - 0.020 * uStop, 0.0); col = aces(col * mix(1.30, 0.98, uStop));
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, mix(0.80, 1.07, smoothstep(0.0, 0.32, l)));
        col = mix(col, col * col * (3.0 - 2.0 * col), mix(0.26, 0.42, uStop));
        col += (vec3(0.012, 0.016, 0.026) * (1.0 - l) + vec3(0.030, 0.012, -0.015) * l) * 0.22;
        vec3 fo = vec3(l) * vec3(0.52, 0.72, 0.95); float warm = smoothstep(0.10, 0.45, col.r - col.b); col = mix(col, mix(fo, col * vec3(1.35, 1.12, 0.6), warm), uFocusAmt * 0.75);
        col = mix(col, vec3(0.55, 0.02, 0.02), uDamage * smoothstep(0.10, 0.55, r2) * 0.85);
        col = pow(max(col, 0.0), vec3(1.0 / 2.2)); col += (h21(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.022;
        col = mix(col, vec3(1.0), uFlash); gl_FragColor = vec4(col * (1.0 - uFade), 1.0);
      }`, { tIn: { value: null }, tSoft: { value: null }, tBloom: { value: null }, tRays: { value: null }, uSunUv: this.rayMat.uniforms.uSunUv, uSpeed: { value: 0 }, uFocusAmt: { value: 0 }, uDamage: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uFlare: { value: 0 }, uStop: { value: 0 }, uDof: { value: 0 }, uDofAt: { value: 5 } });
    this.prevVP = new THREE.Matrix4(); this.v = new THREE.Vector3();
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    const W = Math.max(2, Math.round(w * dpr * this.scale)), H2 = Math.max(2, Math.round(h * dpr * this.scale));
    if (W === this.W && H2 === this.H) return;
    this.W = W; this.H = H2;
    for (const t of this.targets || []) t.dispose();
    const mk = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    const depth = new THREE.DepthTexture(W, H2); depth.type = THREE.UnsignedIntType;
    this.rtScene = mk(W, H2, { depthBuffer: true, depthTexture: depth, samples: 0 });
    this.rtHdr = mk(W, H2);
    const low = { type: THREE.UnsignedByteType, format: THREE.RedFormat };
    this.ao = [mk(W / 2, H2 / 2, low), mk(W / 2, H2 / 2, low)];
    const cd = this.quality > 1 ? 3 : 4; this.raysOff = false; this.cl = [mk(W / cd, H2 / cd), mk(W / cd, H2 / cd)];
    this.hist = [mk(W, H2), mk(W, H2)]; this.bl = []; for (let i = 1; i <= 6; i++) this.bl.push(mk(W >> i, H2 >> i));
    this.rays = mk(W / 4, H2 / 4); this.soft = [mk(W / 2, H2 / 2), mk(W / 4, H2 / 4)];
    this.targets = [this.rtScene, this.rtHdr, ...this.ao, ...this.cl, ...this.hist, ...this.bl, ...this.soft, this.rays];
    this.frame = 0;
  }
  pass(mat, target, clear = false) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.autoClear = clear; this.r.render(this.qs, this.qc); }

  render() {
    const { r, camera, cu } = this, q = this.quality;
    camera.updateMatrixWorld(); cu.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    cu.uNear.value = camera.near; cu.uFar.value = camera.far; cu.uFrame.value = this.frame % 64;
    const VP = this.vp || (this.vp = new THREE.Matrix4()); VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const cutNow = this.cut || this.frame < 1;
    { const hal = (i, b) => { let f = 1, o = 0; while (i > 0) { f /= b; o += f * (i % b); i = Math.floor(i / b); } return o - 0.5; }, i = (this.frame % 8) + 1, e = camera.projectionMatrix.elements; e[8] += (hal(i, 2) * 2) / this.W; e[9] += (hal(i, 3) * 2) / this.H; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
    r.autoClear = true; r.setRenderTarget(this.rtScene); r.render(this.scene, camera);
    cu.tDepth.value = this.rtScene.depthTexture;
    cu.uRes.value.set(this.W, this.H);
    const easy = this.easy || 0; if (easy < 2) {
      this.pass(this.aoMat, this.ao[0]); const bu = this.aoBlur.uniforms; bu.tAO.value = this.ao[0].texture; bu.uDir.value.set(2 / this.W, 0); this.pass(this.aoBlur, this.ao[1]);
      bu.tAO.value = this.ao[1].texture; bu.uDir.value.set(0, 2 / this.H); this.pass(this.aoBlur, this.ao[0]);
    }

    const c = this.cloudMat.uniforms; c.uSteps.value = Math.round([14, 20, 26][q] * [1, 0.8, 0.65, 0.5][easy] * (1 - 0.4 * U.uStorm.value)); c.tPrev.value = this.cl[1].texture; c.uPrevVP.value.copy(this.prevVP);
    c.uBlend.value = this.frame > 1 && !this.cut ? 0.86 : 0; this.cut = false;
    this.pass(this.cloudMat, this.cl[0]); this.cl.reverse();       // cl[1] now holds the latest

    const m = this.compMat.uniforms; m.tScene.value = this.rtScene.texture; m.tAO.value = easy < 2 ? this.ao[0].texture : (this.white ||= (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })()); m.tCloud.value = this.cl[1].texture; m.uSSR.value = Math.round([0, 14, 22][q] * [1, 0.7, 0.4, 0][easy]);
    this.pass(this.compMat, this.rtHdr);
    r.autoClear = false; r.setRenderTarget(this.rtHdr); r.render(this.fx, camera);

    const tu = this.taaMat.uniforms; tu.tIn.value = this.rtHdr.texture; tu.tHist.value = this.hist[1].texture; tu.uPrevVP.value.copy(this.prevVP); tu.uCurVP.value.copy(VP); tu.uHero.value.copy(this.hero); tu.uHeroD.value.subVectors(this.hero, this.heroPrev); this.heroPrev.copy(this.hero); tu.uKeep.value = cutNow ? 0 : 0.92;
    this.pass(this.taaMat, this.hist[0]); this.hist.reverse(); this.prevVP.copy(VP); camera.updateProjectionMatrix(); const lit = this.hist[1].texture;

    const b = this.brightMat.uniforms; b.tIn.value = lit; b.uPx.value.set(1 / this.W, 1 / this.H); this.pass(this.brightMat, this.bl[0]);
    for (let i = 1; i < this.bl.length; i++) { const u = this.downMat.uniforms; u.tIn.value = this.bl[i - 1].texture; u.uPx.value.set(1 / this.bl[i - 1].width, 1 / this.bl[i - 1].height); this.pass(this.downMat, this.bl[i]); }
    for (let i = this.bl.length - 1; i > 0; i--) { const u = this.upMat.uniforms; u.tIn.value = this.bl[i].texture; u.uPx.value.set(0.5 / this.bl[i].width, 0.5 / this.bl[i].height); this.pass(this.upMat, this.bl[i - 1]); }

    const s = this.v.copy(U.uSunDir.value).multiplyScalar(5000).add(cu.uCam.value).project(camera), ahead = U.uSunDir.value.dot(camera.getWorldDirection(new THREE.Vector3()));
    const ru = this.rayMat.uniforms; ru.uSunUv.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); ru.tCloud.value = this.cl[1].texture;
    const up = THREE.MathUtils.smoothstep(U.uSunDir.value.y, -0.05, 0.03); ru.uAmt.value = ahead > 0 ? 0.40 * THREE.MathUtils.smoothstep(ahead, 0.15, 0.7) * up : 0;
    if (ru.uAmt.value > 0.01 && easy < 3) { this.pass(this.rayMat, this.rays); this.raysOff = false; } else if (!this.raysOff) { this.raysOff = true; const a = ru.uAmt.value; ru.uAmt.value = 0; this.pass(this.rayMat, this.rays); ru.uAmt.value = a; }

    const f = this.finalMat.uniforms, L = this.look; if (L.dof > 0.01) { const u = this.downMat.uniforms; u.tIn.value = lit; u.uPx.value.set(1 / this.W, 1 / this.H); this.pass(this.downMat, this.soft[0]); u.tIn.value = this.soft[0].texture; u.uPx.value.set(2 / this.W, 2 / this.H); this.pass(this.downMat, this.soft[1]); f.tSoft.value = this.soft[1].texture; } f.tIn.value = lit; f.tBloom.value = this.bl[0].texture; f.tRays.value = this.rays.texture;
    f.uSpeed.value = L.speed; f.uFocusAmt.value = L.focus; f.uDamage.value = L.damage; f.uFade.value = L.fade; f.uDof.value = L.dof; f.uDofAt.value = L.dofAt; f.uFlash.value = L.flash;
    f.uFlare.value = ahead > 0 && Math.abs(s.x) < 1.1 && Math.abs(s.y) < 1.1 && !this.sunHidden ? up * 0.8 : 0;
    { const want = up * THREE.MathUtils.smoothstep(ahead, 0.55, 0.96) * (1 - U.uStorm.value), st = f.uStop; st.value = cutNow ? want : st.value + (want - st.value) * 0.06; }
    this.pass(this.finalMat, null); this.frame++;
  }
}

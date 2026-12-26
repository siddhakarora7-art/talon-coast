// Storms: driving rain, lightning that lights the clouds, thunder that arrives late, and clearing skies afterwards.
import * as THREE from 'three';
import { U } from './lib.js';
import { SOFT, PREMUL } from './fx.js';
import { clamp, damp, lerp } from './util.js';
const V3 = THREE.Vector3, R = Math.random, BOX = 46;

export class Weather {
  constructor(scene, cu) {
    this.k = 0; this.flash = 0; this.wait = 4; this.thunder = []; this.d = new V3(); this.a = new V3(); this.b = new V3();
    const N = 5200, g = new THREE.InstancedBufferGeometry(), s = new Float32Array(N * 4); for (let i = 0; i < s.length; i++) s[i] = R();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N;
    this.rm = new THREE.ShaderMaterial({ uniforms: { ...U, tDepth: cu.tDepth, uRes: cu.uRes, uNear: cu.uNear, uFar: cu.uFar, uCam: cu.uCam, uK: { value: 0 }, uFall: { value: new V3(7, -30, 3) }, uRel: { value: new V3(0, -30, 0) }, uT: { value: 0 } }, ...PREMUL, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aS; uniform vec3 uCam, uFall, uRel; uniform float uT, uK; varying float vA, vZ, vX;
        void main() { if (aS.w > uK) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec3 B = vec3(${BOX.toFixed(1)}); vec3 p = mod(aS.xyz * B + uFall * uT * (0.85 + 0.3 * aS.w) - uCam, B) - B * 0.5 + uCam;
          vec3 st = uRel * (0.018 + 0.010 * aS.x); vec3 w = p - st * position.y; vec3 side = normalize(cross(uRel, w - uCam)) * (0.0045 + 0.0011 * distance(w, uCam) * 0.35);
          w += side * position.x; vec4 v = viewMatrix * vec4(w, 1.0); vZ = -v.z; vX = position.x; float d = distance(p, uCam); vA = smoothstep(${(BOX / 2).toFixed(1)}, 12.0, d) * smoothstep(0.6, 3.0, d) * (0.4 + 0.6 * aS.y) * step(0.0, w.y); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `${SOFT} uniform vec3 uHorizon, uLightCol; uniform float uFlash; varying float vA, vZ, vX; void main() { float a = vA * (1.0 - vX * vX) * 0.34 * softFade(vZ, 0.3); gl_FragColor = vec4((uHorizon * 1.7 + uLightCol * 0.12 + 0.02 + uFlash * 0.8) * a, a * 0.5); }` });
    this.rain = new THREE.Mesh(g, this.rm); this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);

    // A bolt is a ribbon of jagged segments that always faces you
    const M = 96; this.M = M; const bg = this.bg = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['aO', 3], ['aW', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(M * 4 * n), n); a.setUsage(THREE.DynamicDrawUsage); bg.setAttribute(k, a); } const ix = []; for (let i = 0; i < M; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); bg.setIndex(ix);
    this.bm = new THREE.ShaderMaterial({ uniforms: { ...U, tDepth: cu.tDepth, uRes: cu.uRes, uNear: cu.uNear, uFar: cu.uFar, uK: { value: 0 } }, ...PREMUL, side: THREE.DoubleSide, vertexShader: 'attribute vec3 aO; attribute float aW; varying float vX, vZ; void main(){ vec4 v = viewMatrix * vec4(position, 1.0); vec3 d = (viewMatrix * vec4(aO, 0.0)).xyz; vec2 n = normalize(vec2(-d.y, d.x) + 1e-5); vX = sign(aW); v.xy += n * aW * (1.0 + -v.z * 0.0016); vZ = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `${SOFT} uniform float uK; varying float vX, vZ; void main(){ float x = abs(vX); float a = (smoothstep(0.24, 0.0, x) * 26.0 + pow(1.0 - x, 3.0) * 2.4) * uK * softFade(vZ, 3.0); gl_FragColor = vec4(vec3(0.72, 0.82, 1.15) * a, 0.0); }` });
    this.bolt = new THREE.Mesh(bg, this.bm); this.bolt.frustumCulled = false; this.bolt.visible = false; scene.add(this.bolt); this.life = 0;
  }

  /** Strike from the clouds down to a point */
  strike(x, y, z, game, w = 1, off = 240) {
    const P = this.bg.attributes.position, O = this.bg.attributes.aO, W = this.bg.attributes.aW; let n = 0; const seg = (a, b, k) => { if (n >= this.M) return; const i = n++ * 4, d = this.d.subVectors(b, a); for (let j = 0; j < 4; j++) { const q = j < 2 ? a : b; P.setXYZ(i + j, q.x, q.y, q.z); O.setXYZ(i + j, d.x, d.y, d.z); W.setX(i + j, (j % 2 ? 1 : -1) * k); } };
    const run = (ax, ay, az, bx, by, bz, m, k, deep) => { let p = new V3(ax, ay, az); const L = Math.hypot(bx - ax, by - ay, bz - az), j = L * 0.055; for (let i = 1; i <= m; i++) { const t = i / m, e = Math.sin(t * Math.PI), q = new V3(lerp(ax, bx, t) + (R() - 0.5) * j * 2 * e, lerp(ay, by, t) + (R() - 0.5) * j * 0.7, lerp(az, bz, t) + (R() - 0.5) * j * 2 * e); seg(p, q, k * (1 - t * 0.35)); if (!deep && i > 3 && R() < 0.22) run(q.x, q.y, q.z, q.x + (R() - 0.5) * L * 0.42, q.y - L * (0.12 + R() * 0.2), q.z + (R() - 0.5) * L * 0.42, 7, k * 0.42, true); p = q; } };
    run(x + (R() - 0.5) * off, 800, z + (R() - 0.5) * off, x, y, z, 34, 3.2 * w, false); for (let i = n * 4; i < this.M * 4; i++) { P.setXYZ(i, 0, -999, 0); W.setX(i, 0); } P.needsUpdate = O.needsUpdate = W.needsUpdate = true;
    this.life = 0.55; this.bolt.visible = true; const dist = Math.hypot(x - game.player.pos.x, z - game.player.pos.z); this.glow(clamp(1.25 - dist / 2600, 0.35, 1)); this.thunder.push({ t: Math.min(4, dist / 340), g: clamp(1.1 - dist / 2600, 0.25, 1) });
  }
  glow(k) { this.flash = Math.max(this.flash, k); this.fk = 0; }

  update(dt, game) {
    this.k = damp(this.k, game.storm || 0, (game.storm || 0) > this.k ? 0.55 : 0.22, dt); if (Math.abs(this.k - (game.storm || 0)) < 0.004) this.k = game.storm || 0; if (game.pipe.cut && game.state === 'scene' && (game.storm || 0) !== this.k) this.k = lerp(this.k, game.storm || 0, 0.6);
    const k = this.k; U.uStorm.value = k; const u = this.rm.uniforms, on = clamp((k - 0.25) / 0.6); this.rain.visible = on > 0.01; u.uK.value = on; u.uT.value = (u.uT.value + dt) % 4000; u.uRel.value.copy(u.uFall.value); if (game.state === 'play') u.uRel.value.addScaledVector(game.player.vel, -1);
    this.flash = Math.max(0, this.flash - dt * 2.6); this.fk = (this.fk || 0) + dt; const fl = this.flash * (0.55 + 0.45 * Math.sin(this.fk * 58)) * (this.fk > 0.10 && this.fk < 0.17 ? 0.25 : 1); U.uFlash.value = Math.max(0, fl);
    this.life = Math.max(0, this.life - dt); this.bolt.visible = this.life > 0; this.bm.uniforms.uK.value = this.life > 0.42 ? 1 : this.life > 0.34 ? 0.25 : this.life / 0.34 * 0.9;
    if (k > 0.45) { this.wait -= dt; if (this.wait < 0) { this.wait = 2.2 + R() * 5.5; const c = game.camera.position, f = game.camera.getWorldDirection(this.a), a = Math.atan2(f.x, f.z) + (R() - 0.5) * 1.6, d = 700 + R() * 1700; if (R() < 0.7) this.strike(c.x + Math.sin(a) * d, 0, c.z + Math.cos(a) * d, game); else { this.glow(0.35 + R() * 0.3); this.thunder.push({ t: 1.5 + R() * 2, g: 0.35 }); } } }
    this.thunder = this.thunder.filter((q) => { q.t -= dt; if (q.t > 0) return true; game.audio.thunder(q.g); return false; });
  }
}

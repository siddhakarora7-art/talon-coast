// Shared uniforms, GLSL helpers and the material patcher used by every surface in the world.
import * as THREE from 'three';
import { rng } from './util.js';

export const WORLD = 8192, HALF = WORLD / 2;

export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },      // true sun
  uLightDir: { value: new THREE.Vector3(0, 1, 0) },    // sun, or moon at night
  uLightCol: { value: new THREE.Color(1, 1, 1) },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uNight: { value: 0 },
  uHeightTex: { value: null },
  uZoneTex: { value: null },
  uNoiseTex: { value: null },
  uShadeTex: { value: null },
  uFocus: { value: new THREE.Vector3() },
  uWind: { value: 1 },
  uStorm: { value: 0 },                                 // 0 clear, 1 full storm
  uFlash: { value: 0 },                                 // lightning, right now
};

// Sky used by the dome, fog, water reflections and environment light alike, so they always agree.
export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir, uLightDir, uLightCol, uZenith, uHorizon, uGlow;
uniform float uNight, uTime, uStorm, uFlash;
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  float s = max(dot(d, uSunDir), 0.0);
  float up = 1.0 - exp(-h * 4.3);
  vec3 c = mix(uHorizon, uZenith, up);
  c *= 1.0 + 4.0 * up * (1.0 - up) * vec3(-0.17, 0.085, 0.03) * (1.0 - uStorm);   // pale gold and green between the orange and the blue, never mauve
  vec2 a = normalize(d.xz + 1e-5), b = normalize(uSunDir.xz + 1e-5);
  float side = dot(a, b) * 0.5 + 0.5;
  c += uGlow * pow(side, 3.0) * exp(-h * 5.0) * 0.8;
  c += uGlow * (pow(s, 8.0) * 0.26 + pow(s, 70.0) * 0.8);
  return c;
}`;

export const NOISE_GLSL = /* glsl */`
uniform sampler2D uNoiseTex;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h23(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
`;

export const CLOUD_LO = 740, CLOUD_HI = 1500;
export const COVER_GLSL = /* glsl */`
float cloudCover(vec2 p) {
  vec2 w = p + vec2(uTime * 9.0, uTime * 3.0), r1 = vec2(w.x * 0.857 - w.y * 0.515, w.x * 0.515 + w.y * 0.857), r2 = vec2(w.x * 0.225 + w.y * 0.974, -w.x * 0.974 + w.y * 0.225);
  float a = textureLod(uNoiseTex, r1 / 15800.0 + 0.37, 1.0).r, b = textureLod(uNoiseTex, r2 / 6100.0, 2.0).r;
  return clamp(smoothstep(0.455, 0.625, a * 0.52 + b * 0.48) + uStorm * 1.0, 0.0, 1.0);
}`;

// One sun, three shadow cascades. The smallest cascade that covers the point wins.
{
  THREE.ShaderChunk.shadowmap_pars_fragment += /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
float sunTap( sampler2D m, vec2 size, float bias, float radius, vec3 c ) {
  c.z += bias; if ( c.z > 1.0 ) return 1.0; vec2 f = gl_FragCoord.xy;
  #ifdef TALON
  f += 5.588238 * floor( fract( uTime * 0.9375 ) * 64.0 );
  #endif
  float a = fract( 52.9829189 * fract( dot( f, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2832;
  vec2 d = vec2( cos( a ), sin( a ) ) * radius / size, e = vec2( - d.y, d.x ) * 0.5;
  return ( texture2DCompare( m, c.xy + d, c.z ) + texture2DCompare( m, c.xy - d, c.z ) + texture2DCompare( m, c.xy + e, c.z ) + texture2DCompare( m, c.xy - e, c.z ) ) * 0.25;
}
#endif
`;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const b = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  THREE.ShaderChunk.lights_fragment_begin = src.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  float sunShadow = 1.0;
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
  if ( receiveShadow ) {
    vec2 q0 = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ) * 2.0;
    vec2 q1 = abs( vDirectionalShadowCoord[ 1 ].xy - 0.5 ) * 2.0;
    vec2 q2 = abs( vDirectionalShadowCoord[ 2 ].xy - 0.5 ) * 2.0;
    float e0 = max( q0.x, q0.y ), e1 = max( q1.x, q1.y ), e2 = max( q2.x, q2.y );
    #define CASCADE( i ) sunTap( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, vDirectionalShadowCoord[ i ].xyz )
    if ( e0 < 0.98 ) {
      sunShadow = CASCADE( 0 );
      if ( e0 > 0.85 ) sunShadow = mix( sunShadow, CASCADE( 1 ), smoothstep( 0.85, 0.98, e0 ) );
    } else if ( e1 < 0.98 ) {
      sunShadow = CASCADE( 1 );
      if ( e1 > 0.88 ) sunShadow = mix( sunShadow, CASCADE( 2 ), smoothstep( 0.88, 0.98, e1 ) );
    } else if ( e2 < 0.98 ) {
      sunShadow = mix( CASCADE( 2 ), 1.0, smoothstep( 0.85, 0.98, e2 ) );
    }
  }
  #endif
  #ifdef TALON
  {
    vec3 wp = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
    vec4 sh = texture2D( uShadeTex, wp.xz / ${WORLD.toFixed(1)} + 0.5 );
    // r: height of the terrain shadow above ground (0..1 of 1200 m), g: cloud shadow
    sunShadow *= smoothstep( -18.0, -5.0, wp.y - sh.r * 1200.0 ) * mix( 1.0, sh.g, 0.75 );
  }
  #endif
  directLight.color *= sunShadow;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #ifdef TRANSLUCENT
  {
    float back = pow( saturate( dot( - geometryViewDir, directLight.direction ) * 0.5 + 0.5 ), 3.0 ) * saturate( 0.35 - dot( geometryNormal, directLight.direction ) * 0.65 );
    reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * TRANSLUCENT * back;
  }
  #endif
#endif
` + src.slice(b);
}

let uid = 0;
/**
 * Patch a MeshStandardMaterial with snippets at fixed points.
 * vPars / vMain (after begin_vertex: edit `transformed`), vNormal (after beginnormal_vertex: edit `objectNormal`)
 * fPars / fColor (edit diffuseColor), fRough (edit roughnessFactor, metalnessFactor), fNormal (edit normal), fEmissive (edit totalEmissiveRadiance)
 */
export function patch(mat, p = {}) {
  mat.defines = { ...mat.defines, TALON: '', ...(p.defines || {}) };
  const key = `talon${uid++}`;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, p.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uWind, uNight; uniform vec3 uFocus; uniform sampler2D uHeightTex, uZoneTex, uNoiseTex;\n${p.vPars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${p.vNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vMain || ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uNight; uniform vec3 uLightDir, uFocus; uniform sampler2D uHeightTex, uZoneTex, uShadeTex;\n${NOISE_GLSL}\n${p.fPars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.fColor || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${p.fRough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.fNormal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.fEmissive || ''}`);
  };
  return mat;
}

// Matching depth material, so animated or bent vertices cast matching shadows.
export function depthMat(p) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  const key = `talond${uid++}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, p.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uWind, uNight; uniform vec3 uFocus; uniform sampler2D uHeightTex, uZoneTex, uNoiseTex;\n${p.vPars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vMain || ''}`);
  };
  return m;
}

// Tiling noise: R soft fbm, G fine fbm, B cellular, A grain.
export function makeNoiseTexture(size = 512) {
  const r = rng(77), data = new Uint8Array(size * size * 4);
  const lattice = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const layer = (n) => {
    const g = lattice(n), out = new Float32Array(size * size), k = n / size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x * k, fy = y * k, xi = fx | 0, yi = fy | 0;
      let u = fx - xi, v = fy - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const x1 = (xi + 1) % n, y1 = (yi + 1) % n;
      out[y * size + x] = (g[yi * n + xi] * (1 - u) + g[yi * n + x1] * u) * (1 - v) + (g[y1 * n + xi] * (1 - u) + g[y1 * n + x1] * u) * v;
    }
    return out;
  };
  const soft = [8, 16, 32, 64].map(layer), fine = [32, 64, 128, 256].map(layer);
  const cells = 18, px = lattice(cells), py = lattice(cells);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4;
    let a = 0, b = 0, w = 0.53;
    for (let k = 0; k < 4; k++) { a += soft[k][i] * w; b += fine[k][i] * w; w *= 0.5; }
    const cx = (x / size) * cells, cy = (y / size) * cells;
    let m = 9;
    for (let j = -1; j <= 1; j++) for (let q = -1; q <= 1; q++) {
      const gx = Math.floor(cx) + q, gy = Math.floor(cy) + j;
      const id = ((gy + cells) % cells) * cells + ((gx + cells) % cells);
      const dx = gx + px[id] - cx, dy = gy + py[id] - cy;
      m = Math.min(m, dx * dx + dy * dy);
    }
    data[o] = Math.min(255, a * 255); data[o + 1] = Math.min(255, b * 255);
    data[o + 2] = Math.min(255, Math.sqrt(m) * 230); data[o + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Merge simple geometries, baking a colour and an optional glow amount per part.
export function merge(parts) {
  let nv = 0, ni = 0;
  const gs = parts.map((p) => {
    const g = p.g.index ? p.g : p.g.clone().setIndex([...Array(p.g.attributes.position.count).keys()]);
    if (p.m) g.applyMatrix4(p.m);
    nv += g.attributes.position.count; ni += g.index.count; return g;
  });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), glow = new Float32Array(nv), idx = new Uint32Array(ni);
  let v = 0, q = 0; const c = new THREE.Color();
  gs.forEach((g, k) => {
    const n = g.attributes.position.count; c.set(parts[k].c ?? 0xffffff);
    pos.set(g.attributes.position.array, v * 3); nor.set(g.attributes.normal.array, v * 3);
    for (let i = 0; i < n; i++) { col[(v + i) * 3] = c.r; col[(v + i) * 3 + 1] = c.g; col[(v + i) * 3 + 2] = c.b; glow[v + i] = parts[k].e || 0; }
    for (let i = 0; i < g.index.count; i++) idx[q + i] = g.index.array[i] + v;
    v += n; q += g.index.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
export const box = (w, h, d, x = 0, y = 0, z = 0, c, e, ry = 0, rx = 0, rz = 0) => ({
  g: new THREE.BoxGeometry(w, h, d), c, e,
  m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)),
});
export const cyl = (r1, r2, h, x = 0, y = 0, z = 0, c, e, seg = 12, rx = 0, rz = 0) => ({
  g: new THREE.CylinderGeometry(r1, r2, h, seg), c, e,
  m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)),
});

// Vertex-coloured prop material whose aGlow parts light up (always, or only at night).
export function propMat({ rough = 0.6, metal = 0.0, night = 1, glow = 3, ...rest } = {}, extra = {}) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, ...rest }), {
    ...extra,
    vPars: `attribute float aGlow; varying float vGlow;\n${extra.vPars || ''}`,
    vMain: `vGlow = aGlow;\n${extra.vMain || ''}`,
    fPars: `varying float vGlow;\n${extra.fPars || ''}`,
    fEmissive: `totalEmissiveRadiance += vColor * max(vGlow, 0.0) * ${glow.toFixed(2)} * ${night ? '(0.06 + uNight)' : '1.0'};\n${extra.fEmissive || ''}`,
  });
}

// Renderer, camera, lights, the red haze, and the final grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const DEBUG = new URLSearchParams(location.search).has('debug');
export const TOUCH = matchMedia('(pointer: coarse)').matches;
export const SUN = new THREE.Vector3(0.2, 0.2, 1).normalize();
export const TIME = { value: 0 };
export const HAZE = new THREE.Color(0.105, 0.021, 0.015);

// Haze: thick near the ground, thinner above, and glowing toward the sun. Replaces three's flat fog everywhere.
const v3 = (v) => `vec3(${v.toArray().map(n => n.toFixed(4)).join(',')})`;
const HAZE_GLSL = `
vec3 hazeColor(vec3 d, vec3 base){
  float s = max(dot(d, ${v3(SUN)}), 0.0);
  return base * (0.75 + 0.5 * smoothstep(0.35, -0.05, d.y)) + vec3(0.5,0.085,0.03) * pow(s, 9.0) * 0.42;
}`;
export { HAZE_GLSL };
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogDir;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDir = mvPosition.xyz * mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogDir; uniform vec3 fogColor; uniform float fogDensity;\n${HAZE_GLSL}\n#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fd_ = length(vFogDir); vec3 fv_ = vFogDir / max(fd_, 0.001); float fy_ = cameraPosition.y + vFogDir.y;
  float ff_ = 1.0 - exp(-fogDensity * fogDensity * fd_ * fd_);
  ff_ = max(ff_, (1.0 - exp(-max(fd_ - 22.0, 0.0) * 0.0075)) * exp(-max(fy_, 0.0) * 0.1));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(fv_, fogColor), clamp(ff_, 0.0, 1.0));
#endif`;

export const canvas = document.getElementById('scene');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: DEBUG });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
let pixelRatio = Math.min(window.devicePixelRatio || 1, TOUCH ? 1.75 : 1.5);

export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HAZE, 0.0062);
export const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1400);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.36, 0.5, 1.0);
composer.addPass(bloom);
// One last pass: radial blur, colour split, whiteout flash, grade, tone map, vignette and grain.
export const post = { blur: 0, split: 0, flash: 0, dark: 0, hurt: 0, cx: 0.5, cy: 0.5 };
const grade = new ShaderPass(new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uT: TIME, uBlur: { value: 0 }, uSplit: { value: 0 }, uFlash: { value: 0 }, uDark: { value: 0 }, uHurt: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uT, uBlur, uSplit, uFlash, uDark, uHurt; uniform vec2 uC; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - uC; float r2 = dot(vUv - 0.5, vUv - 0.5);
      vec3 c = vec3(0.0);
      if (uBlur > 0.003) {
        float j = h(vUv + fract(uT)) ;
        for (int i = 0; i < 7; i++) c += texture2D(tDiffuse, uC + d * (1.0 - uBlur * 0.16 * (float(i) + j) / 7.0)).rgb;
        c /= 7.0;
      } else {
        vec2 s = (vUv - 0.5) * (0.0025 + uSplit * 0.02) * r2 * 4.0;
        c = vec3(texture2D(tDiffuse, vUv + s).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - s).b);
      }
      c *= 1.0 - uDark * 0.7;
      c += vec3(1.0, 0.9, 0.86) * uFlash * (1.6 + 2.0 * exp(-abs(d.y) * 26.0));
      c = aces(c * 1.02);
      float l = dot(c, vec3(0.3, 0.59, 0.11));
      c = mix(vec3(l), c, 0.93); c += vec3(-0.004, 0.0, 0.016) * smoothstep(0.35, 0.0, l);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.38);
      c *= 1.0 - smoothstep(0.16, 0.62, r2) * 0.62;
      c = mix(c, vec3(0.75, 0.02, 0.0), smoothstep(0.1, 0.55, r2) * uHurt);
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      c += (h(vUv * 731.0 + fract(uT * 7.0)) - 0.5) * 0.035;
      gl_FragColor = vec4(c, 1.0);
    }`,
}));
composer.addPass(grade);
grade.renderToScreen = true;
export function draw() {
  const u = grade.uniforms;
  u.uBlur.value = post.blur; u.uSplit.value = post.split; u.uFlash.value = post.flash * CALM; u.uDark.value = post.dark; u.uHurt.value = post.hurt; u.uC.value.set(post.cx, post.cy);
  composer.render(0.016);
}

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
export const portrait = () => innerWidth / innerHeight < 0.85;
export function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false);
  composer.setPixelRatio(pixelRatio); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// If frames run slow, drop resolution first, then shadow detail, then bloom.
let acc = 0, n = 0, level = 0;
export function adaptQuality(dt) {
  acc += dt; n++;
  if (acc < 2) return;
  const avg = acc / n; acc = n = 0;
  if (avg < 0.023 || level >= 4) return;
  level++;
  if (level < 3) pixelRatio = Math.max(0.9, pixelRatio * 0.8);
  else if (level === 3) { key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null; }
  else bloom.enabled = false;
  resize();
}

// ---- light
export const key = new THREE.DirectionalLight(0xffc8b0, 2.0);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -34, right: 34, top: 40, bottom: -26, near: 1, far: 140 });
key.shadow.bias = -0.0006; key.shadow.normalBias = 0.06;
const back = new THREE.DirectionalLight(0xffd8c4, 1.5), rim = new THREE.DirectionalLight(0xff2c14, 1.6);
scene.add(key, key.target, back, back.target, rim, rim.target, new THREE.HemisphereLight(0x7d6a70, 0x1a0c0c, 0.8));
export function moveLights(p, yaw) {
  const f = tmp.set(Math.sin(yaw), 0, Math.cos(yaw));
  key.target.position.set(p.x + f.x * 12, 0, p.z + f.z * 12);
  key.position.set(key.target.position.x + 26, 46, key.target.position.z + 34);
  back.target.position.copy(p); back.position.set(p.x - f.x * 9 - f.z * 8, 13, p.z - f.z * 9 + f.x * 8);
  rim.target.position.copy(p); rim.position.set(p.x + f.x * 3 + f.z * 14, 5, p.z + f.z * 3 - f.x * 14);
}
const tmp = new THREE.Vector3();
const flashes = [];
for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffffff, 0, 60, 1.7); l.userData = { t: 0, d: 1, k: 0 }; scene.add(l); flashes.push(l); }
let fi = 0;
export function flashLight(p, intensity, dur, color) {
  const l = flashes[fi++ % flashes.length]; l.position.copy(p); l.color.set(color); l.userData.t = l.userData.d = dur; l.userData.k = intensity;
}
export function updateFlashes(dt) { for (const l of flashes) { const u = l.userData; u.t = Math.max(0, u.t - dt); const k = u.t / u.d; l.intensity = u.k * k * k; } }

// Reflections for the metal: a dark red room with a few hard softboxes, so armour edges catch light.
{
  const s = new THREE.Scene(), box = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({ side: 1, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ gl_FragColor = vec4(mix(vec3(.05,.012,.008), mix(vec3(.55,.11,.05), vec3(.05,.03,.035), smoothstep(0.,.6,d.y)), smoothstep(-.12,.02,d.y)), 1.); }' })));
  box(14, 5, 0, 26, -14, 0xffe8dc, 9); box(4, 20, -30, 10, -8, 0xffc4a8, 6); box(4, 16, 30, 8, -12, 0xff3a1c, 9); box(22, 6, 6, 12, 32, 0xff6a34, 8);
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(s, 0.02).texture; scene.environmentIntensity = 0.75;
}

// ---- shared textures
export const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
// Four independent channels of tiling cloud noise. Rock, fire, smoke, lightning and the sky all read from this.
export const noiseTex = (() => {
  const N = 256, out = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(N * N); let amp = 1;
    for (let o = 0, f = 4; o < 6; o++, f *= 2, amp *= 0.55) {
      const g = new Float32Array(f * f).map(Math.random);
      for (let y = 0; y < N; y++) { const v = y / N * f, y0 = v | 0, fy = v - y0, sy = fy * fy * (3 - 2 * fy), a = (y0 % f) * f, b = ((y0 + 1) % f) * f;
        for (let x = 0; x < N; x++) { const u = x / N * f, x0 = u | 0, fx = u - x0, sx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % f;
          const p = g[a + x0] + (g[a + x1] - g[a + x0]) * sx, q = g[b + x0] + (g[b + x1] - g[b + x0]) * sx; acc[y * N + x] += (p + (q - p) * sy) * amp; } }
    }
    let lo = 1e9, hi = -1e9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < N * N; i++) out[i * 4 + ch] = (acc[i] - lo) / (hi - lo) * 255;
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
})();
resize();

// Everything that burns, sparks or arcs. Each system is one draw call.
import * as THREE from 'three';
import { scene, camera, noiseTex, TIME, flashLight } from './core.js';

const V = () => new THREE.Vector3();
export const rnd = (a = 1, b) => b === undefined ? (Math.random() - 0.5) * a : a + Math.random() * (b - a);
export const rv = (s) => new THREE.Vector3(rnd(s), rnd(s), rnd(s));
const quad = new THREE.PlaneGeometry(1, 1);
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

function instanced(max, mat, attrs, order) {
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const a = {}; for (const [k, n] of Object.entries(attrs)) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); }
  g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return { g, a, m };
}

// ---- smoke, fireballs and plasma bursts
export const SMOKE = 0, FIRE = 1, PLASMA = 2, HOT = 3;
const PMAX = 620, puffs = [];
const puffI = instanced(PMAX, new THREE.ShaderMaterial({
  ...PREMUL, uniforms: { uN: { value: noiseTex } },
  vertexShader: `attribute vec4 aP; attribute vec4 aD; attribute vec3 aC; varying vec2 vUv; varying vec4 vD; varying vec3 vC; varying float vF;
    void main(){ vUv = uv; vD = aD; vC = aC; float r = aD.w * 6.283 + aD.x * (aD.w - .5) * 1.6; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * position.xy * aP.w;
      vec4 mv = viewMatrix * vec4(aP.xyz, 1.); vF = smoothstep(1.5, 7., -mv.z) * exp(mv.z * .0035); mv.xy += q; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform sampler2D uN; varying vec2 vUv; varying vec4 vD; varying vec3 vC; varying float vF;
    void main(){ vec2 p = vUv - .5; float r = length(p) * 2.; if (r > 1.) discard;
      float n = texture2D(uN, vUv * .42 + vD.w * 7.3 + vec2(0., -vD.x * .12)).r * .65 + texture2D(uN, vUv * 1.1 - vD.w * 3.1).g * .35;
      float body = smoothstep(0., .42, (1. - r) * .95 + (n - .55) * 1.25), t = vD.x;
      vec3 col; float a;
      if (vD.y < .5) { a = body * vD.z * smoothstep(0., .12, t) * pow(1. - t, 1.3); col = vC * (.35 + n * 1.2) * a; }
      else if (vD.y < 1.5) { float heat = clamp((1. - t * 1.5) * 1.35 - r * .5 + (n - .5) * 1.5, 0., 1.4); vec3 f = mix(vec3(.9,.07,.01), vec3(1.,.55,.13), smoothstep(.15,.75,heat)); f = mix(f, vec3(1.,.93,.7), smoothstep(.85,1.3,heat));
        a = body * pow(1. - t, .8) * vD.z; col = (vec3(.035,.02,.016) + f * pow(heat, 1.7) * 3.1) * a; }
      else { float e = pow(clamp(1. - abs(n - .52) * 5., 0., 1.), 3.) + pow(max(0., 1. - r), 2.5) * 1.3; a = body * pow(1. - t, 1.4) * vD.z; col = mix(vC, vec3(1.), smoothstep(.7, 1.6, e)) * e * 2.6 * a; a *= .12; }
      gl_FragColor = vec4(col, a) * vF; }`,
}), { aP: 4, aD: 4, aC: 3 }, 6);
export function puff(kind, p, v, size, life, { grow = 0, drag = 1, rise = 0, a = 1, color = 0x3a1a12 } = {}) {
  if (puffs.length >= PMAX) puffs.shift();
  puffs.push({ kind, x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, size, life, t: 0, grow, drag, rise, a, c: _c.set(color).toArray(), s: Math.random() });
}
const _c = new THREE.Color();

// ---- sparks: streaks stretched along their own motion
const SMAX = 1100, sparks = [];
const sparkI = instanced(SMAX, new THREE.ShaderMaterial({
  ...ADD, vertexShader: `attribute vec4 aP; attribute vec3 aV; attribute vec4 aC; varying vec4 vC; varying vec2 vUv;
    void main(){ vUv = uv; vC = aC; vec4 a = viewMatrix * vec4(aP.xyz, 1.); vec3 v = (viewMatrix * vec4(aV, 0.)).xyz; vec2 d = v.xy; float l = length(d); d = l > .01 ? d / l : vec2(0.,1.);
      float len = aP.w + min(l * .035, 3.); a.xy += d * position.y * len + vec2(-d.y, d.x) * position.x * aP.w; gl_Position = projectionMatrix * a; }`,
  fragmentShader: `varying vec4 vC; varying vec2 vUv; void main(){ float k = smoothstep(.5, 0., abs(vUv.x - .5)) * smoothstep(0., .35, vUv.y) * smoothstep(1., .8, vUv.y); gl_FragColor = vec4(vC.rgb * (1. + k * 2.) * 2.2, k * vC.a); }`,
}), { aP: 4, aV: 3, aC: 4 }, 8);
export function spark(p, v, color = 0xff7a30, size = 0.12, life = 0.6, grav = 14, drag = 1.2) {
  if (sparks.length >= SMAX) sparks.shift();
  sparks.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, c: _c.set(color).toArray(), size, life, t: 0, grav, drag });
}

// ---- standing flames
const FMAX = 150, flames = [];
const flameI = instanced(FMAX, new THREE.ShaderMaterial({
  ...ADD, side: 2, uniforms: { uN: { value: noiseTex }, uT: TIME },
  vertexShader: `attribute vec4 aP; attribute vec4 aD; varying vec2 vUv; varying vec4 vD; varying float vF;
    void main(){ vUv = uv; vD = aD; vec4 mv = viewMatrix * vec4(aP.xyz, 1.); vF = exp(mv.z * .006) * smoothstep(2., 9., -mv.z);
      vec3 up = (viewMatrix * vec4(0.,1.,0.,0.)).xyz; mv.xyz += vec3(1.,0.,0.) * position.x * aP.w * aD.y + up * (position.y + .46) * aP.w; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform sampler2D uN; uniform float uT; varying vec2 vUv; varying vec4 vD; varying float vF;
    void main(){ float s = vD.x, t = uT * (.55 + s * .3); vec2 u = vUv; float y = u.y;
      float w = texture2D(uN, vec2(u.x * .6 * vD.y + s * 5., y * .35 - t * .7)).r - .5; u.x += w * .42 * y;
      float a = texture2D(uN, vec2(u.x * .75 * vD.y + s * 9., y * .45 - t)).g, b = texture2D(uN, vec2(u.x * 1.7 * vD.y - s * 3., y * .8 - t * 1.6)).b;
      float ed = 1. - pow(abs(u.x - .5) * 2., 2.2), top = 1. - y;
      float m = ed * (top * 1.25) + (a - .62) * 1.7 * (.35 + y);
      float fil = pow(clamp(1. - abs(a * .6 + b * .4 - .5) * 7., 0., 1.), 2.);
      float k = smoothstep(.12, .75, m), base = smoothstep(0., .08, y);
      vec3 c = mix(vec3(1.,.1,.015), vec3(1.,.5,.1), clamp(fil + top * .35, 0., 1.)); c = mix(c, vec3(1.,.9,.6), fil * k * .6);
      gl_FragColor = vec4(c * (.28 + fil * 2.4) * .95, k * base * vD.z * vF * smoothstep(0., .14, ed)); }`,
}), { aP: 4, aD: 4 }, 5);
export function flame(x, y, z, size, { wide = 1, life = Infinity, a = 1 } = {}) {
  if (flames.length >= FMAX) { const i = flames.findIndex(f => f.life < 1e9); if (i < 0) return null; flames.splice(i, 1); }
  const f = { x, y, z, size, wide, life, t: 0, a, s: Math.random() }; flames.push(f); return f;
}
export const clearTemp = () => { for (let i = flames.length - 1; i >= 0; i--) if (flames[i].life < 1e9) flames.splice(i, 1); puffs.length = sparks.length = arcs.length = rings.length = 0; dome.life = 0; };

// ---- lightning
const AMAX = 2600, arcs = [];
const arcGeo = new THREE.BufferGeometry(), aPos = new Float32Array(AMAX * 12), aUv = new Float32Array(AMAX * 8), aCol = new Float32Array(AMAX * 16);
{ const ix = new Uint16Array(AMAX * 6); for (let i = 0; i < AMAX; i++) ix.set([0, 1, 2, 2, 1, 3].map(k => k + i * 4), i * 6);
  arcGeo.setIndex(new THREE.BufferAttribute(ix, 1)); arcGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3)); arcGeo.setAttribute('uv', new THREE.BufferAttribute(aUv, 2)); arcGeo.setAttribute('col', new THREE.BufferAttribute(aCol, 4)); }
const arcMesh = new THREE.Mesh(arcGeo, new THREE.ShaderMaterial({ ...ADD, side: 2,
  vertexShader: 'attribute vec4 col; varying vec4 c; varying vec2 u; void main(){ c = col; u = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec4 c; varying vec2 u; void main(){ float x = abs(u.x - .5) * 2., g = pow(1. - x, 3.), k = smoothstep(.22, .05, x); gl_FragColor = vec4(mix(c.rgb, vec3(1.), k) * (g * 1.1 + k * 2.6), c.a); }' }));
arcMesh.frustumCulled = false; arcMesh.renderOrder = 9; scene.add(arcMesh);
// a and b are points, or functions returning points when the ends move.
export function arc(a, b, { width = 0.22, color = 0xff3a1c, jitter = 0.16, life = 0.14, seg = 16, forks = 1 } = {}) {
  if (arcs.length > 150) return;
  arcs.push({ a, b, width, jitter, life, t: 0, seg, forks, c: _c.set(color).toArray(), shape: null, reT: 0 });
}
// Midpoint displacement: a big bend, then smaller kinks on top of it.
function boltShape(n, j) {
  const o = new Array((n + 1) * 3).fill(0), split = (a, b, k) => { if (b - a < 2) return; const m = (a + b) >> 1; for (let c = 0; c < 3; c++) o[m * 3 + c] = (o[a * 3 + c] + o[b * 3 + c]) / 2 + rnd(k); split(a, m, k * 0.56); split(m, b, k * 0.56); };
  split(0, n, j * 2.2); return o;
}
const _a = V(), _b = V(), _s = V(), _d = V(), _e = V(), _f = V();
let nSeg = 0;
function segment(p, q, w, c, al) {
  if (nSeg >= AMAX) return;
  _d.subVectors(q, p); _s.crossVectors(_d, _e.subVectors(camera.position, p)).normalize().multiplyScalar(w);
  const o = nSeg * 12; aPos.set([p.x - _s.x, p.y - _s.y, p.z - _s.z, p.x + _s.x, p.y + _s.y, p.z + _s.z, q.x - _s.x, q.y - _s.y, q.z - _s.z, q.x + _s.x, q.y + _s.y, q.z + _s.z], o);
  aUv.set([0, 0, 1, 0, 0, 1, 1, 1], nSeg * 8); for (let i = 0; i < 4; i++) aCol.set([c[0], c[1], c[2], al], nSeg * 16 + i * 4); nSeg++;
}
function drawArcs(dt) {
  nSeg = 0;
  for (let i = arcs.length - 1; i >= 0; i--) {
    const s = arcs[i]; s.t += dt; if (s.t >= s.life) { arcs.splice(i, 1); continue; }
    s.reT -= dt; if (!s.shape || s.reT <= 0) { s.reT = 0.045; s.shape = boltShape(s.seg, s.jitter); s.fk = Array.from({ length: s.forks }, () => ({ i: 1 + (Math.random() * (s.seg - 2) | 0), d: rv(1), sh: boltShape(4, s.jitter) })); }
    const A = typeof s.a === 'function' ? s.a() : s.a, B = typeof s.b === 'function' ? s.b() : s.b, L = A.distanceTo(B), al = 1 - (s.t / s.life) ** 2;
    const at = (k, out) => out.lerpVectors(A, B, k / s.seg).add(_f.set(s.shape[k * 3], s.shape[k * 3 + 1], s.shape[k * 3 + 2]).multiplyScalar(L));
    at(0, _a); for (let k = 1; k <= s.seg; k++) { at(k, _b); segment(_a, _b, s.width, s.c, al); _a.copy(_b); }
    for (const f of s.fk) { at(f.i, _a); const o = _a.clone(); for (let k = 1; k <= 4; k++) { _b.copy(o).addScaledVector(f.d, L * 0.12 * k).add(_f.set(f.sh[k * 3], f.sh[k * 3 + 1], f.sh[k * 3 + 2]).multiplyScalar(L * 0.3)); segment(_a, _b, s.width * 0.5, s.c, al * 0.8); _a.copy(_b); } }
  }
  arcGeo.setDrawRange(0, nSeg * 6); for (const k of ['position', 'uv', 'col']) arcGeo.attributes[k].needsUpdate = true;
}

// ---- sustained beams
const beamGeo = new THREE.PlaneGeometry(1, 1, 1, 24);
export class Beam {
  constructor(color, width) {
    this.w = width; this.u = { A: { value: V() }, B: { value: V() }, uW: { value: width }, uC: { value: new THREE.Color(color) }, uK: { value: 0 }, uN: { value: noiseTex }, uT: TIME, uS: { value: Math.random() } };
    this.m = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({ ...ADD, side: 2, uniforms: this.u,
      vertexShader: `uniform vec3 A, B; uniform float uW; varying vec2 v; varying float L; void main(){ v = vec2(position.x * 2., position.y + .5); L = distance(A, B); vec3 p = mix(A, B, v.y), s = normalize(cross(B - A, cameraPosition - p)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.x * 2. * uW, 1.); }`,
      fragmentShader: `uniform vec3 uC; uniform float uK, uT, uS; uniform sampler2D uN; varying vec2 v; varying float L;
        void main(){ float y = v.y * L; float n = texture2D(uN, vec2(y * .035 - uT * 3.1, uS + v.x * .05)).r, m = texture2D(uN, vec2(y * .09 - uT * 5., uS * 3.)).g;
          float x = abs(v.x + (m - .5) * .16), core = smoothstep(.13 + n * .08, .02, x), halo = pow(max(0., 1. - x), 3.2);
          float wisp = pow(clamp(1. - abs(v.x * .8 + (texture2D(uN, vec2(y * .05 - uT * 2., uS * 7.)).b - .5) * 2.4) * 6., 0., 1.), 2.);
          vec3 c = uC * (halo * (1. + n) + wisp * 1.2) * 1.15 + mix(uC, vec3(1.), .62) * core * 2.6; gl_FragColor = vec4(c, uK * smoothstep(0., .015, v.y)); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m);
  }
  set(a, b, k) { this.m.visible = k > 0.01; this.u.A.value.copy(a); this.u.B.value.copy(b); this.u.uK.value = k; this.u.uW.value = this.w * (0.45 + 0.55 * k) * (0.92 + Math.random() * 0.16); }
  off() { this.m.visible = false; }
}

// ---- the Maw's electric dome
export const dome = { life: 0, t: 0, r: 1, max: 30, mesh: null };
{
  const u = { uN: { value: noiseTex }, uT: TIME, uK: { value: 0 } };
  dome.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.ShaderMaterial({ ...ADD, side: 2, uniforms: u,
    vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 w; void main(){ p = position; vec4 q = modelMatrix * vec4(position,1.); w = q.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `uniform sampler2D uN; uniform float uT, uK; varying vec3 p, n, w;
      float rd(vec2 u, float s){ float q = floor(uT * 14.) * .37; float a = texture2D(uN, u * s + q).r * .6 + texture2D(uN, u * s * 2.3 - q).g * .4; return pow(clamp(1. - abs(a - .5) * 11., 0., 1.), 3.); }
      void main(){ vec2 u = vec2(atan(p.x, p.z) * .32, p.y * .6); float e = rd(u, .8) + rd(u + .4, 1.9) * .6;
        float mask = smoothstep(.38, .62, texture2D(uN, u * .6 + uT * .05).b); float f = pow(1. - abs(dot(normalize(cameraPosition - w), n)), 2.5);
        float low = smoothstep(.35, 0., p.y); vec3 c = mix(vec3(1.,.16,.07), vec3(1.,.86,.8), clamp(e, 0., 1.)) * (e * (mask + low * .7) * 2.6) + vec3(1.,.13,.05) * f * .32;
        gl_FragColor = vec4(c, uK); }` }));
  dome.mesh.visible = false; dome.mesh.renderOrder = 7; scene.add(dome.mesh); dome.u = u;
}

// ---- shock rings on the ground
const rings = [];
const ringPool = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 96, 1), new THREE.ShaderMaterial({ ...ADD, side: 2, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uR: { value: 1 }, uN: { value: noiseTex } },
  vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform vec3 uC; uniform float uK, uR; uniform sampler2D uN; varying vec2 p; void main(){ float r = length(p), a = atan(p.x,p.y); float n = texture2D(uN, vec2(a * .8, r)).r; float k = smoothstep(1. - min(.16, 5. / uR), .985, r) * smoothstep(1., .985, r); gl_FragColor = vec4(mix(uC, vec3(1.), smoothstep(.93,.98,r) * .7) * (k * (.4 + n * 1.5)) * 1.7, uK); }' }));
  m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4; m.frustumCulled = false; scene.add(m); return m; });
export function ring(p, color, speed, max, fade = 1) { const r = { x: p.x, y: 0.35, z: p.z, r: 1, speed, max, fade, color }; rings.push(r); if (rings.length > ringPool.length) rings.shift(); return r; }

// ---- composites
export function explode(p, k = 1, plasma = 0) {
  for (let i = 0; i < 7 * Math.min(k, 3); i++) puff(FIRE, _a.copy(p).add(rv(1.4 * k)), rv(5 * k).add(_b.set(0, 1.5 * k, 0)), rnd(1.7, 3.2) * k, rnd(0.45, 0.95) * Math.sqrt(k), { grow: 2.6 * k, drag: 2.6 });
  for (let i = 0; i < 4 * Math.min(k, 3); i++) puff(SMOKE, _a.copy(p).add(rv(1.5 * k)), rv(3 * k).add(_b.set(0, 2.5, 0)), rnd(2, 3.4) * k, rnd(1.5, 2.8), { grow: 2 * k, drag: 1.2, rise: 0.8, a: 0.62, color: 0x33150f });
  if (plasma) puff(PLASMA, p, rv(0), 4.5 * k, 0.32, { grow: 9 * k, color: plasma });
  for (let i = 0; i < 16 * k; i++) spark(p, rv(2).normalize().multiplyScalar(rnd(6, 24) * Math.sqrt(k)).add(_b.set(0, 5, 0)), i % 3 && plasma ? plasma : 0xff8a3a, rnd(0.06, 0.15), rnd(0.4, 1.1));
  flashLight(_a.copy(p).setY(p.y + 1.5), 260 * k, 0.45, plasma || 0xff6a28);
}

export function updateFx(dt) {
  let n = 0; const { aP, aD, aC } = puffI.a;
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; if (p.t >= p.life) { puffs.splice(i, 1); } }
  for (const p of puffs) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.rise * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
    aP.array.set([p.x, p.y, p.z, p.size], n * 4); aD.array.set([p.t / p.life, p.kind, p.a, p.s], n * 4); aC.array.set(p.c, n * 3); n++; }
  puffI.g.instanceCount = n; aP.needsUpdate = aD.needsUpdate = aC.needsUpdate = true;
  n = 0; const s = sparkI.a;
  for (let i = sparks.length - 1; i >= 0; i--) { sparks[i].t += dt; if (sparks[i].t >= sparks[i].life) sparks.splice(i, 1); }
  for (const p of sparks) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05 && p.grav > 0) { p.y = 0.05; p.vy *= -0.4; }
    s.aP.array.set([p.x, p.y, p.z, p.size], n * 4); s.aV.array.set([p.vx, p.vy, p.vz], n * 3); s.aC.array.set([...p.c, 1 - (p.t / p.life) ** 2], n * 4); n++; }
  sparkI.g.instanceCount = n; s.aP.needsUpdate = s.aV.needsUpdate = s.aC.needsUpdate = true;
  n = 0; const f = flameI.a;
  for (let i = flames.length - 1; i >= 0; i--) { flames[i].t += dt; if (flames[i].t >= flames[i].life) flames.splice(i, 1); }
  for (const p of flames) { const k = Math.min(1, p.t * 4, (p.life - p.t) * 1.6); f.aP.array.set([p.x, p.y, p.z, p.size * (0.4 + 0.6 * k)], n * 4); f.aD.array.set([p.s, p.wide, p.a * k, 0], n * 4); n++; }
  flameI.g.instanceCount = n; f.aP.needsUpdate = f.aD.needsUpdate = true;
  drawArcs(dt);
  dome.mesh.visible = dome.life > 0;
  if (dome.life > 0) { dome.t += dt; dome.life -= dt; dome.r = dome.max * (1 - Math.exp(-dome.t * 7)); dome.mesh.scale.setScalar(dome.r); dome.u.uK.value = Math.min(1, dome.life * 1.2); }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.r += r.speed * dt; if (r.r >= r.max) rings.splice(i, 1); }
  ringPool.forEach((m, i) => { const r = rings[i]; m.visible = !!r && r.r > 0.5; if (m.visible) { m.position.set(r.x, r.y, r.z); m.scale.setScalar(r.r); m.material.uniforms.uR.value = r.r; m.material.uniforms.uC.value.set(r.color); m.material.uniforms.uK.value = Math.min(1, (1 - r.r / r.max) * 2.5) * r.fade; } });
}

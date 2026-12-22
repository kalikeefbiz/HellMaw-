// The Red Divide: an open quarry basin under a red sun, ringed by terraced rock and the UA-07 refinery.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene, noiseTex, TIME, HAZE, HAZE_GLSL, SUN } from './core.js';
import { panelTex } from './rig.js';
import { flame, puff, SMOKE, rnd } from './fx.js';

let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // fixed layout, same basin every run
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); const p = hash(a, b), q = hash(a + 1, b), r = hash(a, b + 1), w = hash(a + 1, b + 1); return p + (q - p) * s + (r - p) * t + (p - q - r + w) * s * t; };

export const START = { x: 0, z: -118 };
export const HIVES = [[-86, 8], [84, 34], [-8, 98]];
const mesas = [[-46, -52, 13, 17], [52, -44, 11, 12], [34, 78, 14, 20], [-62, 66, 12, 14], [6, 22, 7, 7], [104, -22, 12, 22], [-112, -44, 13, 20]];
export const colliders = mesas.map(([x, z, r]) => ({ x, z, r: r + 1.5 }));

const edgeR = (x, z) => { const a = Math.atan2(x, z); return 148 + Math.sin(a * 3 + 1) * 9 + Math.sin(a * 7) * 5; };
const dune = (x, z) => 1.9 * Math.sin(x * 0.031 + 1) * Math.cos(z * 0.027) + 0.8 * Math.sin(x * 0.071) * Math.sin(z * 0.063 + 2);
const terrace = (d, step, max) => { if (d <= 0) return 0; const h = Math.min(max, d * 1.9), t = h / step, f = t - Math.floor(t); return (Math.floor(t) + THREE.MathUtils.smoothstep(f, 0.3, 0.95)) * step; };
export function groundY(x, z) { return dune(x, z); }
function heightFull(x, z) {
  const n = vn(x * 0.09, z * 0.09) * 7 + vn(x * 0.3, z * 0.3) * 2 - 4.5;
  const gate = Math.max(0, 1 - Math.abs(x) / 34) * (z < 0 ? 1 : 0);
  let h = terrace(Math.hypot(x, z) - edgeR(x, z) + n - gate * 90, 8, 46 + vn(x * 0.02, z * 0.02) * 26);
  for (const [mx, mz, r, mh] of mesas) h = Math.max(h, terrace(r - Math.hypot(x - mx, z - mz) + n * 0.45, 5, mh));
  return dune(x, z) * Math.exp(-h * 0.2) + h + (h > 0 ? vn(x * 0.7, z * 0.7) * 1.1 : 0);
}
export const terrainY = heightFull;
export function groundNormal(x, z, out) { const e = 1.6; return out.set(dune(x - e, z) - dune(x + e, z), 2 * e, dune(x, z - e) - dune(x, z + e)).normalize(); }
// Keep a circle inside the basin and out of the rocks. Returns how hard it was pushed.
export function collide(p, r) {
  let push = 0; const d = Math.hypot(p.x, p.z), m = edgeR(p.x, p.z) - 5 - r;
  if (d > m) { p.x *= m / d; p.z *= m / d; push = d - m; }
  for (const c of colliders) { const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1, q = c.r + r; if (l < q) { p.x = c.x + dx / l * q; p.z = c.z + dz / l * q; push = Math.max(push, q - l); } }
  return push;
}
export const inside = (x, z, m = 8) => Math.hypot(x, z) < edgeR(x, z) - m && colliders.every(c => Math.hypot(x - c.x, z - c.z) > c.r + 3);

export const hiveU = { value: HIVES.map(([x, z]) => new THREE.Vector3(x, z, 1)) };
function buildTerrain() {
  const N = 230, S = 460, g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heightFull(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, envMapIntensity: 0.35 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uN = { value: noiseTex }; s.uniforms.uH = hiveU; s.uniforms.uT = TIME;
    s.vertexShader = 'varying vec3 vW, vNw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vNw = normal;');
    s.fragmentShader = `varying vec3 vW, vNw; uniform sampler2D uN; uniform vec3 uH[3]; uniform float uT; float gH; float gWet; vec3 gVein;
      vec4 tri(vec3 p, vec3 w){ return texture2D(uN, p.zy) * w.x + texture2D(uN, p.xz) * w.y + texture2D(uN, p.xy) * w.z; }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 Nw = normalize(vNw), w = pow(abs(Nw), vec3(5.)); w /= w.x + w.y + w.z;
        vec4 a = tri(vW * .011, w), b = tri(vW * .052, w), c = tri(vW * .24, w);
        float wall = smoothstep(.86, .6, Nw.y);
        float strata = texture2D(uN, vec2(.13, vW.y * .035 + a.r * .16)).g; strata = smoothstep(.3, .7, strata);
        vec3 rock = mix(vec3(.04,.012,.009), vec3(.2,.058,.034), strata * .75 + b.r * .4) * (.45 + c.g * .9);
        vec3 dirt = mix(vec3(.05,.021,.015), vec3(.155,.066,.045), b.g * .55 + a.b * .6) * (.6 + c.r * .65);
        float ruts = smoothstep(.55, .45, abs(fract(a.g * 9.) - .5)) ; dirt *= .82 + .18 * ruts;
        gWet = smoothstep(.6, .74, a.b) * (1. - wall) * smoothstep(.75, .35, b.r); dirt *= 1. - gWet * .6;
        diffuseColor.rgb = mix(dirt, rock, wall);
        float v = 0.; for (int i = 0; i < 3; i++) { float d = distance(vW.xz, uH[i].xy); v += smoothstep(34., 4., d) * uH[i].z; }
        float cr = pow(clamp(1. - abs(b.b * .7 + c.b * .3 - .5) * 13., 0., 1.), 2.);
        gVein = vec3(.62,.13,1.) * cr * v * (1.6 + .9 * sin(uT * 2.4 + a.r * 30.)); diffuseColor.rgb *= 1. - .65 * v * smoothstep(.2,.7,b.b);
        gH = b.r * 1.1 + c.r * .5 + c.g * .22 + (wall * strata * 1.2);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .16, gWet);')
      .replace('#include <normal_fragment_maps>', `
        vec3 dX = dFdx(-vViewPosition), dY = dFdy(-vViewPosition); vec3 r1 = cross(dY, normal), r2 = cross(normal, dX); float dt = dot(dX, r1);
        vec3 gr = sign(dt) * (dFdx(gH) * r1 + dFdy(gH) * r2); normal = normalize(abs(dt) * normal - gr * (1. - gWet) * .75 * exp(-length(vViewPosition) * .009));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gVein;');
  };
  const t = new THREE.Mesh(g, m); t.receiveShadow = true; t.castShadow = false; scene.add(t);
}

function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 24), new THREE.ShaderMaterial({ side: 1, depthWrite: false, uniforms: { uN: { value: noiseTex }, uT: TIME, uHz: { value: HAZE } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D uN; uniform float uT; uniform vec3 uHz; ${HAZE_GLSL}
      void main(){ vec3 v = normalize(d); vec3 S = vec3(${SUN.toArray().map(n => n.toFixed(4))}); float s = max(dot(v, S), 0.);
        vec3 hz = hazeColor(v, uHz); float h = max(v.y, 0.);
        vec2 u = v.xz / (h + .16) * .055; float n = texture2D(uN, u + uT * .0016).r * .6 + texture2D(uN, u * 2.7 - uT * .003).g * .4;
        float cl = smoothstep(.36, .78, n); vec3 dark = vec3(.02,.0075,.0085), lit = vec3(.12,.027,.02) + vec3(.6,.12,.045) * pow(s, 12.);
        vec3 c = mix(lit, dark, cl); c += lit * pow(clamp(1. - abs(n - .5) * 6., 0., 1.), 3.) * .7;
        c = mix(hz, c, smoothstep(.0, .3, h));
        float disc = smoothstep(.99865, .9989, s); float tx = texture2D(uN, v.xy * 6.).b;
        c = mix(c, vec3(3.,.3,.12) * (.65 + tx * .6), disc * (1. - cl * .5)); c += vec3(1.,.16,.06) * pow(s, 260.) * .5;
        gl_FragColor = vec4(c, 1.); }` }));
  m.renderOrder = -10; m.frustumCulled = false; scene.add(m);
}

// Set dressing is merged per material so the whole basin stays at a handful of draw calls.
function batcher() {
  const groups = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  return {
    add(geo, mat, x, y, z, ry = 0, rx = 0, rz = 0, root) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      g.applyMatrix4(M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), one)); if (root) g.applyMatrix4(root);
      if (!groups.has(mat)) groups.set(mat, []); groups.get(mat).push(g);
    },
    build(shadow = true) { for (const [mat, l] of groups) { const m = new THREE.Mesh(mergeGeometries(l), mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); } },
  };
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r, h, s = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, h, s);
const at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
const canvasTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const flames0 = [];

export function buildWorld(M3D, mat3d, eagle) {
  buildTerrain(); buildSky();
  const B = batcher(), pt = panelTex(1, 1);
  const iron = new THREE.MeshStandardMaterial({ map: pt.map, bumpMap: pt.bump, bumpScale: 2, metalness: 0.75, roughness: 0.55, color: 0x9a8a84 });
  const rust = new THREE.MeshStandardMaterial({ map: pt.map, metalness: 0.5, roughness: 0.8, color: 0xc07a52 });
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.5, 0.2) }), amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 1.7, 0.4) });

  // Lattice trestle: two legs with cross bracing and a deck.
  const truss = (len, h, root) => {
    for (let x = -len / 2; x <= len / 2 + 0.1; x += len / Math.round(len / 13)) {
      for (const z of [-2.4, 2.4]) B.add(box(0.7, h, 0.7), iron, x, h / 2, z, 0, 0, 0, root);
      for (let y = 2; y < h - 2; y += 4.6) { const a = Math.atan2(4.6, 4.8); for (const s of [-1, 1]) B.add(box(0.24, 6.6, 0.24), rust, x, y + 2.2, 0, 0, s * (Math.PI / 2 - a), 0, root); }
      B.add(box(0.3, 0.7, 0.9), amber, x, h * 0.55, 2.85, 0, 0, 0, root);
    }
    B.add(box(len + 2, 0.7, 6.4), iron, 0, h, 0, 0, 0, 0, root);
    for (const z of [-3.1, 3.1]) { B.add(box(len + 2, 0.14, 0.14), rust, 0, h + 1.5, z, 0, 0, 0, root); for (let x = -len / 2; x <= len / 2; x += 3) B.add(box(0.12, 1.4, 0.12), rust, x, h + 0.9, z, 0, 0, 0, root); }
    B.add(box(len, 0.14, 0.1), red, 0, h - 0.1, 3.24, 0, 0, 0, root);
  };
  // Pipeline: a flanged tube with a glowing seam, resting on piers.
  const pipe = (len, r, h, root) => {
    B.add(cyl(r, len, 24), iron, 0, h, 0, 0, 0, Math.PI / 2, root);
    for (let x = -len / 2; x <= len / 2 + 0.1; x += 8) { B.add(cyl(r * 1.16, 0.8, 24), rust, x, h, 0, 0, 0, Math.PI / 2, root); if ((x / 8 | 0) % 2 === 0 && h > r + 1) B.add(box(1.4, h, 1.8), iron, x, h / 2 - r * 0.4, 0, 0, 0, 0, root); }
    for (const s of [-1, 1]) B.add(box(len, 0.16, 0.12), red, 0, h + r * 0.5, s * r * 0.88, 0, 0, 0, root);
  };
  pipe(150, 2.6, 24, at(-20, 0, 146, 0.12)); truss(64, 21, at(-118, 0, 76, Math.PI * 0.36)); truss(58, 24, at(120, 0, 78, -Math.PI * 0.32));
  pipe(110, 2.2, 13, at(136, 0, 8, Math.PI / 2 + 0.12)); pipe(90, 1.9, 11, at(-138, 0, -34, Math.PI / 2 - 0.2)); truss(50, 18, at(108, 0, -92, Math.PI * 0.26)); 

  // Bucket-wheel excavator, wrecked against the west wall.
  {
    const root = at(-124, 2, 44, 0.95), W = (g, m, a, r, z) => { g.rotateZ(a); g.translate(Math.cos(a + Math.PI / 2) * r, Math.sin(a + Math.PI / 2) * r, z); B.add(g, m, 24, 17, 0, 0, 0, 0, root); };
    B.add(new THREE.TorusGeometry(12, 1, 10, 40), rust, 24, 17, 1.7, 0, 0, 0, root); B.add(new THREE.TorusGeometry(12, 1, 10, 40), rust, 24, 17, -1.7, 0, 0, 0, root);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; W(box(0.9, 12, 1), iron, a, 6, 0); W(box(4, 3, 5), rust, a, 13.6, 0); }
    B.add(cyl(3, 5, 20), iron, 24, 17, 0, 0, Math.PI / 2, 0, root); B.add(cyl(1.4, 5.4, 20), amber, 24, 17, 0, 0, Math.PI / 2, 0, root);
    for (const z of [-3.4, 3.4]) { B.add(box(44, 1.6, 0.8), rust, 2, 21, z, 0, 0, -0.18, root); B.add(box(44, 0.9, 0.7), rust, 2, 25.5, z, 0, 0, -0.08, root); for (let x = -18; x < 22; x += 5) B.add(box(0.5, 6, 0.5), rust, x, 23.5 - x * 0.12, z, 0, 0, 0.7, root); }
    B.add(box(16, 14, 13), iron, -20, 17, 0, 0, 0, 0, root); B.add(box(22, 9, 16), iron, -20, 5, 0, 0, 0, 0, root); B.add(box(8, 0.5, 0.2), amber, -20, 20, 6.7, 0, 0, 0, root);
    B.add(box(0.9, 30, 0.9), rust, -14, 34, 0, 0, 0, 0.35, root);
  }
  // Supply crates and rubble across the floor.
  const rock = [0, 1, 2].map(() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.72 + hash(Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9 + p.getZ(i) * 5)) * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); } g.computeVertexNormals(); return g; });
  const stone = new THREE.MeshStandardMaterial({ color: 0x4d1d13, roughness: 0.95, flatShading: true, envMapIntensity: 0.4 });
  for (let i = 0; i < 230; i++) { const a = R() * 7, d = Math.sqrt(R()) * 142, x = Math.sin(a) * d, z = Math.cos(a) * d, s = 0.25 + R() ** 5 * 3.2; const g = rock[i % 3].clone(); g.scale(s, s, s); B.add(g, stone, x, groundY(x, z) + s * 0.15, z, R() * 6); }
  for (const [x, z] of [[-24, -92], [26, -84], [70, 4], [-70, -22], [40, 112], [-36, 40]]) { colliders.push({ x, z, r: 4.2 }); for (let i = 0; i < 5; i++) { const s = 1.6 + R(); B.add(box(s * 1.6, s, s), R() < 0.4 ? rust : iron, x + rnd(6), groundY(x, z) + s / 2 + (i > 3 ? 2 : 0), z + rnd(5), R() * 3); } }
  B.build();

  // Refinery on the rim: silhouettes already sunk in haze.
  {
    const g = [], add = (geo, x, y, z) => { const n = geo.toNonIndexed(); n.translate(x, y, z); g.push(n); }, lights = [];
    for (let i = 0; i < 95; i++) { const a = -1.5 + R() * 3 + (i % 5 === 0 ? 1.8 : 0), d = 255 + R() * 170, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 26 + R() ** 2 * 78, r = 2 + R() * 5;
      if (i % 4 === 0) add(new THREE.SphereGeometry(16 + R() * 12, 20, 12), x, 34, z); add(i % 3 ? cyl(r, h, 10, r * 0.8) : box(r * 3, h * 0.7, r * 3), x, 30 + h / 2, z); add(box(r * 4, 2, r * 4), x, 30 + h * 0.6, z);
      if (i % 9 === 0) flames0.push([x, 32 + h, z, 24]); for (let k = 0; k < 5; k++) lights.push(x + rnd(r * 3), 34 + R() * h, z - Math.sign(z) * r * 1.6); }
    const geo = mergeGeometries(g.map(q => { q.deleteAttribute('uv'); return q; }));
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uHz: { value: HAZE } },
      vertexShader: 'varying vec3 w, n; void main(){ w = position; n = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 w, n; uniform vec3 uHz; ${HAZE_GLSL} void main(){ vec3 v = w - cameraPosition; float d = length(v); v /= d; vec3 c = vec3(.012,.005,.005) + vec3(.2,.035,.015) * max(0., dot(n, normalize(vec3(.3,.5,1.)))); gl_FragColor = vec4(mix(c, hazeColor(v, uHz), clamp(.42 + d * .0009 - w.y * .0022, .2, .95)), 1.); }` }));
    scene.add(m);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
    scene.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(2.6, 0.8, 0.25), size: 1.5, fog: false })));
  }

  // The mothership: a brute carapace the size of a city block, hanging under the clouds with tendrils trailing.
  {
    const g = new THREE.Group(), b = M3D.brute_body, dark = new THREE.ShaderMaterial({ uniforms: { uHz: { value: HAZE }, uE: { value: b.emis }, uT: TIME },
      vertexShader: 'varying vec3 w, n; varying vec2 u; void main(){ u = uv; vec4 q = modelMatrix * vec4(position,1.); w = q.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `varying vec3 w, n; varying vec2 u; uniform vec3 uHz; uniform sampler2D uE; uniform float uT; ${HAZE_GLSL} void main(){ vec3 v = normalize(w - cameraPosition), N = normalize(n); vec3 c = vec3(.012,.006,.009) + vec3(.4,.07,.03) * pow(max(0., dot(N, vec3(.17,-.1,.98))), 1.5) * .6 + vec3(.05,.015,.02) * max(0., -N.y); vec3 e = texture2D(uE, u).rgb; c += vec3(1.,.1,.05) * max(e.g, e.b) * (3.5 + sin(uT * 1.3)); gl_FragColor = vec4(mix(c, hazeColor(v, uHz), .5), 1.); }` });
    const hull = new THREE.Mesh(b.geo, dark); hull.scale.set(330, 150, 250); hull.rotation.x = 0.25; g.add(hull);
    const L = M3D.crawler_leg, t = new THREE.InstancedMesh(L.geo, dark.clone(), 14); dark.uniforms.uE.value = b.emis; t.material.uniforms.uE = { value: L.emis }; t.material.uniforms.uHz = { value: HAZE }; t.material.uniforms.uT = TIME;
    t.material.vertexShader = dark.vertexShader.replace(/modelMatrix/g, '(modelMatrix * instanceMatrix)');
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, o = new THREE.Object3D(); o.position.set(Math.sin(a) * 100, -62 - R() * 14, Math.cos(a) * 66); o.rotation.set(0, a - 1.57, -0.35 - R() * 0.4); o.scale.setScalar(100 + R() * 60); o.updateMatrix(); t.setMatrixAt(i, o.matrix); }
    t.frustumCulled = false; g.add(t); g.position.set(-215, 262, 520); g.rotation.y = 2.75; scene.add(g); world.ship = g;
  }

  // The UA-07 gate HellMaw rolled out of, and wrecks from everyone who tried before.
  const place = (n, w, x, z, ry, sink = 0) => { const a = M3D[n], bb = a.geo.boundingBox, s = w / (bb.max.x - bb.min.x), m = new THREE.Mesh(a.geo, a.mat || (a.mat = mat3d(n, 2.8))); m.scale.setScalar(s); m.position.set(x, groundY(x, z) - bb.min.y * s - sink, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  place('gate', 78, 0, -166, 0, 1);
  for (const [x, z, ry, burn] of [[-17, -70, 0.7, 1], [30, -8, 2.4, 1], [-40, 14, 4, 0], [66, 74, 1, 1], [-26, 122, 5.4, 0], [18, 60, 3.2, 1], [-98, -10, 0.2, 1], [78, -72, 5, 0]]) {
    place('wreck', 8.5, x, z, ry, 0.35).rotation.z = rnd(0.18); colliders.push({ x, z, r: 3.4 }); if (burn) flames0.push([x, groundY(x, z) + 1.8, z, 5.5], [x + 1.5, groundY(x, z) + 1.2, z + 1, 4]);
  }
  for (let i = 0; i < 16; i++) { const a = -0.45 + i * 0.06 + (i > 7 ? 0.0 : 0); const x = (i - 7.5) * 5.2, z = -101 + Math.abs(i - 7.5) * 1.3; if (Math.abs(i - 7.5) < 2.2) continue; place('barrier', 4.6, x, z, a * 0.6, 0.1); colliders.push({ x, z, r: 1.9 }); }

  // Cloth banners from the concept.
  const banner = canvasTex(256, 640, (g, w, h) => { g.fillStyle = '#4a0d0a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.16})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 12 + Math.random() * 50); }
    g.globalAlpha = 0.88; g.drawImage(eagle.image, 38, 60, 180, 180 * eagle.image.height / eagle.image.width); g.fillStyle = '#e6dcd8'; g.textAlign = 'center'; g.font = '700 62px "Arial Narrow", Arial'; ['THE', 'RED', 'DIVIDE', '/03'].forEach((s, i) => g.fillText(s, w / 2, 330 + i * 72, 210)); });
  for (const [x, z, y, ry] of [[-45, -148, 24, 0], [45, -148, 24, 0], [98, 62, 15, -2.2], [-97, 60, 13, 2.2]]) { const g = new THREE.PlaneGeometry(9, 22, 8, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.9 + p.getY(i) * 0.3) * 0.35); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: banner, side: 2, roughness: 0.95 })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); }
  resetFlames();
}
export function resetFlames() {
  for (const [x, y, z, s] of flames0) flame(x, y, z, s, { wide: 0.75, a: 0.9 });
  // Fire lines burning along the basin floor.
  for (const [cx, cz, r, a0, a1] of [[-20, -30, 34, 0.4, 1.5], [55, 20, 26, 3.4, 5], [-60, 100, 24, 1.2, 2.6], [90, -50, 20, 4, 5.6]]) for (let a = a0; a < a1; a += 0.13) { const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; flame(x, groundY(x, z) - 0.2, z, rnd(4.5, 9), { wide: 1.2 }); }
}
export const world = { ship: null };
let smokeT = 0;
export function updateWorld(dt, p) {
  if (world.ship) world.ship.position.y = 262 + Math.sin(TIME.value * 0.13) * 4;
  smokeT -= dt; if (smokeT > 0) return; smokeT = 0.16;
  const f = flames0[Math.random() * flames0.length | 0]; if (Math.hypot(f[0] - p.x, f[2] - p.z) < 130) puff(SMOKE, { x: f[0], y: f[1] + f[3] * 0.6, z: f[2] }, { x: rnd(1), y: 4, z: rnd(1) }, 3, 4.5, { grow: 2.4, drag: 0.1, a: 0.5, color: 0x1c0d0a });
}

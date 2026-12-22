// HellMaw's body: tracks, hull core, the four cannon arms and the voxel barrier that stops arms passing through the hull.
// Carried over from the first HellMaw build, where it was tuned against the Meshy models.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { scene, glowTex } from './core.js';

export const T = {
  hullScale: 3.62, hullLift: 0.62, hullZ: 0.1,
  track: { half: 2.5, r: 1.0, pitch: 0.34, w: 0.74, xs: [1.62, 2.42] },
  pods: [
    { x: -1.95, y: 4.75, z: -0.1, len: 3.3, side: -1 },
    { x: 1.95, y: 4.75, z: -0.1, len: 3.3, side: 1 },
    { x: -2.25, y: 2.95, z: 0.55, len: 2.8, side: -1 },
    { x: 2.25, y: 2.95, z: 0.55, len: 2.8, side: 1 },
  ],
  pitchMin: -0.62, pitchMax: 0.9, yawMax: 0.95,
};
export const tank = new THREE.Group();
export const chassis = new THREE.Group();
tank.add(chassis); scene.add(tank);
function wornMetalTextures() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const r = document.createElement('canvas'); r.width = r.height = N; const gr = r.getContext('2d');
  const img = g.createImageData(N, N), rim = gr.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const e = Math.min(x, y, N - 1 - x, N - 1 - y) / N;
    const grit = Math.random() * 26 - 13;
    const wear = Math.max(0, 1 - e / 0.075) * (0.55 + Math.random() * 0.45);
    const v = 58 + grit + wear * 120;
    const i = (y * N + x) * 4;
    img.data[i] = v; img.data[i + 1] = v * 0.97; img.data[i + 2] = v * 0.94; img.data[i + 3] = 255;
    const ro = 175 - wear * 120 + grit * 1.5;
    rim.data[i] = 255; rim.data[i + 1] = ro; rim.data[i + 2] = 0; rim.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); gr.putImageData(rim, 0, 0);
  g.strokeStyle = 'rgba(190,190,195,0.18)'; g.lineWidth = 1;
  for (let k = 0; k < 40; k++) { g.beginPath(); const x = Math.random() * N, y = Math.random() * N, a = Math.random() * 6; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30); g.stroke(); }
  g.fillStyle = 'rgba(40,22,12,0.35)';
  for (let k = 0; k < 60; k++) { g.beginPath(); g.arc(N * 0.15 + Math.random() * N * 0.7, N * 0.15 + Math.random() * N * 0.7, 4 + Math.random() * 14, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  return { map, rough: new THREE.CanvasTexture(r) };
}
function panelCanvas() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = '#26272a'; g.fillRect(0, 0, N, N);
  for (let k = 0; k < 3000; k++) { const v = 30 + Math.random() * 18; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(Math.random() * N, Math.random() * N, 2, 2); }
  const panels = [[8, 8, 240, 160], [256, 8, 248, 100], [256, 116, 120, 52], [384, 116, 120, 52], [8, 176, 160, 160], [176, 176, 328, 160], [8, 344, 330, 160], [346, 344, 158, 160]];
  for (const [x, y, w, h] of panels) {
    const grd = g.createLinearGradient(x, y, x, y + h); grd.addColorStop(0, '#34353a'); grd.addColorStop(1, '#222327');
    g.fillStyle = grd; g.fillRect(x, y, w, h);
    g.strokeStyle = '#0c0c0e'; g.lineWidth = 5; g.strokeRect(x, y, w, h);
    g.strokeStyle = 'rgba(160,160,170,0.25)'; g.lineWidth = 1.5; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    g.fillStyle = '#4a4b50';
    for (const [rx, ry] of [[x + 12, y + 12], [x + w - 12, y + 12], [x + 12, y + h - 12], [x + w - 12, y + h - 12]]) { g.beginPath(); g.arc(rx, ry, 4, 0, 7); g.fill(); }
  }
  g.fillStyle = '#0b0b0d';
  for (let i = 0; i < 9; i++) g.fillRect(200, 210 + i * 12, 260, 6);
  g.fillStyle = 'rgba(120,40,20,0.18)';
  for (let k = 0; k < 30; k++) { g.beginPath(); g.arc(Math.random() * N, N * 0.75 + Math.random() * N * 0.25, 6 + Math.random() * 22, 0, 7); g.fill(); }
  return c;
}
const PANEL = panelCanvas();
export function panelTex(rx = 1, ry = 1) {
  const map = new THREE.CanvasTexture(PANEL); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const bump = new THREE.CanvasTexture(PANEL);
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return { map, bump };
}
function contactShadowTex() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = Math.abs(x / N - 0.5) * 2, dy = Math.abs(y / N - 0.5) * 2;
    const d = Math.pow(Math.pow(dx, 4) + Math.pow(dy, 4), 0.25);
    const a = Math.max(0, 1 - Math.max(0, d - 0.55) / 0.45); const i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 0; img.data[i + 3] = a * a * 255;
  }
  g.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}

function buildTracks() {
  const { half, r, pitch, w, xs } = T.track;
  const th = 0.15, rc = r - th / 2;
  const straight = half * 2, arc = Math.PI * rc;
  const P = 2 * straight + 2 * arc;
  const count = Math.round(P / pitch);
  const step = P / count;
  const plate = new THREE.BoxGeometry(w, th * 0.7, step * 0.86);
  const grouser = new THREE.BoxGeometry(w * 0.96, 0.07, 0.09); grouser.translate(0, th * 0.42, -step * 0.18);
  const guide = new THREE.BoxGeometry(0.1, 0.12, step * 0.5); guide.translate(0, -th * 0.5, 0);
  const pinA = new THREE.CylinderGeometry(0.045, 0.045, w * 1.04, 8); pinA.rotateZ(Math.PI / 2); pinA.translate(0, 0, step * 0.44);
  const linkGeo = mergeGeometries([plate, grouser, guide, pinA]);
  const wm = wornMetalTextures();
  const linkMat = new THREE.MeshStandardMaterial({ map: wm.map, roughnessMap: wm.rough, color: 0xb8bac0, metalness: 0.82, roughness: 1, envMapIntensity: 0.7 });
  const sprocket = (() => {
    const parts = [new THREE.CylinderGeometry(0.84, 0.84, w * 0.62, 36).toNonIndexed()];
    for (let i = 0; i < 8; i++) { const lug = new THREE.BoxGeometry(w * 0.66, 0.16, 0.16).toNonIndexed(); lug.translate(0, 0.62, 0); lug.rotateX((i / 8) * Math.PI * 2); parts.push(lug); }
    const g = mergeGeometries(parts); g.rotateZ(Math.PI / 2); return g;
  })();
  const road = new THREE.CylinderGeometry(0.4, 0.4, w * 0.7, 28); road.rotateZ(Math.PI / 2);
  const roller = new THREE.CylinderGeometry(0.15, 0.15, w * 0.5, 16); roller.rotateZ(Math.PI / 2);
  const ringBig = new THREE.TorusGeometry(0.52, 0.035, 8, 40); ringBig.rotateY(Math.PI / 2);
  const ringSmall = new THREE.TorusGeometry(0.24, 0.025, 8, 28); ringSmall.rotateY(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.12, 6); hubGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ map: wm.map, roughnessMap: wm.rough, color: 0x6a6c72, metalness: 0.8, roughness: 1 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff1a0a, emissiveIntensity: 2.6 });
  const units = [];
  for (const side of [-1, 1]) for (const x of xs) units.push(side * x);
  const nUnits = units.length;
  const links = new THREE.InstancedMesh(linkGeo, linkMat, count * nUnits);
  links.castShadow = true; links.receiveShadow = true;
  const roadZ = [1.72, 0.86, 0, -0.86, -1.72], rollZ = [1.2, -1.2];
  const spro = new THREE.InstancedMesh(sprocket, wheelMat, 2 * nUnits);
  const roads = new THREE.InstancedMesh(road, wheelMat, roadZ.length * nUnits);
  const rolls = new THREE.InstancedMesh(roller, wheelMat, rollZ.length * nUnits);
  const ringsB = new THREE.InstancedMesh(ringBig, ringMat, 2 * nUnits * 2);
  const ringsS = new THREE.InstancedMesh(ringSmall, ringMat, roadZ.length * nUnits * 2);
  const hubs = new THREE.InstancedMesh(hubGeo, wheelMat, (2 + roadZ.length) * nUnits * 2);
  for (const m of [spro, roads, rolls]) { m.castShadow = true; m.receiveShadow = true; }
  chassis.add(links, spro, roads, rolls, ringsB, ringsS, hubs);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), small = new THREE.Vector3(0.6, 0.6, 0.6);
  const tangent = new THREE.Vector3(), normal = new THREE.Vector3(), lat = new THREE.Vector3(1, 0, 0), basis = new THREE.Matrix4();
  function sample(s, out, outT, outN) {
    s = ((s % P) + P) % P;
    if (s < straight) { out.set(0, r + rc, -half + s); outT.set(0, 0, 1); outN.set(0, 1, 0); return; }
    s -= straight;
    if (s < arc) { const a = s / rc; out.set(0, r + Math.cos(a) * rc, half + Math.sin(a) * rc); outT.set(0, -Math.sin(a), Math.cos(a)); outN.set(0, Math.cos(a), Math.sin(a)); return; }
    s -= arc;
    if (s < straight) { out.set(0, r - rc, half - s); outT.set(0, 0, -1); outN.set(0, -1, 0); return; }
    s -= straight;
    const a = s / rc; out.set(0, r - Math.cos(a) * rc, -half - Math.sin(a) * rc); outT.set(0, Math.sin(a), -Math.cos(a)); outN.set(0, -Math.cos(a), -Math.sin(a));
  }
  // Each track unit keeps its own travel, so the tank can pivot (one side forward, the other back).
  const travel = new Float32Array(nUnits);
  function update(dist, dYaw) {
    for (let u = 0; u < nUnits; u++) travel[u] += dist - dYaw * units[u];
    let k = 0;
    for (let u = 0; u < nUnits; u++) {
      const ux = units[u], tr = travel[u];
      for (let i = 0; i < count; i++) {
        sample(i * step - tr, v, tangent, normal);
        v.x = ux;
        basis.makeBasis(lat, normal, tangent);
        q.setFromRotationMatrix(basis);
        m4.compose(v, q, s1); links.setMatrixAt(k++, m4);
      }
    }
    links.instanceMatrix.needsUpdate = true;
    let a = 0, b = 0, c = 0, rb = 0, rs = 0, h = 0;
    for (let u = 0; u < nUnits; u++) {
      const ux = units[u], tr = travel[u];
      const angBig = -tr / rc, angRoad = -tr / 0.4, angRoll = tr / 0.15;
      for (const z of [half, -half]) {
        q.setFromAxisAngle(lat, angBig);
        spro.setMatrixAt(a++, m4.compose(v.set(ux, r, z), q, s1));
        for (const sgn of [-1, 1]) {
          ringsB.setMatrixAt(rb++, m4.compose(v.set(ux + sgn * w * 0.32, r, z), q, s1));
          hubs.setMatrixAt(h++, m4.compose(v.set(ux + sgn * w * 0.33, r, z), q, s1));
        }
      }
      for (const z of roadZ) {
        q.setFromAxisAngle(lat, angRoad);
        roads.setMatrixAt(b++, m4.compose(v.set(ux, 0.55, z), q, s1));
        for (const sgn of [-1, 1]) {
          ringsS.setMatrixAt(rs++, m4.compose(v.set(ux + sgn * w * 0.36, 0.55, z), q, s1));
          hubs.setMatrixAt(h++, m4.compose(v.set(ux + sgn * w * 0.37, 0.55, z), q, small));
        }
      }
      for (const z of rollZ) { q.setFromAxisAngle(lat, angRoll); rolls.setMatrixAt(c++, m4.compose(v.set(ux, 2 * r - 0.3, z), q, s1)); }
    }
    for (const m of [spro, roads, rolls, ringsB, ringsS, hubs]) m.instanceMatrix.needsUpdate = true;
  }
  update(0, 0);
  return { update };
}

function buildChassisCore() {
  const pt = panelTex();
  const mat = new THREE.MeshStandardMaterial({ map: pt.map, bumpMap: pt.bump, bumpScale: 2.2, color: 0xffffff, metalness: 0.7, roughness: 0.58 });
  const g = new THREE.Group();
  const belly = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.25, 6.3), mat); belly.position.set(0, 1.1, 0);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.9, 1.0), mat); nose.position.set(0, 0.95, 3.25); nose.rotation.x = 0.5;
  g.add(belly, nose);
  for (const sx of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 6.0), mat); beam.position.set(sx * 2.02, 1.0, 0); g.add(beam);
    const beam2 = beam.clone(); beam2.position.y = 1.85; g.add(beam2);
  }
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff1a0a, emissiveIntensity: 6 });
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.04), lightMat); l.position.set(-0.6 + i * 0.3, 1.25, 3.66); g.add(l); }
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.26, 0.12), new THREE.MeshStandardMaterial({ color: 0x0e0e10, metalness: 0.8, roughness: 0.4 }));
  hood.position.set(0, 1.25, 3.58); g.add(hood);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const cs = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 7.6), new THREE.MeshBasicMaterial({ map: contactShadowTex(), color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  cs.rotation.x = -Math.PI / 2; cs.position.y = 0.02; cs.renderOrder = 1;
  tank.add(cs);
  chassis.add(g);
}

export const pods = [];
function buildPods(podScene, podMat) {
  const geo = podScene.geometry; geo.computeBoundingBox();
  const bb = geo.boundingBox, size = new THREE.Vector3(), centre = new THREE.Vector3();
  bb.getSize(size); bb.getCenter(centre);
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x1d1e21, metalness: 0.85, roughness: 0.4 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff1a0a, emissiveIntensity: 5 });
  for (const cfg of T.pods) {
    const pivot = new THREE.Group();
    pivot.position.set(cfg.x, cfg.y, cfg.z);
    pivot.rotation.order = 'YXZ';
    const recoil = new THREE.Group(); pivot.add(recoil);
    const mesh = new THREE.Mesh(geo, podMat.clone());
    const s = cfg.len / size.x;
    mesh.scale.setScalar(s);
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(0, 0, cfg.len / 2);
    mesh.position.add(new THREE.Vector3(centre.z, -centre.y, -centre.x).multiplyScalar(s));
    mesh.castShadow = true; mesh.receiveShadow = true;
    recoil.add(mesh);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2a10, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.0 }));
    glow.position.set(0, 0, cfg.len + 0.05); recoil.add(glow);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc2a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    core.position.set(0, 0, cfg.len + 0.08); core.scale.setScalar(0.4); recoil.add(core); glow.userData.core = core;
    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.75, 20), jointMat);
    knuckle.rotation.z = Math.PI / 2; knuckle.position.set(-cfg.side * 0.55, 0, 0.55);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 32), ringMat); ring.rotation.y = Math.PI / 2;
    ring.position.copy(knuckle.position); ring.position.x -= cfg.side * 0.39;
    pivot.add(knuckle, ring);
    knuckle.userData.ring = ring;
    chassis.add(pivot);
    pods.push({
      cfg, pivot, recoil, mesh, glow, knuckle,
      yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, recoilX: 0, recoilV: 0, cooldown: 0, blocked: false, inArc: false, screenSide: cfg.side > 0 ? 'left' : 'right',
      box: { hw: size.z * s / 2, hh: size.y * s / 2, len: cfg.len },
    });
  }
}

// ---------------------------------------------------------------- collision barrier (from the showcase)
const VOX = { size: 0.15, min: new THREE.Vector3(-4.5, -0.2, -5.1), nx: 60, ny: 52, nz: 68, grid: null };
function voxIndex(x, y, z) {
  const i = Math.floor((x - VOX.min.x) / VOX.size), j = Math.floor((y - VOX.min.y) / VOX.size), k = Math.floor((z - VOX.min.z) / VOX.size);
  if (i < 0 || j < 0 || k < 0 || i >= VOX.nx || j >= VOX.ny || k >= VOX.nz) return -1;
  return i + VOX.nx * (j + VOX.ny * k);
}
function voxMarkBox(x0, x1, y0, y1, z0, z1) {
  for (let x = x0; x <= x1; x += VOX.size * 0.5) for (let y = y0; y <= y1; y += VOX.size * 0.5) for (let z = z0; z <= z1; z += VOX.size * 0.5) {
    const i = voxIndex(x, y, z); if (i >= 0) VOX.grid[i] = 1;
  }
}
let jointAsset = null;
function placeJoint(pod, shift) {
  const { geo, mat, size, centre } = jointAsset;
  const side = pod.cfg.side;
  const s = 1.15 / size.z;
  const axisLen = size.x * s;
  const stretch = Math.max(1, (shift + 0.5) / axisLen);
  const holder = new THREE.Group();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(-centre.x, -centre.y, -centre.z);
  m.castShadow = true; m.receiveShadow = true;
  holder.add(m);
  holder.scale.set(s * stretch, s, s);
  holder.rotation.y = side > 0 ? Math.PI : 0;
  const len = axisLen * stretch;
  holder.position.set(-side * (pod.box.hw + len / 2 - 0.22), -0.05, Math.min(0.75, pod.box.len * 0.22));
  pod.pivot.add(holder);
  pod.knuckle.visible = false; pod.knuckle.userData.ring.visible = false;
  pod.joint = holder;
}
function buildBarrier(hullMeshRef) {
  VOX.grid = new Uint8Array(VOX.nx * VOX.ny * VOX.nz);
  chassis.updateMatrixWorld(true);
  const toChassis = new THREE.Matrix4().copy(chassis.matrixWorld).invert().multiply(hullMeshRef.matrixWorld);
  const pos = hullMeshRef.geometry.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(toChassis);
    const k = voxIndex(v.x, v.y, v.z); if (k >= 0) VOX.grid[k] = 1;
  }
  const { half, r, w, xs } = T.track;
  for (const sx of [-1, 1]) voxMarkBox(sx > 0 ? xs[0] - w / 2 : -xs[1] - w / 2, sx > 0 ? xs[1] + w / 2 : -xs[0] + w / 2, 0, 2 * r + 0.05, -half - r, half + r);
  voxMarkBox(-1.25, 1.25, 0.4, 1.8, -3.2, 3.7);
  for (const pod of pods) {
    const pts = [];
    const { hw, hh, len } = pod.box;
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) for (let c = 0; c <= 16; c++) {
      if (a > 0 && a < 4 && b > 0 && b < 4 && c > 0 && c < 16) continue;
      pts.push(new THREE.Vector3(-hw + (2 * hw * a) / 4, -hh + (2 * hh * b) / 4, (len * c) / 16));
    }
    pod.samples = pts;
    pod.ignore = new Uint8Array(pts.length);
    for (let n = 0; n < pts.length; n++) if (pts[n].z < 0.02) pod.ignore[n] = 1;
  }
  for (const pod of [...pods].sort((a, b) => b.cfg.y - a.cfg.y)) {
    let shift = 0;
    while (!poseClear(pod, 0, 0) && shift < 2.0) { pod.pivot.position.x += pod.cfg.side * 0.05; shift += 0.05; }
    pod.pivot.position.x += pod.cfg.side * 0.06; shift += 0.06;
    pod.knuckle.scale.set(1, (0.75 + shift) / 0.75, 1);
    pod.knuckle.position.x = -pod.cfg.side * (0.55 + shift / 2);
    if (jointAsset) placeJoint(pod, shift);
  }
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _l = new THREE.Vector3();
const voxHit = (p) => { const i = voxIndex(p.x, p.y, p.z); return i >= 0 && VOX.grid[i] === 1; };
function poseQuat(yaw, pitch, out) { _e.set(-pitch, yaw, 0, 'YXZ'); return out.setFromEuler(_e); }
export function poseClear(pod, yaw, pitch) {
  if (!VOX.grid) return true;
  poseQuat(yaw, pitch, _q);
  const others = pod.neighbours || (pod.neighbours = pods.filter(o => o !== pod && o.cfg.side === pod.cfg.side));
  for (const o of others) poseQuat(o.yaw, o.pitch, o._inv || (o._inv = new THREE.Quaternion())).invert();
  for (let n = 0; n < pod.samples.length; n++) {
    if (pod.ignore[n]) continue;
    _p.copy(pod.samples[n]).applyQuaternion(_q).add(pod.pivot.position);
    if (voxHit(_p)) return false;
    for (const o of others) {
      _l.copy(_p).sub(o.pivot.position).applyQuaternion(o._inv);
      const m = 0.12;
      if (Math.abs(_l.x) < o.box.hw + m && Math.abs(_l.y) < o.box.hh + m && _l.z > -m && _l.z < o.box.len + m) return false;
    }
  }
  return true;
}

function placeSkull(hullMesh, skullTex) {
  chassis.updateMatrixWorld(true);
  // Find the front plate by casting a ray at the hull's nose, then project the emblem onto the real surface.
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 3.3, 14), new THREE.Vector3(0, -0.08, -1).normalize());
  const hit = ray.intersectObject(hullMesh, false)[0];
  if (!hit) return;
  const n = hit.face.normal.clone().transformDirection(hullMesh.matrixWorld);
  const helper = new THREE.Object3D(); helper.position.copy(hit.point); helper.lookAt(hit.point.clone().add(n));
  const geo = new DecalGeometry(hullMesh, hit.point, helper.rotation, new THREE.Vector3(1.35, 1.35, 1.2));
  geo.applyMatrix4(new THREE.Matrix4().copy(chassis.matrixWorld).invert());
  const mat = new THREE.MeshStandardMaterial({ map: skullTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.55, metalness: 0.35, emissive: 0xff2010, emissiveMap: skullTex, emissiveIntensity: 0.35 });
  const decal = new THREE.Mesh(geo, mat); decal.renderOrder = 2;
  chassis.add(decal);
}

// ---------------------------------------------------------------- shadow proxies
const shadowOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function addShadowProxy(main, proxyGeo) {
  main.geometry.computeBoundingBox(); proxyGeo.computeBoundingBox();
  const a = main.geometry.boundingBox, b = proxyGeo.boundingBox;
  const sa = a.getSize(new THREE.Vector3()), sb = b.getSize(new THREE.Vector3());
  const proxy = new THREE.Mesh(proxyGeo, shadowOnlyMat);
  proxy.scale.set(sa.x / sb.x, sa.y / sb.y, sa.z / sb.z);
  proxy.position.copy(a.min).sub(b.min.clone().multiply(proxy.scale));
  proxy.castShadow = true; proxy.receiveShadow = false; proxy.renderOrder = -1;
  main.castShadow = false;
  main.add(proxy);
}


export const rig = { tracks: null, hullMat: null };
export function buildRig(a) {
  const meshOf = (g) => { let m; g.scene.traverse(o => { if (o.isMesh && !m) m = o; }); return m; };
  const std = (p, e) => new THREE.MeshStandardMaterial({ map: a[p + '_base'], normalMap: a[p + '_normal'], roughnessMap: a[p + '_orm'], metalnessMap: a[p + '_orm'], emissiveMap: a[p + '_emissive'], emissive: 0xffffff, emissiveIntensity: e, metalness: 1, roughness: 1, envMapIntensity: 1.25 });
  const jm = meshOf(a.joint); jm.geometry.computeBoundingBox();
  const size = new THREE.Vector3(), centre = new THREE.Vector3(); jm.geometry.boundingBox.getSize(size); jm.geometry.boundingBox.getCenter(centre);
  jointAsset = { geo: jm.geometry, mat: std('joint', 2.2), size, centre };
  const hullMat = rig.hullMat = std('hull', 3.2), geo = meshOf(a.hull).geometry; geo.computeBoundingBox();
  const bb = geo.boundingBox, c = new THREE.Vector3(); bb.getCenter(c);
  const hullMesh = new THREE.Mesh(geo, hullMat); hullMesh.castShadow = hullMesh.receiveShadow = true;
  const pivot = new THREE.Group();
  hullMesh.position.set(-c.x, -bb.min.y, -c.z); pivot.add(hullMesh);
  pivot.rotation.y = -Math.PI / 2; pivot.scale.setScalar(T.hullScale); pivot.position.set(0, T.hullLift, T.hullZ);
  chassis.add(pivot);
  buildChassisCore();
  rig.tracks = buildTracks();
  buildPods(meshOf(a.pod), std('pod', 0.9));
  pivot.updateMatrixWorld(true);
  buildBarrier(hullMesh);
  placeSkull(hullMesh, a.emblem);
  addShadowProxy(hullMesh, meshOf(a.hull_shadow).geometry);
  for (const pod of pods) {
    addShadowProxy(pod.mesh, meshOf(a.pod_shadow).geometry);
    if (pod.joint) addShadowProxy(pod.joint.children[0], meshOf(a.joint_shadow).geometry);
  }
}

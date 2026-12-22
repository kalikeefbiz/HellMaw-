// The swarm: crawlers, brutes, flyers, the hives that breed them, and what they throw.
import * as THREE from 'three';
import { scene, camera } from './core.js';
import { S, P, hooks } from './state.js';
import { Beam, arc, explode, flame, puff, spark, rnd, rv, ring, PLASMA, SMOKE } from './fx.js';
import { groundY, collide, inside, HIVES, hiveU } from './world.js';

export const VIOLET = 0xa03cff;
const LEGS = { crawler_leg: { socket: [-0.316, 0.204, 0.001], foot: [0.266, -0.478, 0.037] }, brute_leg: { socket: [0.276, 0.291, -0.232], foot: [-0.067, -0.453, 0.108] } };
const SP = {
  crawler: { body: 'crawler_body', leg: 'crawler_leg', len: 3.7, height: 1.75, hipX: 0.16, hipY: -0.05, hipZ: [0.28, 0.02, -0.25], splay: [0.6, 0.08, -0.55], max: 64, hp: 42, speed: 11, r: 2, score: 25 },
  brute: { body: 'brute_body', leg: 'brute_leg', len: 10, height: 4.5, hipX: 0.29, hipY: -0.07, hipZ: [0.3, 0, -0.3], splay: [0.55, 0, -0.5], max: 8, hp: 520, speed: 5.2, r: 5, score: 250 },
};
const IM = {}; let M3D, flyMat, gibs;
export const foes = [], flyers = [], hives = [], bolts = [], mortars = [];
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Recolour the models' cyan light to any hue, and let instance colour above 1 flash white on hits.
export function alienMat(M, n, k, light = 'vec3(.6,.13,1.)', tint = 0xffffff) {
  const a = M[n], m = new THREE.MeshStandardMaterial({ map: a.base, normalMap: a.normal, roughnessMap: a.orm, metalnessMap: a.orm, emissiveMap: a.emis, emissive: 0xffffff, emissiveIntensity: k, metalness: 1, roughness: 1, envMapIntensity: 1.3, color: tint });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader
    .replace('#include <map_fragment>', '#include <map_fragment>\nfloat cy = clamp((diffuseColor.b - diffuseColor.r) * 3., 0., 1.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(.9,.7,1.), cy);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat el = max(totalEmissiveRadiance.g, totalEmissiveRadiance.b); totalEmissiveRadiance = ${light} * (el * 1.5 + pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.4) * .34);\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance += max(vColor - 1., 0.) * vec3(1.,.55,.45);\n#endif`); };
  m.customProgramCacheKey = () => 'alien' + light; return m;
}
export function legInfo(M, n) {
  const L = LEGS[n], a = M[n]; a.pivotGeo ||= a.geo.clone().translate(-L.socket[0], -L.socket[1], -L.socket[2]);
  const dx = L.foot[0] - L.socket[0], dz = L.foot[2] - L.socket[2], l = Math.hypot(dx, dz);
  return { geo: a.pivotGeo, yaw0: Math.atan2(dx, dz), lift: new THREE.Vector3(-dz / l, 0, dx / l), drop: L.socket[1] - L.foot[1] };
}
export function initFoes(M) {
  M3D = M;
  for (const [t, sp] of Object.entries(SP)) {
    const b = M[sp.body], bb = b.geo.boundingBox, L = sp.L = legInfo(M, sp.leg);
    sp.S = sp.len / (bb.max.z - bb.min.z); sp.legS = (sp.height + sp.hipY * sp.S) / L.drop;
    const body = new THREE.InstancedMesh(b.geo, alienMat(M, sp.body, 6), sp.max), leg = new THREE.InstancedMesh(L.geo, alienMat(M, sp.leg, 5), sp.max * 6);
    for (const m of [body, leg]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
    for (let i = 0; i < sp.max; i++) body.setColorAt(i, new THREE.Color(1, 1, 1));
    body.castShadow = true; leg.castShadow = t === 'brute'; IM[t] = { body, leg };
  }
  gibs = { m: new THREE.InstancedMesh(SP.crawler.L.geo, IM.crawler.leg.material, 70), l: [] }; gibs.m.count = 0; gibs.m.frustumCulled = false; scene.add(gibs.m);
  flyMat = () => { const m = alienMat(M, 'flyer', 4.5), u = m.userData.f = { value: 0 }, prev = m.onBeforeCompile; m.side = 2;
    m.onBeforeCompile = (s) => { prev(s); s.uniforms.uF = u; s.vertexShader = 'uniform float uF;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ax = abs(transformed.x), fw = smoothstep(.07,.48,ax); transformed.y += sin(uF) * fw * (ax - .07) * .9; transformed.x *= 1. - .12 * fw * max(0., sin(uF));'); };
    m.customProgramCacheKey = () => 'flyer'; return m; };
  // Hives: a clutch of giant claws closing around a core that feeds the ground.
  HIVES.forEach(([x, z], i) => {
    const g = new THREE.Group(), mat = alienMat(M, 'crawler_leg', 5), L = SP.crawler.L; g.position.set(x, groundY(x, z), z);
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, big = k % 3 === 0, m = new THREE.Mesh(L.geo, mat), h = new THREE.Group(); m.scale.setScalar(big ? 24 : 14); m.rotation.set(0, -L.yaw0, 0); h.add(m); h.rotation.set(big ? -2.45 : -2.1, 0, 0); const o = new THREE.Group(); o.add(h); o.rotation.y = a; h.position.set(0, big ? 1 : -1, big ? 7.5 : 10); m.castShadow = true; g.add(o); }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.7, 5) })); orb.position.y = 9; g.add(orb);
    scene.add(g);
    const h = { kind: 'hive', i, g, orb, pos: new THREE.Vector3(x, g.position.y + 9, z), r: 6.5, hp: 0, maxHp: 0, alive: true, t: i * 2, hit: (d) => hit(h, d), die() { hiveU.value[i].z = 0.12; explode(h.pos, 4.5, VIOLET); ring(h.pos, VIOLET, 46, 60); for (let k = 0; k < 5; k++) explode(v1.copy(h.pos).add(rv(12)), 1.8, VIOLET); g.visible = false; S.shake = 1; S.hive = (S.hive || 0) + 1; } };
    hives.push(h);
  });
}
export function resetFoes() {
  foes.length = bolts.length = mortars.length = gibs.l.length = 0; for (const f of flyers) scene.remove(f.g); flyers.length = 0;
  for (const h of hives) { h.hp = h.maxHp = 2400 * S.tier.hp; h.alive = true; h.g.visible = true; hiveU.value[h.i].z = 1; }
  draw();
}
function hit(f, d) {
  if (!f.alive) return; f.hp -= d; f.flash = 1;
  if (f.hp <= 0) { f.alive = false; f.die(); hooks.kill(f); }
}
// Out of the ground, at any angle around HellMaw.
export function spawnAround(type, near = 48, far = 85) {
  if (foes.filter(f => f.type === type).length >= SP[type].max) return null;
  for (let k = 0; k < 12; k++) { const a = Math.random() * 6.283, d = rnd(near, far), x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d; if (inside(x, z)) return spawn(type, x, z); }
  return null;
}
export function spawn(type, x, z) {
  const sp = SP[type], f = { kind: type, type, sp, pos: new THREE.Vector3(x, groundY(x, z) - sp.height * 1.4, z), vel: new THREE.Vector3(), r: sp.r, hp: sp.hp * S.tier.hp, alive: true, yaw: Math.random() * 6, st: 'rise', t: 0, ph: Math.random() * 9, flash: 0, sp0: sp.speed * rnd(0.85, 1.25), side: rnd(2), cd: rnd(1, 3), hit: (d) => hit(f, d) };
  f.maxHp = f.hp;
  f.die = () => { explode(f.pos, type === 'brute' ? 2.4 : 0.85, VIOLET); if (type === 'brute') { ring(f.pos, VIOLET, 30, 22); S.shake = Math.min(1, S.shake + 0.4); } const n = type === 'brute' ? 6 : 2; for (let i = 0; i < n; i++) { if (gibs.l.length > 68) gibs.l.shift(); gibs.l.push({ p: f.pos.clone(), v: rv(14).setY(rnd(7, 16)).addScaledVector(f.vel, 0.4), r: new THREE.Euler(rnd(6), rnd(6), rnd(6)), w: rv(14), s: f.sp.legS * rnd(0.6, 1), t: 0 }); } };
  foes.push(f);
  const g = v1.set(x, groundY(x, z), z); for (let i = 0; i < (type === 'brute' ? 14 : 4); i++) { puff(SMOKE, v2.copy(g).add(rv(sp.r)), v3.set(rnd(5), rnd(3, 9), rnd(5)), sp.r * 1.1, rnd(0.9, 1.7), { grow: 3, a: 0.75, color: 0x5c2214 }); spark(g, rv(10).setY(rnd(6, 14)), 0xa04a2a, 0.22, 0.9, 20, 0.4); }
  return f;
}
export function spawnFlyer(from) {
  if (flyers.length >= 10) return; const m = new THREE.Mesh(M3D.flyer.geo, flyMat()), g = new THREE.Group(), bb = M3D.flyer.geo.boundingBox; m.scale.setScalar(13 / (bb.max.x - bb.min.x)); m.castShadow = true; g.add(m);
  const a = Math.random() * 6.283; g.position.copy(from || v1.set(P.pos.x + Math.sin(a) * 120, 45, P.pos.z + Math.cos(a) * 120)); scene.add(g);
  const f = { kind: 'flyer', g, m, pos: g.position, vel: new THREE.Vector3(), r: 3.8, hp: 95 * S.tier.hp, alive: true, t: rnd(0, 9), a, w: Math.random() < 0.5 ? 0.35 : -0.35, cd: rnd(2, 4), flash: 0, hit: (d) => hit(f, d) }; f.maxHp = f.hp;
  f.die = () => { explode(f.pos, 1.7, VIOLET); f.fall = 0; }; flyers.push(f);
}
export function bolt(from, to, speed, dmg, size = 2.6, color = VIOLET) { bolts.push({ p: from.clone(), v: to.clone().sub(from).normalize().multiplyScalar(speed), t: 0, dmg, size, color }); }

const M4 = new THREE.Matrix4(), Mb = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), sc = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color(), nrm = new THREE.Vector3(), E = new THREE.Euler();
function draw() {
  const n = { crawler: 0, brute: 0 };
  for (const f of foes) {
    const sp = f.sp, im = IM[f.type], i = n[f.type]++;
    Q.setFromAxisAngle(UP, f.yaw); if (f.st === 'leap') Q.multiply(Q2.setFromAxisAngle(v1.set(1, 0, 0), -0.5));
    im.body.setMatrixAt(i, M4.compose(f.pos, Q, sc.setScalar(sp.S))); im.body.setColorAt(i, col.setScalar(1 + f.flash * 1.6)); Mb.compose(f.pos, Q, one);
    for (let k = 0; k < 6; k++) { const side = k < 3 ? 1 : -1, row = k % 3, ph = f.ph + ((row + (side > 0 ? 0 : 1)) % 2 ? Math.PI : 0), atk = f.st === 'leap' || f.st === 'cast';
      const sw = atk && row === 0 ? Math.sin(f.t * 18) * 0.3 : Math.sin(ph) * 0.42, li = atk ? (row === 0 ? 0.9 : 0.25) : Math.max(0, Math.cos(ph)) * 0.45 + (f.st === 'rise' ? 0.6 : 0);
      Q.setFromAxisAngle(UP, side * (Math.PI / 2 - sp.splay[row]) + sw * side - sp.L.yaw0).multiply(Q3.setFromAxisAngle(sp.L.lift, li));
      im.leg.setMatrixAt(i * 6 + k, M4.compose(v1.set(side * sp.hipX * sp.S, sp.hipY * sp.S, sp.hipZ[row] * sp.S), Q, sc.setScalar(sp.legS)).premultiply(Mb)); }
  }
  for (const t in IM) { IM[t].body.count = n[t]; IM[t].leg.count = n[t] * 6; IM[t].body.instanceMatrix.needsUpdate = IM[t].leg.instanceMatrix.needsUpdate = IM[t].body.instanceColor.needsUpdate = true; }
}
export function updateFoes(dt) {
  const px = P.pos.x, pz = P.pos.z, dmg = S.tier.dmg, live = S.phase === 'play';
  for (const f of foes) {
    f.t += dt; f.flash = Math.max(0, f.flash - dt * 7); const sp = f.sp, gy = groundY(f.pos.x, f.pos.z) + sp.height, dx = px - f.pos.x, dz = pz - f.pos.z, d = Math.hypot(dx, dz) || 1;
    if (f.st === 'rise') { f.pos.y += dt * sp.height * 3.2; if (f.pos.y >= gy) { f.pos.y = gy; f.st = 'walk'; } continue; }
    let want = Math.atan2(dx, dz);
    if (f.type === 'crawler') {
      if (f.st === 'leap') { f.vel.y -= 34 * dt; f.pos.addScaledVector(f.vel, dt); if (f.pos.y < gy) { f.pos.y = gy; f.st = 'walk'; f.cd = rnd(1.8, 3.6); f.bit = false; } if (!f.bit && d < 5.4) { f.bit = true; if (live) hooks.hurt(24 * dmg, f.pos); } }
      else { f.cd -= dt; want += f.side * Math.min(1, d / 40) * 0.9 + Math.sin(f.t * 1.7 + f.ph) * 0.25; const s = f.sp0; if (d < 10.5) want += Math.PI * (d < 8 ? 1 : 0.55) * (f.side < 0 ? -1 : 1); f.vel.set(Math.sin(f.yaw) * s, 0, Math.cos(f.yaw) * s); f.pos.addScaledVector(f.vel, dt); f.ph += dt * s * 1.5; f.pos.y = gy + Math.abs(Math.sin(f.ph)) * 0.14;
        if (d < 18 && d > 6 && f.cd < 0) { f.st = 'leap'; f.t = 0; f.vel.set(dx / d * 21, 10, dz / d * 21); } }
      // Tracks at speed: they do not survive it.
      if (d < 5 && P.speed > 15) { f.hit(999); S.shake = Math.min(1, S.shake + 0.12); }
    } else {
      f.cd -= dt; const s = f.st === 'cast' ? 0 : d > 30 ? f.sp0 : d < 18 ? -f.sp0 * 0.5 : f.sp0 * 0.25; f.vel.set(Math.sin(f.yaw) * s, 0, Math.cos(f.yaw) * s); f.pos.addScaledVector(f.vel, dt); f.ph += dt * s * 0.75; f.pos.y = gy + Math.abs(Math.sin(f.ph)) * 0.25;
      if (f.st === 'cast') { const m = v2.set(f.pos.x + Math.sin(f.yaw) * 5.4, f.pos.y + 0.6, f.pos.z + Math.cos(f.yaw) * 5.4); if (Math.random() < dt * 30) arc(m.clone(), v3.copy(m).add(rv(7)).clone(), { color: VIOLET, life: 0.1, width: 0.16, seg: 7 }); if (f.t > 0.9) { for (let i = -1; i <= 1; i++) { v3.set(px, P.pos.y + 3, pz).addScaledVector(P.vel, 0.35).add(v1.set(dz / d * i * 7, 0, -dx / d * i * 7)); bolt(m, v3, 34, 42 * dmg, 4); } f.st = 'walk'; f.cd = rnd(2.6, 4.2); } }
      else if (f.cd < 0 && d < 70 && live) { f.st = 'cast'; f.t = 0; }
      if (d < 8.5 && P.speed > 24) { f.hit(160 * dt * 8); }
    }
    let dy = want - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (f.st !== 'leap') f.yaw += dy * Math.min(1, dt * (f.type === 'brute' ? 1.8 : 5));
    if (d < 3.6 + sp.r * 0.5) { const m = 3.6 + sp.r * 0.5; f.pos.x = px - dx / d * m; f.pos.z = pz - dz / d * m; }
    // Keep bodies out of the lens.
    if (live && f.st !== 'leap') { const cx = f.pos.x - camera.position.x, cz = f.pos.z - camera.position.z, cl = Math.hypot(cx, cz) || 1, m = 6 + sp.r; if (cl < m) { f.pos.x += cx / cl * (m - cl) * Math.min(1, dt * 8); f.pos.z += cz / cl * (m - cl) * Math.min(1, dt * 8); } }
    collide(f.pos, sp.r * 0.6);
  }
  for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) { const a = foes[i], b = foes[j], x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, m = (a.r + b.r) * 0.85, q = x * x + z * z; if (q < m * m && q > 1e-5) { const l = Math.sqrt(q), k = (m - l) / l, wa = b.r / (a.r + b.r); a.pos.x -= x * k * wa; a.pos.z -= z * k * wa; b.pos.x += x * k * (1 - wa); b.pos.z += z * k * (1 - wa); } }
  for (let i = foes.length - 1; i >= 0; i--) if (!foes[i].alive) foes.splice(i, 1);
  draw();
  for (const f of flyers) {
    f.t += dt; f.flash = Math.max(0, f.flash - dt * 6);
    if (!f.alive) { f.fall += dt; f.vel.y -= 26 * dt; f.pos.addScaledVector(f.vel, dt); f.g.rotation.x += dt * 4; f.g.rotation.z += dt * 5; if (Math.random() < dt * 30) puff(SMOKE, f.pos, v1.set(0, 2, 0), 2.4, 1.2, { grow: 2, a: 0.6, color: 0x2a1010 }); if (f.pos.y < groundY(f.pos.x, f.pos.z) + 1) { explode(f.pos, 1.6, VIOLET); f.gone = true; } continue; }
    f.a += f.w * dt; const R = 30 + Math.sin(f.t * 0.4) * 9; v1.set(px + Math.sin(f.a) * R, P.pos.y + 13 + Math.sin(f.t * 0.9) * 4, pz + Math.cos(f.a) * R); if (f.pos.distanceTo(P.pos) > 70) v1.set(px, 24, pz);
    f.vel.addScaledVector(v1.sub(f.pos).multiplyScalar(0.9), dt).multiplyScalar(Math.exp(-1.1 * dt)); f.pos.addScaledVector(f.vel, dt);
    f.g.lookAt(v2.set(px, P.pos.y + 4, pz)); f.g.rotateZ(THREE.MathUtils.clamp(-f.w * 1.6, -0.6, 0.6)); f.m.material.userData.f.value = f.t * 6.5; f.m.material.emissiveIntensity = 4.5 + f.flash * 20;
    f.cd -= dt; if (f.cd < 0 && live && f.pos.distanceTo(P.pos) < 60) { f.cd = rnd(2.4, 4.4); bolt(f.pos, v3.set(px, P.pos.y + 3, pz).addScaledVector(P.vel, 0.4), 42, 30 * dmg, 2.6); }
  }
  for (let i = flyers.length - 1; i >= 0; i--) if (flyers[i].gone) { scene.remove(flyers[i].g); flyers[i].m.material.dispose(); flyers.splice(i, 1); }
  for (const h of hives) { if (!h.alive) continue; h.t += dt; h.orb.scale.setScalar(1 + Math.sin(h.t * 3) * 0.1 + (h.flash = Math.max(0, (h.flash || 0) - dt * 5)) * 0.25); if (Math.random() < dt * 7) { const a = Math.random() * 6.283; arc(h.pos.clone(), new THREE.Vector3(h.pos.x + Math.sin(a) * 9, h.pos.y + rnd(9), h.pos.z + Math.cos(a) * 9), { color: VIOLET, width: 0.3, life: 0.2 }); } if (Math.random() < dt * 6) puff(PLASMA, v1.copy(h.pos).add(rv(4)), v2.set(0, 4, 0), 5, 0.7, { color: VIOLET, a: 0.45, grow: 3 }); }
  for (const b of bolts) {
    b.t += dt; b.p.addScaledVector(b.v, dt); puff(PLASMA, b.p, v1.set(0, 0, 0), b.size, 0.13, { color: b.color, a: 1 }); if (Math.random() < 0.4) spark(b.p, rv(5), b.color, 0.12, 0.35, 0);
    const near = Math.hypot(b.p.x - px, b.p.z - pz) < 4.2 && Math.abs(b.p.y - P.pos.y - 3) < 4;
    if (near || b.p.y < groundY(b.p.x, b.p.z) || b.t > 5) { b.dead = true; explode(b.p, 0.6, b.color); if (near && live) hooks.hurt(b.dmg, b.p); }
  }
  for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].dead) bolts.splice(i, 1);
  let n = 0; for (const g of gibs.l) { g.t += dt; g.v.y -= 28 * dt; g.p.addScaledVector(g.v, dt); const y = groundY(g.p.x, g.p.z) + 0.4; if (g.p.y < y) { g.p.y = y; g.v.multiplyScalar(0.45); g.v.y *= -1; g.w.multiplyScalar(0.4); } g.r.x += g.w.x * dt; g.r.y += g.w.y * dt; g.r.z += g.w.z * dt; gibs.m.setMatrixAt(n++, M4.compose(g.p, Q.setFromEuler(g.r), sc.setScalar(g.s * Math.min(1, (3.4 - g.t) * 2)))); }
  gibs.m.count = n; gibs.m.instanceMatrix.needsUpdate = true; while (gibs.l.length && gibs.l[0].t > 3.3) gibs.l.shift();
}
export { Beam };

// THE ARCHON: the first of the godly mechas. A walking cathedral with a burning halo and blade wings.
// Kitbashed from the alien models and HellMaw's own cannon until it has concept art of its own.
import * as THREE from 'three';
import { scene, glowTex, flashLight, post } from './core.js';
import { S, P, hooks } from './state.js';
import { alienMat, legInfo, bolts, bolt, spawnAround } from './foes.js';
import { Beam, arc, explode, flame, puff, ring, spark, rnd, rv, PLASMA, SMOKE } from './fx.js';
import { groundY, collide } from './world.js';

export const GOLD = 0xffa02c;
const LIGHT = 'vec3(1.,.5,.12)', V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V(), UP = V(0, 1, 0);
export const boss = { kind: 'boss', name: 'The Archon', sub: 'Godly mecha of the coalition', active: false, alive: false, pos: V(), r: 8, hp: 1, maxHp: 1, stag: 0, down: 0, hit(d) { damage(d); } };
let g, body, halo, halo2, core, coreGlow, legs = [], arms = [], wings = [], L, beams, warn, marks = [], rings = [];

export function initArchon(M, podGeo, podTex) {
  g = new THREE.Group(); body = new THREE.Group(); g.add(body); g.visible = false; scene.add(g);
  const tint = 0xffe2c0, mB = alienMat(M, 'brute_body', 9, LIGHT, tint), mL = alienMat(M, 'brute_leg', 8, LIGHT, tint), mC = alienMat(M, 'crawler_leg', 8, LIGHT, tint), mH = alienMat(M, 'crawler_body', 12, LIGHT, tint);
  const add = (geo, mat, s, x, y, z, rx = 0, ry = 0, rz = 0, to = body) => { const m = new THREE.Mesh(geo, mat); typeof s === 'number' ? m.scale.setScalar(s) : m.scale.set(...s); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; to.add(m); return m; };
  add(M.brute_body.geo, mB, [21, 24, 22], 0, 21, 0, -0.95); add(M.brute_body.geo, mB, [15, 13, 15], 0, 32, -1.5, -0.35); add(M.brute_body.geo, mB, [25, 13, 21], 0, 15.5, 0);
  add(M.crawler_body.geo, mH, [9, 11, 11], 0, 39.5, 3.5, 0.25);
  L = legInfo(M, 'brute_leg');
  for (const a of [0.75, -0.75, 2.3, -2.3]) { const m = new THREE.Mesh(L.geo, mL); m.scale.setScalar(16 / L.drop); m.castShadow = true; g.add(m); legs.push({ m, a, ph: a > 0 === Math.abs(a) < 1 ? 0 : Math.PI }); }
  // Halo: two counter-turning rings of light with spikes.
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 3, 0.7) }), metal = new THREE.MeshStandardMaterial({ color: 0x4a3524, metalness: 1, roughness: 0.3, envMapIntensity: 1.6 });
  halo = new THREE.Group(); halo2 = new THREE.Group(); body.add(halo, halo2);
  for (const h of [halo, halo2]) h.position.set(0, 38, -6);
  halo.add(new THREE.Mesh(new THREE.TorusGeometry(14, 0.3, 8, 96), gold), new THREE.Mesh(new THREE.TorusGeometry(15.1, 0.62, 8, 96), metal));
  for (let i = 0; i < 24; i++) { const o = new THREE.Group(), long = i % 3 === 0, m = new THREE.Mesh(new THREE.ConeGeometry(long ? 0.85 : 0.45, long ? 8 : 3.4, 4), long ? metal : gold); m.position.y = 15.6 + (long ? 4 : 1.7); o.add(m); o.rotation.z = i / 24 * 6.283; halo.add(o); }
  halo2.add(new THREE.Mesh(new THREE.TorusGeometry(10.6, 0.16, 6, 80), gold)); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.7, 0.3), gold), a = i / 12 * 6.283; m.position.set(Math.cos(a) * 11.6, Math.sin(a) * 11.6, 0); m.rotation.z = a - Math.PI / 2; halo2.add(m); }
  // Wings: six blades a side.
  const W = legInfo(M, 'crawler_leg');
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const o = new THREE.Group(), m = new THREE.Mesh(W.geo, mC); m.scale.setScalar(33 - i * 2.4); m.rotation.y = s > 0 ? 0 : Math.PI; m.castShadow = true; o.add(m); o.position.set(s * 4.5, 31 - i * 1.7, -6 - i * 0.4); o.userData = { s, i, base: s * (1.35 - i * 0.3) }; body.add(o); wings.push(o); }
  // Two cannons that float at its sides, held by lightning.
  const bb = podGeo.boundingBox || (podGeo.computeBoundingBox(), podGeo.boundingBox), len = bb.max.x - bb.min.x, k = 15 / len, c = bb.getCenter(V());
  const mP = new THREE.MeshStandardMaterial({ map: podTex.base, normalMap: podTex.normal, roughnessMap: podTex.orm, metalnessMap: podTex.orm, emissiveMap: podTex.emis, emissive: new THREE.Color(1, 0.75, 0.3), emissiveIntensity: 5, color: 0xffdcb4, metalness: 1, roughness: 1, envMapIntensity: 1.5 });
  mP.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance = ${LIGHT} * totalEmissiveRadiance.r;`); };
  for (const s of [-1, 1]) { const o = new THREE.Group(), m = new THREE.Mesh(podGeo, mP); m.scale.setScalar(k); m.rotation.y = -Math.PI / 2; m.position.set(c.z, -c.y, -c.x).multiplyScalar(k); m.castShadow = true; o.add(m); g.add(o); arms.push({ o, s, q: new THREE.Quaternion() }); }
  core = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5, 1.8) })); core.position.set(0, 25, 9); body.add(core);
  coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.4, 1, 0.25), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); coreGlow.scale.setScalar(15); core.add(coreGlow); coreGlow.scale.setScalar(8);
  beams = [new Beam(0xff8a1c, 3.4), new Beam(0xff8a1c, 3.4)]; warn = [new Beam(0xff5a10, 0.5), new Beam(0xff5a10, 0.5)];
  marks = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.6, 0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: 2 })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return { m, t: -1 }; });
}
export function resetArchon() { boss.active = boss.alive = false; if (g) g.visible = false; for (const b of [...beams, ...warn]) b.off(); for (const m of marks) { m.t = -1; m.m.visible = false; } rings.length = 0; }
export function summon(x, z) {
  Object.assign(boss, { active: true, alive: true, hp: 13000 * S.tier.hp, maxHp: 13000 * S.tier.hp, stag: 0, down: 0, st: 'fall', t: 0, cd: 2, y: 190, vy: 0, yaw: Math.atan2(P.pos.x - x, P.pos.z - z), x, z, ph: 0, last: '', rage: false, adds: 0, flash: 0, dying: 0 });
  g.visible = true; for (const a of arms) a.o.position.set(x + a.s * 18, 200, z);
}
function damage(d) {
  if (!boss.alive || boss.st === 'fall') return;
  boss.hp -= d * (boss.down > 0 ? 2 : 1); boss.flash = 1;
  if (boss.down <= 0) { boss.stag += d / (boss.maxHp * 0.17); if (boss.stag >= 1) { boss.stag = 1; boss.down = 5; boss.st = 'down'; boss.t = 0; for (const b of [...beams, ...warn]) b.off(); explode(boss.pos, 3, GOLD); S.shake = 1; hooks.message('Archon staggered', 'Double damage'); } }
  if (!boss.rage && boss.hp < boss.maxHp * 0.5) { boss.rage = true; hooks.message('The halo ignites', 'It is angry now'); ring(boss.pos, GOLD, 50, 80); for (let i = 0; i < 10 * S.tier.n; i++) spawnAround('crawler', 40, 70); }
  if (boss.hp <= 0) { boss.hp = 0; boss.alive = false; boss.dying = 0.001; boss.st = 'die'; boss.t = 0; for (const b of [...beams, ...warn]) b.off(); bolts.length = 0; for (const m of marks) { m.t = -1; m.m.visible = false; } rings.length = 0; }
}
const muzzle = (a, out) => a.o.localToWorld(out.set(0, 0, 15));
const segDist = (p, a, b) => { const x = b.x - a.x, z = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1))); return Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t); };

export function updateArchon(dt) {
  if (!boss.active) return; const b = boss, dmg = S.tier.dmg, live = S.phase === 'play', fast = S.tier.boss * (b.rage ? 1.3 : 1);
  b.t += dt; b.flash = Math.max(0, b.flash - dt * 6);
  let dx = P.pos.x - b.x, dz = P.pos.z - b.z, d = Math.hypot(dx, dz) || 1, gy = groundY(b.x, b.z), want = Math.atan2(dx, dz), crouch = 0, lean = 0, walk = 0, aimAt = v3.copy(P.pos).setY(P.pos.y + 3), aimK = 3;
  if (b.st === 'fall') {
    b.vy += 90 * dt; b.y = Math.max(0, b.y - b.vy * dt); if (Math.random() < dt * 60) puff(PLASMA, v1.set(b.x + rnd(14), b.y + rnd(30), b.z + rnd(14)), v2.set(0, 30, 0), 9, 0.6, { color: GOLD, a: 0.8, grow: 6 });
    if (b.y <= 0) { b.st = 'land'; b.t = 0; post.flash = 0.7; S.shake = 1.6; const p = v1.set(b.x, gy, b.z).clone(); ring(p, GOLD, 60, 110); ring(p, 0xff5020, 34, 70); for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283; puff(SMOKE, v1.copy(p).add(v2.set(Math.sin(a) * 9, 1, Math.cos(a) * 9)), v2.set(Math.sin(a) * rnd(12, 34), rnd(3, 12), Math.cos(a) * rnd(12, 34)), rnd(5, 9), rnd(1.6, 3.2), { grow: 5, a: 0.8, color: 0x55200f }); } for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; flame(b.x + Math.sin(a) * 21, gy, b.z + Math.cos(a) * 21, rnd(6, 11), { life: rnd(6, 11), wide: 1.1 }); } flashLight(v1.copy(p).setY(12), 4000, 1.2, GOLD); hooks.landed?.(); }
  } else if (b.st === 'land') { crouch = Math.max(0, 1 - b.t * 0.7) * 6; if (b.t > 2.2) { b.st = 'idle'; b.cd = 0.6; } }
  else if (b.st === 'idle') {
    b.cd -= dt * fast; const s = d > 54 ? 10 : d < 40 ? -9 : 0; walk = s * fast; b.x += Math.sin(b.yaw) * walk * dt; b.z += Math.cos(b.yaw) * walk * dt;
    if (b.cd < 0 && live) { const opts = ['sweep', 'mortar', d < 48 ? 'stomp' : 'charge', 'lances'].filter(o => o !== b.last); b.st = b.last = opts[Math.random() * opts.length | 0]; b.t = 0; b.k = 0; b.dir = Math.random() < 0.5 ? 1 : -1; b.a0 = want; }
  } else if (b.st === 'sweep') {
    // Both cannons draw a line across the ground through where you stand. Boost through it.
    const T0 = 1.05 / fast, T1 = 2.1, k = THREE.MathUtils.clamp((b.t - T0) / T1, 0, 1), R = Math.min(d + 5, 72); aimK = 30;
    arms.forEach((a, i) => { const ang = b.a0 + b.dir * (-0.62 + 1.24 * k) + (i ? 0.09 : -0.09); const e = V(b.x + Math.sin(ang) * R, 0, b.z + Math.cos(ang) * R); e.y = groundY(e.x, e.z); a.aim = e; muzzle(a, v1); if (b.t < T0) { warn[i].set(v1, e, 0.5 + Math.sin(b.t * 40) * 0.3); if (Math.random() < 0.5) arc(v1.clone(), v2.copy(v1).add(rv(9)).clone(), { color: GOLD, life: 0.1, width: 0.25 }); } else { warn[i].off(); beams[i].set(v1, e, 1); puff(PLASMA, e, v2.set(0, 5, 0), 7, 0.25, { color: GOLD, grow: 12 }); for (let q = 0; q < 3; q++) spark(e, rv(22).setY(rnd(8, 24)), GOLD, 0.18, 0.7); if ((b.k += dt) > 0.05) { b.k = 0; flame(e.x, e.y - 0.3, e.z, rnd(5, 9), { life: rnd(2.5, 4), wide: 1.1 }); } S.shake = Math.max(S.shake, 0.3); if (live && segDist(P.pos, v2.lerpVectors(v1, e, 0.72), e) < 4.4) hooks.hurt(300 * dmg * dt, e, true); } });
    if (b.t > T0 + T1) { for (const q of beams) q.off(); b.st = 'idle'; b.cd = 1.3; for (const a of arms) a.aim = null; }
  } else if (b.st === 'mortar') {
    const n = b.rage ? 10 : 7; if (b.k < n && b.t > 0.4 + b.k * 0.22 / fast) { const m = marks[b.k], lead = rnd(0.5, 1.3); m.x = P.pos.x + P.vel.x * lead + rnd(b.k ? 20 : 3); m.z = P.pos.z + P.vel.z * lead + rnd(b.k ? 20 : 3); m.t = 1.15; m.m.visible = true; m.from = b.pos.clone(); b.k++; arc(b.pos.clone(), v1.copy(b.pos).add(V(rnd(20), 30, rnd(20))).clone(), { color: GOLD, width: 0.6, life: 0.25 }); }
    lean = -0.12; if (b.k >= n && b.t > n * 0.22 + 1) { b.st = 'idle'; b.cd = 1.1; }
  } else if (b.st === 'stomp') {
    if (b.t < 0.95 / fast) { crouch = -5 * Math.sin(b.t * fast / 0.95 * 1.57); lean = -0.14; } else if (!b.k) { b.k = 1; S.shake = 1.3; for (let i = 0; i < (b.rage ? 2 : 1); i++) { const r = ring(V(b.x, gy, b.z), GOLD, 40, 95); r.r = 6 - i * 16; rings.push({ r, hit: false }); } for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; puff(SMOKE, v1.set(b.x + Math.sin(a) * 13, gy + 1, b.z + Math.cos(a) * 13), v2.set(Math.sin(a) * 26, 6, Math.cos(a) * 26), 6, 1.6, { grow: 6, a: 0.8, color: 0x5a2212 }); } flashLight(v1.set(b.x, 6, b.z), 1800, 0.6, GOLD); hooks.stomp?.(); if (live && d < 24) hooks.hurt(130 * dmg, b.pos); }
    else { crouch = Math.max(0, 1.3 - b.t * 0.6) * 4; if (b.t > 2) { b.st = 'idle'; b.cd = 0.8; } }
  } else if (b.st === 'charge') {
    const T0 = 1.0 / fast; if (b.t < T0) { crouch = b.t * 5; if (Math.random() < 0.7) arc(b.pos.clone(), v1.copy(b.pos).add(rv(26)).clone(), { color: GOLD, width: 0.45, life: 0.12 }); b.a0 = b.yaw; }
    else { want = b.a0; walk = 44; b.x += Math.sin(b.a0) * walk * dt; b.z += Math.cos(b.a0) * walk * dt; lean = 0.3; S.shake = Math.max(S.shake, 0.5); if (Math.random() < 0.8) flame(b.x + rnd(16), gy, b.z + rnd(16), rnd(5, 9), { life: 3 }); if (live && d < 22 && !b.k) { b.k = 1; hooks.hurt(210 * dmg, b.pos); P.vel.addScaledVector(v1.set(Math.sin(b.a0), 0, Math.cos(b.a0)), 40); } if (b.t > T0 + 1.5) { b.st = 'idle'; b.cd = 1.4; } }
  } else if (b.st === 'lances') {
    if (b.t > 0.5 + b.k * 0.16 / fast) { const w = wings[(b.k * 5) % wings.length]; w.localToWorld(v1.set(w.userData.s * 14, 0, 0)); bolt(v1, v2.copy(P.pos).setY(P.pos.y + 2.5).addScaledVector(P.vel, 0.55).add(rv(5)), 62, 36 * dmg, 3.6, GOLD); if (++b.k > (b.rage ? 16 : 11)) { b.st = 'idle'; b.cd = 1; } }
  } else if (b.st === 'down') { b.down -= dt; crouch = 6.5 * Math.min(1, b.t * 3); lean = 0.24; if (Math.random() < dt * 24) arc(b.pos.clone(), v1.copy(b.pos).add(rv(24)).clone(), { color: GOLD, width: 0.35, life: 0.14 }); if (b.down <= 0) { b.stag = 0; b.st = 'idle'; b.cd = 0.4; } }
  else if (b.st === 'die') {
    crouch = Math.min(9, b.t * 2.4); lean = Math.min(0.5, b.t * 0.12); if (Math.random() < dt * 11) explode(v1.set(b.x + rnd(20), gy + rnd(6, 44), b.z + rnd(20)), rnd(1.2, 2.8), GOLD); if (Math.random() < 0.6) arc(b.pos.clone(), v1.copy(b.pos).add(rv(50)).clone(), { color: 0xffd080, width: 0.6, life: 0.16 }); S.shake = Math.max(S.shake, 0.5);
    if (b.t > 4.6) { post.flash = 1.5; explode(b.pos, 8, GOLD); ring(b.pos, GOLD, 70, 130); for (let i = 0; i < 12; i++) explode(v1.copy(b.pos).add(rv(30)), 3, GOLD); g.visible = false; b.active = false; hooks.bossDown(); return; }
  }
  if (b.st !== 'down' && b.st !== 'die') b.stag = Math.max(0, b.stag - dt * 0.035);
  // Adds keep pressing from behind.
  if (b.alive && live && b.st !== 'fall' && (b.adds -= dt) < 0) { b.adds = b.rage ? 2.4 : 3.6; for (let i = 0; i < 2; i++) spawnAround('crawler', 45, 75); }
  const c = { x: b.x, z: b.z }; if (b.st !== 'fall') collide(c, 12); b.x = c.x; b.z = c.z; dx = P.pos.x - b.x; dz = P.pos.z - b.z;
  if (b.alive && b.st !== 'fall') { const l = Math.hypot(dx, dz) || 1; if (l < 20) { P.pos.x = b.x + dx / l * 20; P.pos.z = b.z + dz / l * 20; } }
  let dy = want - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (!['sweep', 'down', 'die', 'fall'].includes(b.st)) b.yaw += dy * Math.min(1, dt * 1.5 * fast);
  b.ph += dt * Math.abs(walk) * 0.17 + dt * 0.3; b.cr = THREE.MathUtils.damp(b.cr || 0, crouch, 9, dt); b.le = THREE.MathUtils.damp(b.le || 0, lean, 5, dt);
  g.position.set(b.x, gy + b.y, b.z); g.rotation.y = b.yaw; body.position.y = -b.cr + Math.sin(b.t * 1.4) * 0.35; body.rotation.x = b.le; body.rotation.z = Math.sin(b.ph) * 0.02;
  for (const l of legs) { const sw = Math.sin(b.ph + l.ph) * Math.min(0.24, Math.abs(walk) * 0.03), up = Math.max(0, Math.cos(b.ph + l.ph)) * Math.min(0.25, Math.abs(walk) * 0.03) + b.cr * 0.035; l.m.position.set(Math.sin(l.a) * 5.4, 16 - b.cr * 0.8, Math.cos(l.a) * 5); l.m.quaternion.setFromAxisAngle(UP, l.a + sw - L.yaw0).multiply(new THREE.Quaternion().setFromAxisAngle(L.lift, up)); }
  const open = b.st === 'down' ? -0.35 : b.st === 'charge' ? -0.25 : b.rage ? 0.16 : 0; for (const w of wings) { const u = w.userData; w.rotation.z = u.base * (1 + open) + u.s * Math.sin(b.t * 1.1 - u.i * 0.45) * 0.06; w.rotation.y = -u.s * (0.35 + Math.sin(b.t * 0.8) * 0.05); }
  halo.rotation.z += dt * (b.rage ? 1.1 : 0.3) * (b.down > 0 ? 0.1 : 1); halo2.rotation.z -= dt * (b.rage ? 1.7 : 0.5); core.scale.setScalar(1 + Math.sin(b.t * 5) * 0.08 + b.flash * 0.18 + (b.down > 0 ? 0.7 : 0));
  g.updateMatrixWorld(true); core.getWorldPosition(b.pos);
  for (const a of arms) { const o = a.o, off = v1.set(a.s * (19 + (b.rage ? 2 : 0)), 25 - b.cr + Math.sin(b.t * 1.2 + a.s) * 1.2 + (b.st === 'die' || b.st === 'down' ? -7 : 0), 3); o.position.copy(b.st === 'fall' ? off : o.position.length() > 60 ? off : o.position.lerp(off, 1 - Math.exp(-dt * 5)));
    o.getWorldPosition(v2); const t = a.aim || aimAt; const m = new THREE.Matrix4().lookAt(t, v2, UP); a.q.setFromRotationMatrix(m).premultiply(g.quaternion.clone().invert()); o.quaternion.slerp(a.q, 1 - Math.exp(-dt * aimK)); if (Math.random() < dt * 9) arc(v2.clone(), body.localToWorld(v3.set(a.s * 6, 27, 0)).clone(), { color: GOLD, width: 0.32, life: 0.16, jitter: 0.1 }); aimAt = v3.copy(P.pos).setY(P.pos.y + 3); }
  for (const m of marks) { if (m.t < 0) continue; m.t -= dt; const y = groundY(m.x, m.z); m.m.position.set(m.x, y + 0.5, m.z); m.m.scale.setScalar(7.5 * (0.75 + 0.25 * Math.sin(m.t * 22))); if (m.t < 0.35) puff(PLASMA, v1.set(m.x, y + m.t * 160, m.z), v2.set(0, -30, 0), 6, 0.16, { color: GOLD }); if (m.t < 0) { m.m.visible = false; v1.set(m.x, y + 0.5, m.z); explode(v1, 2.2, GOLD); flame(m.x, y - 0.2, m.z, 8, { life: 3, wide: 1.2 }); S.shake = Math.max(S.shake, 0.4); if (live && Math.hypot(P.pos.x - m.x, P.pos.z - m.z) < 8.5) hooks.hurt(85 * dmg, v1); } }
  for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i], l = Math.hypot(P.pos.x - q.r.x, P.pos.z - q.r.z); if (q.r.r > q.r.max) { rings.splice(i, 1); continue; } if (!q.hit && Math.abs(l - q.r.r) < 2.4) { q.hit = true; if (live) hooks.hurt(120 * dmg, V(q.r.x, 0, q.r.z)); } }
}

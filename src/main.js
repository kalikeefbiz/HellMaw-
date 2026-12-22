// HellMaw: run flow, driving, lock-on, weapons and camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DEBUG, TOUCH, TIME, camera, canvas, draw, post, scene, renderer, moveLights, updateFlashes, flashLight, adaptQuality, portrait, resize, glowTex } from './core.js';
import { T, tank, chassis, pods, rig, buildRig, poseClear } from './rig.js';
import { S, P, TIERS, hooks } from './state.js';
import { Beam, arc, dome, explode, flame, puff, ring, spark, updateFx, clearTemp, rnd, rv, SMOKE, FIRE, PLASMA } from './fx.js';
import { buildWorld, updateWorld, groundY, groundNormal, terrainY, collide, START, resetFlames, hiveU } from './world.js';
import { foes, flyers, hives, bolts, alienMat, initFoes, resetFoes, spawnAround, spawnFlyer, updateFoes, VIOLET } from './foes.js';
import { boss, initArchon, resetArchon, summon, updateArchon, GOLD } from './archon.js';
import { Sound } from './sound.js';
import { hud, initHud, updateHud, message } from './hud.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V(), q1 = new THREE.Quaternion(), UP = V(0, 1, 0);
const { clamp, damp, lerp } = THREE.MathUtils, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const sound = new Sound();

// ---------------------------------------------------------------- input
const keys = new Set(), stick = { x: 0, y: 0 }, held = { fire: false, boost: false };
const look = { yaw: 0, pitch: -0.12, idle: 9 };
function turn(dx, dy, k) { look.yaw -= dx * k; look.pitch = clamp(look.pitch - dy * k * 0.8, -0.5, 0.6); look.idle = 0; }
const actions = {
  maw() { if (S.phase !== 'play' || S.maw < 1 || S.mawT > 0) return; S.maw = 0; S.mawT = 0.0001; sound.charge(); },
  salvo() {
    if (S.phase !== 'play' || S.salvo > 0) return; const l = targets().filter(t => t.pos.distanceTo(P.pos) < 110).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)); S.salvo = 6.5;
    for (let i = 0; i < 10; i++) rockets.push({ p: tank.localToWorld(V((i % 5 - 2) * 0.55, 5.4, -2 - (i / 5 | 0) * 0.5)), v: V(rnd(16), rnd(20, 30), rnd(16)).add(P.vel), t: -i * 0.055, target: boss.alive && i % 2 ? boss : l[i % Math.max(1, l.length)] || null });
  },
  repair() { if (S.phase !== 'play' || !S.repair || S.hp >= S.maxHp) return; S.repair--; S.hp = Math.min(S.maxHp, S.hp + 420); S.safe = Math.max(S.safe, 0.4); sound.pick(); for (let i = 0; i < 26; i++) spark(tank.localToWorld(V(rnd(5), rnd(1, 5), rnd(6))), V(0, rnd(3, 9), 0), 0x9affd0, 0.12, 0.8, 0); },
  boost(on) { if (on && !held.boost && S.phase === 'play' && S.energy > 0.16) dash(); held.boost = on; },
};
function dash() {
  const m = moveVec(v1); if (m.lengthSq() < 0.02) m.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); m.normalize(); S.energy -= 0.16; S.safe = Math.max(S.safe, 0.36); P.vel.addScaledVector(m, 25); sound.boost(); S.shake = Math.min(1, S.shake + 0.2);
  for (let i = 0; i < 16; i++) puff(i % 2 ? FIRE : SMOKE, v2.copy(P.pos).addScaledVector(m, -4).add(v3.set(rnd(5), rnd(0.4, 2.4), rnd(5))), v3.copy(m).multiplyScalar(-rnd(10, 26)).setY(rnd(1, 5)), rnd(1.6, 3), rnd(0.4, 1.1), { grow: 5, a: 0.85, color: 0x5c2618 });
}
function moveVec(o) {
  let x = stick.x, y = stick.y; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } const s = Math.sin(look.yaw), c = Math.cos(look.yaw); return o.set(s * y - c * x, 0, c * y + s * x);
}
addEventListener('keydown', (e) => { if (e.repeat) return; keys.add(e.code); if (S.phase === 'play' && ['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.code === 'ShiftLeft' || e.code === 'Space') actions.boost(true); if (e.code === 'KeyE') actions.maw(); if (e.code === 'KeyQ') actions.salvo(); if (e.code === 'KeyR') actions.repair(); if (e.code === 'KeyF') held.fire = true; if (e.code === 'Escape' || e.code === 'KeyP') pause(); });
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'ShiftLeft' || e.code === 'Space') actions.boost(false); if (e.code === 'KeyF') held.fire = false; });
const release = () => { keys.clear(); held.fire = held.boost = false; stick.x = stick.y = 0; ptr.clear(); hud.stick(null); };
addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden && S.phase === 'play') pause(); });
const ptr = new Map();
canvas.addEventListener('pointerdown', (e) => {
  if (S.phase !== 'play') return;
  if (e.pointerType === 'mouse') { if (document.pointerLockElement !== canvas) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* frame refuses it: dragging still aims */ } } if (e.button === 2) actions.salvo(); else held.fire = true; ptr.set(e.pointerId, { role: 'mouse', x: e.clientX, y: e.clientY }); return; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* fine without */ }
  const left = e.clientX < innerWidth * 0.46 && ![...ptr.values()].some(p => p.role === 'stick'); ptr.set(e.pointerId, { role: left ? 'stick' : 'look', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (left) hud.stick(e.clientX, e.clientY, 0, 0);
});
const drag = (e, p) => { const k = 0.0062; turn(e.clientX - p.x, e.clientY - p.y, k); p.x = e.clientX; p.y = e.clientY; };
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { if (document.pointerLockElement === canvas) turn(e.movementX, e.movementY, 0.0022); else { const p = ptr.get(e.pointerId); if (p) drag(e, p); } return; }
  const p = ptr.get(e.pointerId); if (!p) return; if (p.role === 'look') return drag(e, p);
  let dx = e.clientX - p.x0, dy = e.clientY - p.y0; const l = Math.hypot(dx, dy), R = 58; if (l > R) { p.x0 += dx * (1 - R / l) * 0.5; p.y0 += dy * (1 - R / l) * 0.5; dx *= R / l; dy *= R / l; } stick.x = dx / R; stick.y = -dy / R; hud.stick(p.x0, p.y0, dx, dy);
});
const up = (e) => { const p = ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') held.fire = false; return; } ptr.delete(e.pointerId); if (p.role === 'mouse') held.fire = false; if (p.role === 'stick') { stick.x = stick.y = 0; hud.stick(null); } };
addEventListener('pointerup', up); addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
export function bindButtons() {
  const b = (id, on, off, aim) => { const el = document.getElementById(id); let p = null; el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); p = { x: e.clientX, y: e.clientY }; on(); }); if (aim) el.addEventListener('pointermove', (e) => { if (p) drag(e, p); }); const u = () => { p = null; el.classList.remove('on'); off?.(); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); };
  b('b-fire', () => (held.fire = true), () => (held.fire = false), true); b('b-boost', () => actions.boost(true), () => actions.boost(false)); b('b-salvo', actions.salvo); b('b-repair', actions.repair); b('b-maw', actions.maw);
}

// ---------------------------------------------------------------- lock-on
let lock = null, lockT = 0;
const targets = () => { const o = []; for (const f of foes) if (f.st !== 'rise') o.push(f); for (const f of flyers) if (f.alive) o.push(f); for (const h of hives) if (h.alive) o.push(h); if (boss.alive && boss.st !== 'fall') o.push(boss); return o; };
function findLock(dt) {
  lockT -= dt; if (lock && (!lock.alive || lock.pos.distanceTo(P.pos) > 130)) lock = null;
  if (lock && lockT > 0 && look.idle > 0.12) return; lockT = 0.25;
  let best = null, bs = 1e9; for (const t of targets()) { const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz), a = Math.abs(wrap(Math.atan2(dx, dz) - look.yaw)), wide = d < 24 ? 1.1 : t.kind === 'boss' ? 0.8 : 0.55; if (a > wide || d > 115) continue; const s = a * 55 + d * (t.kind === 'boss' ? 0.12 : t.kind === 'hive' ? 0.75 : 0.6) - (t === lock ? 9 : 0) - (t.kind === 'boss' ? 12 : 0); if (s < bs) { bs = s; best = t; } }
  lock = best;
}

// ---------------------------------------------------------------- weapons
const beams = [], ends = [V(), V(), V(), V()], rockets = [], aimPt = V(); let beamK = 0, zap = 0;
function aimAll(dt) {
  if (lock) aimPt.lerp(v1.copy(lock.pos), 1 - Math.exp(-dt * 16)); else { v1.copy(camera.position); camera.getWorldDirection(v2); const t = v2.y < -0.02 ? Math.min(90, (v1.y - P.pos.y - 0.5) / -v2.y) : 90; aimPt.copy(v1).addScaledVector(v2, Math.max(t, 34)); }
  if (S.phase === 'title') aimPt.copy(P.pos).add(v1.set(0, 9, 40));
  tank.updateMatrixWorld(true);
  for (const p of pods) {
    p.pivot.getWorldPosition(v1); tank.getWorldQuaternion(q1).invert(); v2.subVectors(aimPt, v1).applyQuaternion(q1);
    let y = Math.atan2(v2.x, v2.z), pt = Math.atan2(v2.y, Math.hypot(v2.x, v2.z));
    if (S.phase === 'title') { const u = p.cfg.y > 4; y = p.cfg.side * ((u ? 0.52 : 0.66) + Math.sin(TIME.value * 0.5 + p.cfg.x) * 0.05); pt = (u ? 0.24 : 0.03) + Math.sin(TIME.value * 0.7 + p.cfg.y) * 0.03; }
    p.inArc = Math.abs(y) < T.yawMax + 0.06; y = clamp(y, -T.yawMax, T.yawMax); pt = clamp(pt, T.pitchMin, T.pitchMax);
    const r = 5.5 * dt, n = Math.max(1, Math.ceil(r / 0.03)); for (let k = 0; k < n; k++) { const a = clamp(y - p.yaw, -r / n, r / n), b = clamp(pt - p.pitch, -r / n, r / n); if (Math.abs(a) + Math.abs(b) < 1e-5) break; if (poseClear(p, p.yaw + a, p.pitch + b)) { p.yaw += a; p.pitch += b; } else if (poseClear(p, p.yaw + a, p.pitch)) p.yaw += a; else if (poseClear(p, p.yaw, p.pitch + b)) p.pitch += b; else break; }
    p.on = S.phase === 'title' || (p.inArc && Math.abs(y - p.yaw) < 0.09 && Math.abs(pt - p.pitch) < 0.16); p.k = clamp((p.k || 0) + (p.on ? dt * 9 : -dt * 9), 0, 1); p.pivot.rotation.y = p.yaw; p.pivot.rotation.x = -p.pitch; p.recoil.position.z = -beamK * (0.16 + Math.random() * 0.07);
  }
}
function fireBeams(dt) {
  const want = (S.phase === 'play' && held.fire && !S.vent && S.mawT === 0) || S.phase === 'title'; beamK = clamp(beamK + (want ? dt * 9 : -dt * 7), 0, 1);
  if (S.phase === 'play') { S.heat = clamp(S.heat + (want ? 17 : S.vent ? -48 : -30) * dt, 0, 100); if (S.heat >= 100 && !S.vent) { S.vent = true; sound.vent(); message('Reactor venting', ''); } if (S.vent && S.heat < 25) S.vent = false; }
  sound.beam(S.phase === 'play' ? beamK : 0); chassis.updateMatrixWorld(true); zap -= dt; const beamK0 = beamK; const all = want && S.phase === 'play' ? targets() : null;
  pods.forEach((p, i) => { const beamK = beamK0 * p.k;
    const m = p.recoil.localToWorld(v1.set(0, 0, p.cfg.len + 0.1)); p.glow.material.opacity = 0.16 + beamK * 0.84; p.glow.scale.setScalar(1.1 + beamK * (1.9 + Math.random() * 0.7)); p.glow.userData.core.material.opacity = beamK; p.glow.userData.core.scale.setScalar(0.4 + beamK * 1.1); p.mesh.material.emissiveIntensity = 1 + beamK * 3 + S.heat * 0.025;
    if (beamK < 0.02) return beams[i].off();
    const dir = v2.set(0, 0, 1).transformDirection(p.recoil.matrixWorld), e = ends[i], L = S.phase === 'title' ? 90 : Math.max(8, m.distanceTo(aimPt)); e.copy(m).addScaledVector(dir, L); const gy = groundY(e.x, e.z); let ground = false;
    if (S.phase !== 'title' && e.y < gy) { const t = (m.y - gy) / Math.max(0.01, m.y - e.y); e.copy(m).addScaledVector(dir, L * clamp(t, 0.05, 1)); ground = true; }
    beams[i].set(m, e, beamK); if (S.phase === 'title') return;
    if (!lock && !ground) { const t = L; e.copy(m).addScaledVector(dir, t); }
    // Damage everything the beam passes through.
    if (all && p.on) for (const t of all) { const wx = t.pos.x - m.x, wy = t.pos.y - m.y, wz = t.pos.z - m.z, k = clamp(wx * dir.x + wy * dir.y + wz * dir.z, 0, L + t.r), dd = Math.hypot(wx - dir.x * k, wy - dir.y * k, wz - dir.z * k); if (dd < t.r + 0.5) { const d = 62 * dt; t.hit(d); S.maw = Math.min(1, S.maw + d / 5200); } }
    if (Math.random() < dt * 45) spark(e, rv(26).setY(rnd(4, 18)), Math.random() < 0.5 ? 0xffb070 : 0xff4a20, 0.13, 0.6);
    if (Math.random() < dt * 20) puff(PLASMA, e, v3.set(0, 0, 0), 4, 0.16, { color: 0xff4418, grow: 10, a: 0.8 }); if (ground && Math.random() < dt * 9) puff(FIRE, e, v3.set(0, 4, 0), 2, 0.5, { grow: 4 });
    if (zap < 0) arc(m.clone(), e.clone(), { width: 0.13, life: 0.09, jitter: 0.035, seg: 16, forks: 2, color: 0xff6040 });
  });
  if (zap < 0) zap = 0.05; if (beamK > 0.5 && S.phase === 'play') { S.shake = Math.max(S.shake, 0.09); if (Math.random() < dt * 22) flashLight(v1.copy(ends[Math.random() * 4 | 0]).setY(ends[0].y + 1.5), 160, 0.12, 0xff4a20); }
}
function updateRockets(dt) {
  for (const r of rockets) {
    r.t += dt; if (r.t < 0) { r.p.add(v1.copy(P.vel).multiplyScalar(dt)); continue; } if (!r.lit) { r.lit = true; sound.missile(); }
    if (r.t > 0.32) { if (!r.target?.alive) { let b = 1e9; r.target = null; for (const t of targets()) { const d = t.pos.distanceTo(r.p); if (d < b) { b = d; r.target = t; } } } const to = r.target ? v1.subVectors(r.target.pos, r.p) : v1.set(Math.sin(look.yaw), -0.3, Math.cos(look.yaw)); r.v.lerp(to.normalize().multiplyScalar(80), 1 - Math.exp(-dt * (4 + r.t * 7))); }
    r.p.addScaledVector(r.v, dt); puff(FIRE, r.p, v1.copy(r.v).multiplyScalar(-0.1), 0.9, 0.16, { grow: 1 }); puff(SMOKE, r.p, v1.set(0, 0.5, 0), 0.7, 0.9, { grow: 1.6, a: 0.5, color: 0x5a4038 });
    if ((r.target && r.p.distanceTo(r.target.pos) < r.target.r + 0.8) || r.p.y < groundY(r.p.x, r.p.z) || r.t > 4) { r.dead = true; explode(r.p, 1.35); sound.boom(0.7); S.shake = Math.min(1, S.shake + 0.12); for (const t of targets()) if (t.pos.distanceTo(r.p) < t.r + 5.5) { t.hit(85); S.maw = Math.min(1, S.maw + 0.006); } }
  }
  for (let i = rockets.length - 1; i >= 0; i--) if (rockets[i].dead) rockets.splice(i, 1);
}
// The Maw: draw everything in, then let it go.
const hullPt = () => tank.localToWorld(V(rnd(6.4), rnd(0.4, 5.8), rnd(7.4)));
function updateMaw(dt, raw) {
  if (S.mawT > 0 && S.mawT < 1) {
    S.mawT += raw / 0.85; S.slow = 0.35; post.dark = Math.min(0.75, S.mawT); S.safe = 0.3; S.shake = Math.max(S.shake, S.mawT * 0.5);
    for (let i = 0; i < 3; i++) if (Math.random() < 0.75) arc(hullPt(), Math.random() < 0.35 ? v1.copy(P.pos).add(rv(26)).setY(P.pos.y + rnd(0, 12)).clone() : hullPt(), { width: rnd(0.05, 0.16), life: 0.1, color: 0xff5a3a, forks: 2, jitter: 0.2, seg: 20 });
    for (let i = 0; i < 5; i++) { const o = v1.copy(P.pos).add(rv(2).normalize().multiplyScalar(18)); o.y = Math.abs(o.y - P.pos.y) + P.pos.y; spark(o, v2.subVectors(P.pos, o).setY(P.pos.y + 3 - o.y).multiplyScalar(2.6), 0xff8060, 0.14, 0.36, 0, 0); }
    if (S.mawT >= 1) {
      S.mawT = 1; S.slow = 1; post.flash = 1.15; post.blur = 1; S.shake = 1.8; S.safe = 1; S.heat = 0; S.vent = false; sound.pulse(); sound.boom(1.4); Object.assign(dome, { life: 4, t: 0, max: 36 }); dome.mesh.position.copy(P.pos); ring(P.pos, 0xff3a18, 85, 100); ring(P.pos, 0xffd0c0, 55, 60);
      for (const t of targets()) if (t.pos.distanceTo(P.pos) < 38 + t.r) t.hit(t.kind === 'boss' ? 1700 : 700); for (const b of bolts) b.dead = true;
      for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283; puff(i % 2 ? SMOKE : FIRE, v1.set(P.pos.x + Math.sin(a) * 6, P.pos.y + 1, P.pos.z + Math.cos(a) * 6), v2.set(Math.sin(a) * 44, rnd(2, 8), Math.cos(a) * 44), 4, rnd(0.6, 1.4), { grow: 7, a: 0.8, color: 0x5a2212 }); }
    }
  } else if (S.mawT >= 1) {
    if (dome.life <= 0) S.mawT = 0; else { for (const t of targets()) if (t.pos.distanceTo(dome.mesh.position) < dome.r + t.r) { t.hit(130 * dt); if (Math.random() < dt * 5) arc(hullPt(), t.pos.clone(), { width: 0.26, life: 0.16, color: 0xff5a3a, forks: 2 }); }
      if (Math.random() < dt * 26) { const a = Math.random() * 6.283, b = a + rnd(0.7), r = dome.r, o = dome.mesh.position; arc(V(o.x + Math.sin(a) * r, groundY(o.x, o.z) + rnd(0, 4), o.z + Math.cos(a) * r), V(o.x + Math.sin(b) * r * 0.9, rnd(6, 16), o.z + Math.cos(b) * r * 0.9), { width: 0.4, life: 0.2, forks: 3, color: 0xff6a50 }); } }
  }
}

// ---------------------------------------------------------------- driving
const upN = V(0, 1, 0), nrm = V(), qy = new THREE.Quaternion(), qn = new THREE.Quaternion(); let trackYaw = 0;
function driveTank(dt) {
  const play = S.phase === 'play', m = play ? moveVec(v1).clone() : V(), has = m.lengthSq() > 0.02, boosting = play && held.boost && has && S.energy > 0.01;
  const top = boosting ? 31 : 15.5; if (boosting) S.energy = Math.max(0, S.energy - dt * 0.3); else S.energy = Math.min(1, S.energy + dt * 0.36); if (S.energy <= 0.01) held.boost = false;
  const grip = has ? (boosting ? 3.4 : 2.7) : 2.1; P.vel.x += (m.x * top - P.vel.x) * (1 - Math.exp(-grip * dt)); P.vel.z += (m.z * top - P.vel.z) * (1 - Math.exp(-grip * dt)); P.vel.y = 0;
  P.pos.addScaledVector(P.vel, dt); const hit = collide(P.pos, 3.4); if (hit > 0.05 && P.speed > 18) { S.shake = Math.max(S.shake, 0.4); P.vel.multiplyScalar(0.6); }
  P.speed = Math.hypot(P.vel.x, P.vel.z); P.pos.y = groundY(P.pos.x, P.pos.z);
  // The hull leans toward its heading but keeps its guns on the enemy.
  let ty = look.yaw; if (has) { let a = wrap(Math.atan2(m.x, m.z) - look.yaw); if (Math.abs(a) > 1.9) a = wrap(a + Math.PI); const lean = held.fire ? 0.4 : 0.8; ty += clamp(a, -lean, lean); } if (S.phase === 'title') ty = P.yaw;
  const dy = clamp(wrap(ty - P.yaw) * 5, -2.6, 2.6) * dt; P.yaw += dy; const f = P.vel.x * Math.sin(P.yaw) + P.vel.z * Math.cos(P.yaw), side = P.vel.x * Math.cos(P.yaw) - P.vel.z * Math.sin(P.yaw);
  trackYaw = dy; rig.tracks.update(f * dt, trackYaw); groundNormal(P.pos.x, P.pos.z, nrm); upN.lerp(nrm, 1 - Math.exp(-dt * 7)).normalize();
  tank.position.copy(P.pos); tank.quaternion.copy(qn.setFromUnitVectors(UP, upN)).multiply(qy.setFromAxisAngle(UP, P.yaw));
  chassis.rotation.x = damp(chassis.rotation.x, clamp((f - (P.pf ?? f)) / Math.max(dt, 0.001) * -0.0011, -0.09, 0.09) - beamK * 0.012, 6, dt); P.pf = f; chassis.rotation.z = damp(chassis.rotation.z, clamp(side * 0.0042, -0.1, 0.1), 5, dt); chassis.position.y = Math.sin(TIME.value * 31) * 0.012 * (1 + P.speed * 0.08);
  if (P.speed > 4) for (let n = P.speed * dt * 1.7 + Math.random(); n >= 1; n--) { const s = Math.random() < 0.5 ? -1 : 1, p = tank.localToWorld(v2.set(s * 2.1 + rnd(1), 0.4, -Math.sign(f || 1) * 3.2 + rnd(2))); puff(SMOKE, p, v3.set(-P.vel.x * 0.12 + rnd(2), rnd(1, 3.4), -P.vel.z * 0.12 + rnd(2)), rnd(1.3, 2.4), rnd(0.9, 1.9), { grow: 3, a: 0.42, color: 0x6a3020 }); if (Math.abs(side) > 9 || boosting) spark(p, v3.set(-P.vel.x * 0.3 + rnd(8), rnd(2, 9), -P.vel.z * 0.3 + rnd(8)), 0xffa050, 0.09, 0.5); }
  if (boosting) for (const s of [-0.9, 0.9]) { const p = tank.localToWorld(v2.set(s, 2.2, -3.9)); puff(FIRE, p, v3.set(-Math.sin(P.yaw) * 20 + rnd(3), rnd(1, 3), -Math.cos(P.yaw) * 20 + rnd(3)), 1.7, 0.22, { grow: 3 }); }
  if (Math.random() < dt * (S.vent ? 50 : 5)) puff(SMOKE, tank.localToWorld(v2.set(rnd(2) > 0 ? 0.85 : -0.85, 4.3, -3)), v3.set(rnd(1), 5, rnd(1)), 0.8, S.vent ? 1.2 : 2, { grow: 2.4, a: S.vent ? 0.7 : 0.35, color: S.vent ? 0xa08a84 : 0x24120e });
  post.blur = Math.max(post.blur - dt * 1.6, boosting ? 0.4 : 0); held.on = boosting;
}

// ---------------------------------------------------------------- camera
const cam = { yaw: 0, pitch: -0.1, d: 14, p: V(), fov: 60, up: 0 };
function updateCamera(dt) {
  look.idle += dt; const pt = portrait(); let dist = pt ? 17.5 : 13.5, h = pt ? 6.6 : 5.2, fov = pt ? 68 : 58;
  if (S.phase === 'title' || S.phase === 'loading') { const a = Math.sin(TIME.value * 0.11) * 0.16, D = pt ? 27 : 17.5; camera.fov = pt ? 50 : 42; camera.position.set(P.pos.x + Math.sin(a + P.yaw) * D, P.pos.y + 1.7, P.pos.z + Math.cos(a + P.yaw) * D); camera.lookAt(P.pos.x, P.pos.y + (pt ? 1.2 : 4.4), P.pos.z); if (!pt) { v1.set(-1, 0, 0).applyQuaternion(camera.quaternion); camera.position.addScaledVector(v1, -4.6); } camera.updateProjectionMatrix(); cam.yaw = look.yaw = P.yaw; cam.p.copy(P.pos); return; }
  if (boss.active && (boss.st === 'fall' || boss.st === 'land')) { const k = 1 - Math.exp(-dt * 5); look.yaw += wrap(Math.atan2(boss.x - P.pos.x, boss.z - P.pos.z) - look.yaw) * k; look.pitch += ((boss.st === 'fall' ? 0.4 : 0.2) - look.pitch) * k; }
  else if (lock && look.idle > 0.35) { const dx = lock.pos.x - P.pos.x, dz = lock.pos.z - P.pos.z, d = Math.hypot(dx, dz), k = 1 - Math.exp(-dt * (lock.kind === 'boss' ? 3.4 : 2.1) * Math.min(1, d / 14)); look.yaw += wrap(Math.atan2(dx, dz) - look.yaw) * k; look.pitch += (clamp(Math.atan2(lock.pos.y - P.pos.y - 5.5, d) * (lock.kind === 'boss' ? 0.72 : 0.55) - 0.1, -0.3, 0.42) - look.pitch) * k; }
  else if (look.idle > 1.2) look.pitch = damp(look.pitch, -0.12, 1.5, dt);
  cam.yaw += wrap(look.yaw - cam.yaw) * (1 - Math.exp(-dt * 11)); cam.pitch = damp(cam.pitch, look.pitch, 9, dt);
  if (held.on) { dist += 2.6; fov += 11; } if (S.mawT > 0 && S.mawT < 1) { dist -= 1.5; fov -= 8; } else if (dome.life > 2.6) { dist += 5; fov += 10; } if (boss.active) { dist += 2.5; fov += 4; }
  cam.d = damp(cam.d, dist, 4.5, dt); cam.fov = damp(cam.fov, fov, 5, dt); cam.p.x = damp(cam.p.x, P.pos.x + P.vel.x * 0.035, 13, dt); cam.p.z = damp(cam.p.z, P.pos.z + P.vel.z * 0.035, 13, dt); cam.p.y = damp(cam.p.y, P.pos.y, 7, dt);
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), off = pt ? 0 : 2.6;
  camera.position.set(cam.p.x - sy * cp * cam.d - cy * off, cam.p.y + h - sp * cam.d, cam.p.z - cy * cp * cam.d + sy * off); camera.position.y = Math.max(camera.position.y, terrainY(camera.position.x, camera.position.z) + 1.8);
  v1.set(cam.p.x + sy * cp * 26 - cy * off, cam.p.y + (pt ? 3.6 : 5) + sp * 26, cam.p.z + cy * cp * 26 + sy * off); camera.lookAt(v1);
  S.shake = Math.max(0, S.shake - dt * 1.9); const k = S.shake * S.shake * 0.55 + S.shake * 0.05; camera.position.add(v1.set(rnd(k), rnd(k), rnd(k))); camera.rotateZ(rnd(k * 0.03) - clamp((P.vel.x * -cy + P.vel.z * sy) * 0.0012, -0.04, 0.04));
  camera.fov = cam.fov; camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- run flow
let spawnT = 0, bruteT = 0, flyT = 0, bossWait = 0, endT = 0, noFail = false;
hooks.hurt = (d, from, dot) => {
  if (S.phase !== 'play' || S.safe > 0 || noFail) return; S.hp -= d; S.combo = 0; post.hurt = Math.min(0.75, post.hurt + (dot ? 0.03 : d * 0.007)); post.split = Math.max(post.split, dot ? 0.4 : 1); S.shake = Math.min(1.2, S.shake + (dot ? 0.04 : d * 0.006)); if (!dot) { sound.hurt(); for (let i = 0; i < 8; i++) spark(hullPt(), rv(14).setY(8), 0xffc080, 0.1, 0.5); } hud.hitFrom(from);
  if (S.hp <= 0) { S.hp = 0; S.phase = 'dying'; endT = 0; release(); document.exitPointerLock?.(); }
};
hooks.kill = (f) => { S.kills++; S.combo++; S.comboT = 3; const v = ({ crawler: 25, brute: 250, flyer: 90, hive: 2500 })[f.kind]; S.score += Math.round(v * (1 + Math.min(4, S.combo * 0.04)) * S.tier.dmg); S.maw = Math.min(1, S.maw + (f.kind === 'crawler' ? 0.008 : 0.05)); sound.boom(f.kind === 'crawler' ? 0.35 : f.kind === 'hive' ? 1.4 : 0.8);
  if (f.kind === 'hive') { const n = hives.filter(h => h.alive).length; S.repair = Math.min(3, S.repair + 1); if (n) message(`Hive destroyed`, `${n} left. The swarm is getting angrier.`); else { message('The hives are dead', 'Something is answering'); bossWait = 5.5; for (const x of [...foes]) setTimeout(() => x.alive && x.hit(9999), Math.random() * 1400); } } };
hooks.message = message; hooks.landed = () => { sound.pulse(); sound.boom(1.4); message(boss.name, boss.sub, true); }; hooks.stomp = () => sound.boom(1.4);
hooks.bossDown = () => { S.score += 20000 * S.tier.dmg; sound.pulse(); sound.boom(1.4); S.phase = 'won'; endT = 0; release(); for (const x of [...foes]) x.hit(9999); };
let sawBoss = false;
export function start(tier, atBoss = false) {
  S.tier = TIERS[tier]; Object.assign(S, { phase: 'play', threat: 1, t: 0, hp: S.maxHp, heat: 0, vent: false, energy: 1, maw: 0.35, mawT: 0, repair: 3, salvo: 0, score: 0, kills: 0, combo: 0, shake: 0, slow: 1, safe: 1, hive: 0 });
  P.pos.set(START.x, 0, START.z); P.vel.set(0, 0, 0); P.yaw = look.yaw = cam.yaw = 0; look.pitch = -0.12; look.idle = 9; cam.p.copy(P.pos); lock = null; rockets.length = 0; clearTemp(); resetFoes(); resetArchon(); sawBoss = atBoss; Object.assign(post, { flash: 0.5, dark: 0, blur: 0, hurt: 0, split: 0 });
  spawnT = 1.4; bruteT = 24; flyT = 9; bossWait = 0; sound.setEnabled(hud.soundOn()); hud.screen(null);
  // A rematch skips the hives: they stay dead, and the Archon is already on its way.
  if (atBoss) { for (const h of hives) { h.alive = false; h.g.visible = false; hiveU.value[h.i].z = 0.12; } P.pos.set(0, 0, -60); cam.p.copy(P.pos); S.maw = 0.6; bossWait = 3.5; message('It is coming back', '', true); } else message('The Red Divide', 'Destroy the three hives', true);
}
export function pause() { if (S.phase === 'play') { S.phase = 'paused'; release(); sound.beam(0); document.exitPointerLock?.(); hud.screen('pause'); } else if (S.phase === 'paused') { S.phase = 'play'; hud.screen(null); } }
export function toTitle() { S.phase = 'title'; S.tier = TIERS[1]; resetFoes(); resetArchon(); clearTemp(); rockets.length = 0; P.pos.set(-4, 0, -92); P.vel.set(0, 0, 0); P.yaw = Math.PI + 0.12; Object.assign(post, { dark: 0, blur: 0, hurt: 0, split: 0, flash: 0 }); S.slow = 1; S.mawT = 0; sound.beam(0); hud.screen('title'); }
function direct(dt) {
  const alive = hives.filter(h => h.alive).length; S.t += dt; S.threat = Math.min(5, 1 + (3 - alive) + Math.floor(S.t / 80)); const n = S.tier.n;
  if (bossWait > 0) { bossWait -= dt; post.dark = Math.min(0.35, post.dark + dt * 0.2); if (bossWait < 3 && Math.random() < dt * 9) arc(V(rnd(120), 150, 30 + rnd(120)), V(rnd(200), 0, 20 + rnd(200)), { color: GOLD, width: 1.4, life: 0.25, forks: 4, seg: 20 }); if (bossWait <= 0) { post.dark = 0; const a = look.yaw; let x = P.pos.x + Math.sin(a) * 58, z = P.pos.z + Math.cos(a) * 58; const l = Math.hypot(x, z); if (l > 95) { x *= 95 / l; z *= 95 / l; } summon(x, z); sawBoss = true; S.repair = Math.min(3, S.repair + 1); } S.objective = 'Something is coming'; return; }
  if (boss.active) { S.objective = 'Bring down the Archon'; return; } S.objective = `Destroy the hives  ${3 - alive}/3`;
  const cap = Math.min(60, (13 + S.threat * 9) * n), c = foes.reduce((k, f) => k + (f.type === 'crawler'), 0); spawnT -= dt; if (spawnT < 0 && c < cap) { spawnT = Math.max(0.5, 2.1 - S.threat * 0.3) / n; for (let i = 0; i < 3 + S.threat; i++) spawnAround('crawler', 34, 75); }
  bruteT -= dt; if (bruteT < 0) { bruteT = Math.max(8, 27 - S.threat * 4) / n; if (S.threat > 1 || S.t > 30) spawnAround('brute', 50, 85); } flyT -= dt; if (flyT < 0) { flyT = Math.max(4, 15 - S.threat * 2) / n; if (flyers.length < 1 + S.threat * 1.5) spawnFlyer(); }
}
export function step(raw) {
  const dt = raw * S.slow; TIME.value += dt; const live = ['play', 'dying', 'won', 'title'].includes(S.phase); if (!live) return;
  S.safe = Math.max(0, S.safe - raw); S.salvo = Math.max(0, S.salvo - dt); if ((S.comboT -= dt) < 0) S.combo = 0;
  post.flash = Math.max(0, post.flash - raw * 2.1); post.split = Math.max(0, post.split - raw * 2.5); post.hurt = Math.max(S.phase === 'play' && S.hp < 260 ? 0.22 + Math.sin(TIME.value * 6) * 0.08 : 0, post.hurt - raw * 0.9); if (S.mawT === 0 || S.mawT >= 1) if (!bossWait) post.dark = Math.max(0, post.dark - raw * 2);
  if (S.phase === 'play') { direct(dt); updateMaw(dt, raw); if (S.phase === 'play') findLock(raw); }
  driveTank(dt); if (S.phase !== 'title') { updateFoes(dt); updateArchon(dt); } updateRockets(dt); updateCamera(raw); aimAll(dt); fireBeams(dt);
  rig.hullMat.emissiveIntensity = 3 + S.heat * 0.05 + (S.mawT > 0 && S.mawT < 1 ? S.mawT * 14 : 0); updateFlashes(dt); updateWorld(dt, P.pos); updateFx(dt); moveLights(P.pos, S.phase === 'title' ? P.yaw + Math.PI : cam.yaw);
  if (Math.random() < dt * 26) spark(v1.set(camera.position.x + rnd(70), rnd(0, 14), camera.position.z + rnd(70)), v2.set(rnd(2) + 1.5, rnd(0.6, 2.4), rnd(2)), 0xff6a28, 0.07, rnd(2, 4), -0.2, 0.1);
  sound.update(dt, P.speed); if (S.phase === 'play') sound.score(boss.active ? 1 : clamp(S.threat * 0.14 + foes.length * 0.008, 0, 0.8), boss.active);
  if (S.phase === 'dying') { S.slow = 0.4; endT += raw; if (Math.random() < raw * 9) { explode(hullPt(), 1.6); sound.boom(0.8); } if (endT > 2.6) { S.slow = 1; S.phase = 'over'; explode(P.pos, 5); hud.end(false, sawBoss); } }
  if (S.phase === 'won') { endT += raw; S.slow = endT < 1.6 ? 0.35 : 1; if (endT > 4.4) { S.phase = 'over'; hud.end(true); } }
}
export { lock };
let last = 0; function tick(t) { if (!DEBUG || !window.__stop) requestAnimationFrame(tick); const raw = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; step(raw); updateHud(raw, lock); draw(); if (S.phase === 'play') adaptQuality(raw); }

// ---------------------------------------------------------------- boot
async function boot() {
  const A = 'assets/', gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new THREE.TextureLoader(); let done = 0, total = 0; const tk = (p) => { total++; return p.then(r => { hud.progress(++done / total); return r; }); };
  const glb = (n) => tk(fetch(A + n + '.json').then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }).then(j => gl.parseAsync(Uint8Array.from(atob(j.glb), c => c.charCodeAt(0)).buffer, A))), tex = (n, srgb, flip = false) => tk(tl.loadAsync(A + n + '.webp').then(t => { t.flipY = flip; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }));
  const a = {}, M = {}, jobs = [], put = (o, k, p) => jobs.push(p.then(v => { o[k] = v; }));
  for (const n of ['hull', 'pod', 'joint']) { put(a, n, glb(n)); put(a, n + '_shadow', glb(n + '_shadow')); for (const k of ['base', 'normal', 'orm', 'emissive']) put(a, `${n}_${k}`, tex(`${n}_${k}`, k === 'base' || k === 'emissive')); }
  put(a, 'emblem', tex('emblem', true, true)); put(a, 'eagle', tex('ua_eagle', true, true));
  for (const n of ['crawler_body', 'crawler_leg', 'brute_body', 'brute_leg', 'flyer', 'barrier', 'wreck', 'gate']) { const o = M[n] = {}; put(o, 'geo', glb('m_' + n).then(bakeGeo)); put(o, 'base', tex(`m_${n}_base`, true)); put(o, 'normal', tex(`m_${n}_normal`)); put(o, 'orm', tex(`m_${n}_orm`)); put(o, 'emis', tex(`m_${n}_emissive`, true)); }
  await Promise.all(jobs); buildRig(a); let pm; a.pod.scene.traverse(o => { if (o.isMesh) pm ||= o; });
  buildWorld(M, (n, e) => new THREE.MeshStandardMaterial({ map: M[n].base, normalMap: M[n].normal, roughnessMap: M[n].orm, metalnessMap: M[n].orm, emissiveMap: M[n].emis, emissive: 0xffffff, emissiveIntensity: e, metalness: 1, roughness: 1 }), a.eagle);
  initFoes(M); initArchon(M, pm.geometry, { base: a.pod_base, normal: a.pod_normal, orm: a.pod_orm, emis: a.pod_emissive }); for (let i = 0; i < 4; i++) beams.push(new Beam(0xff2208, 0.85)); bindButtons(); initHud({ start, pause, toTitle, sound });
  toTitle(); step(0.016); hud.progress(1); await new Promise(r => setTimeout(r, 30));
  // Draw one frame with everything on stage so nothing stutters the first time it appears.
  S.phase = 'play'; summon(0, -40); for (let i = 0; i < 2; i++) { spawnAround('crawler'); spawnAround('brute'); } spawnFlyer(); explode(P.pos, 1, VIOLET); arc(V(), V(0, 5, 0)); dome.life = 1; dome.mesh.visible = true; scene.traverse(o => { if (o.isMesh || o.isSprite) { o.userData.fc = o.frustumCulled; o.frustumCulled = false; } }); draw(); scene.traverse(o => { if (o.userData.fc !== undefined) o.frustumCulled = o.userData.fc; });
  toTitle(); document.body.classList.add('ready'); if (DEBUG) window.__g = { S, P, step, draw, start, held, stick, look, actions, foes, flyers, hives, boss, summon, updateHud, renderer, camera, post, dome, toTitle, getLock: () => lock, scene, god: (v) => (noFail = v), skip: () => hives.forEach(h => h.alive && h.hit(1e6)) };
  requestAnimationFrame(tick);
}
function bakeGeo(gltf) {
  gltf.scene.updateMatrixWorld(true); let m; gltf.scene.traverse(o => { if (o.isMesh) m ||= o; }); const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const a = m.geometry.attributes[k]; if (!a) continue; const get = [a.getX, a.getY, a.getZ], arr = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = get[c].call(a, i); g.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize)); }
  if (m.geometry.index) g.setIndex(m.geometry.index.clone()); g.applyMatrix4(m.matrixWorld);
  // Some Meshy vertices carry zero-length normals, which shade to NaN and bloom across the whole frame. Rebuild those.
  const n = g.attributes.normal; let fb = null; for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (l > 1e-4 && Number.isFinite(l)) continue; if (!fb) { const c = g.clone(); c.computeVertexNormals(); fb = c.attributes.normal; } const x = fb.getX(i), y = fb.getY(i), z = fb.getZ(i), k = Math.hypot(x, y, z); k > 1e-4 && Number.isFinite(k) ? n.setXYZ(i, x / k, y / k, z / k) : n.setXYZ(i, 0, 1, 0); }
  g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
boot().catch((e) => { console.error(e); hud.fail(); });

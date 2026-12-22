// The overlay: lock-on ring, bars, threat arrows and the screens around a run.
import * as THREE from 'three';
import { camera, TOUCH } from './core.js';
import { S, P, TIERS } from './state.js';
import { foes, flyers } from './foes.js';
import { boss } from './archon.js';
const $ = (id) => document.getElementById(id), v = new THREE.Vector3();
let api, again = false, tier = 1, msgT = 0, hitA = 0, hitK = 0, sx = 0, sy = 0; const cache = {};
const store = { get(k) { try { return localStorage.getItem('hellmaw.' + k); } catch { return null; } }, set(k, x) { try { localStorage.setItem('hellmaw.' + k, x); } catch { /* storage is optional */ } } };
let sound = store.get('sound') !== 'off';
const text = (id, t) => { if (cache[id] !== t) { cache[id] = t; $(id).textContent = t; } };
const css = (id, k, x) => { const c = id + k; if (cache[c] !== x) { cache[c] = x; $(id).style.setProperty(k, x); } };
const cls = (id, k, on) => { const c = id + '.' + k; if (cache[c] !== on) { cache[c] = on; $(id).classList.toggle(k, on); } };
export function message(t, sub = '', big = false) { $('msg-t').textContent = t; $('msg-s').textContent = sub; $('msg').className = big ? 'on big' : 'on'; msgT = big ? 3.4 : 2.2; }
export const hud = {
  soundOn: () => sound, progress: (k) => { $('bar').style.transform = `scaleX(${k})`; }, fail: () => { $('fail').hidden = false; },
  stick(x, y, dx, dy) { const s = $('stick'); s.classList.toggle('on', x !== null); if (x !== null) { s.style.transform = `translate(${x}px,${y}px)`; $('knob').style.transform = `translate(${dx}px,${dy}px)`; } },
  hitFrom(p) { if (!p) return; const yaw = Math.atan2(p.x - P.pos.x, p.z - P.pos.z), c = camera.getWorldDirection(v); hitA = Math.atan2(c.x, c.z) - yaw; hitK = 1; },
  screen(n) { for (const s of ['title', 'pause', 'end']) $(s).hidden = s !== n; document.body.dataset.s = n || 'play'; if (n) $(n).querySelector('.go').focus({ preventScroll: true }); if (n === 'title') { const b = +store.get('best'); $('best').textContent = b ? `Best ${b.toLocaleString()}` : ''; } },
  end(won, atBoss) { again = !!atBoss && !won; $('again').textContent = again ? 'Face the Archon again' : 'Deploy again'; const b = +store.get('best') || 0, nb = S.score > b; if (nb) store.set('best', Math.round(S.score)); $('end-t').textContent = won ? 'The Archon falls' : 'HellMaw down'; $('end-s').textContent = won ? 'Gods bleed. The coalition has more of them.' : 'Not invincible.'; $('end-n').textContent = Math.round(S.score).toLocaleString(); $('end-b').textContent = `${S.kills} kills, tier ${S.tier.id}${nb ? ', new best' : ''}`; hud.screen('end'); },
};
export function initHud(a) {
  api = a; const w = $('tiers'); TIERS.forEach((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<b>${t.id}</b><span>${t.name}</span>`; b.onclick = () => { tier = i; [...w.children].forEach((c, k) => c.setAttribute('aria-pressed', k === i)); $('tier-n').textContent = t.note; }; b.setAttribute('aria-pressed', i === tier); w.append(b); }); $('tier-n').textContent = TIERS[tier].note;
  $('go').onclick = () => a.start(tier); $('again').onclick = () => a.start(TIERS.indexOf(S.tier), again); $('resume').onclick = a.pause; $('b-pause').onclick = a.pause; $('quit').onclick = $('home').onclick = a.toTitle;
  const sb = $('snd'), r = () => { sb.textContent = sound ? 'Sound on' : 'Sound off'; }; sb.onclick = () => { sound = !sound; a.sound.setEnabled(sound); store.set('sound', sound ? 'on' : 'off'); r(); }; r(); $('how').textContent = TOUCH ? 'Left thumb drives. Right thumb aims. Hold FIRE to burn, tap BOOST to dash through attacks.' : 'WASD drive, mouse aim and fire, Shift boost, Q salvo, R repair, E Maw.';
}
export function updateHud(dt, lock) {
  if ((msgT -= dt) < 0 && $('msg').className) $('msg').className = '';
  const on = S.phase === 'play' || S.phase === 'won' || S.phase === 'dying'; cls('hud', 'live', on); if (!on) return;
  text('score', Math.round(S.score).toLocaleString()); text('obj', S.objective); text('threat', String(S.threat)); text('combo', S.combo > 4 ? `×${S.combo}` : '');
  css('hp', '--v', (S.hp / S.maxHp).toFixed(3)); text('hp-n', Math.ceil(S.hp / S.maxHp * 100) + '%'); css('heat', '--v', (S.heat / 100).toFixed(3)); text('heat-n', S.vent ? 'VENT' : Math.round(S.heat) + '%'); cls('heat', 'hot', S.vent || S.heat > 78); css('en', '--v', S.energy.toFixed(3));
  css('b-maw', '--c', S.maw.toFixed(3)); cls('b-maw', 'ready', S.maw >= 1); css('b-salvo', '--c', (1 - S.salvo / 6.5).toFixed(3)); cls('b-salvo', 'ready', S.salvo <= 0); text('rep-n', String(S.repair)); cls('b-repair', 'ready', S.repair > 0);
  cls('boss', 'on', boss.active && boss.st !== 'fall'); cls('hud', 'bossy', boss.active && boss.st !== 'fall'); if (boss.active) { css('boss', '--v', (boss.hp / boss.maxHp).toFixed(3)); css('boss', '--s', boss.stag.toFixed(3)); cls('boss', 'down', boss.down > 0); text('boss-n', boss.name); }
  // Lock ring rides the target; its arcs show how close the target is to breaking.
  const W = innerWidth, H = innerHeight; let x = W / 2, y = H * 0.44, far = '', k = 0; if (lock) { v.copy(lock.pos).project(camera); if (v.z < 1) { x = (v.x + 1) / 2 * W; y = (1 - v.y) / 2 * H; } far = Math.round(lock.pos.distanceTo(P.pos) * 2) + 'M'; k = 1 - lock.hp / lock.maxHp; } const e = 1 - Math.exp(-dt * 20); sx += (x - sx) * e; sy += (y - sy) * e;
  $('ret').style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`; cls('ret', 'lock', !!lock); cls('ret', 'big', lock?.kind === 'boss' || lock?.kind === 'hive'); text('dist', far); css('ret', '--k', (lock ? (lock.kind === 'boss' ? boss.stag : k) : 0).toFixed(2));
  // Arrows for the closest things you cannot see.
  const c = camera.getWorldDirection(v), cy = Math.atan2(c.x, c.z), near = []; for (const f of [...foes, ...flyers]) { const dx = f.pos.x - P.pos.x, dz = f.pos.z - P.pos.z, d = Math.hypot(dx, dz); let a = cy - Math.atan2(dx, dz); a = Math.atan2(Math.sin(a), Math.cos(a)); if (d < 34 && Math.abs(a) > 0.7) near.push([d, a]); } near.sort((p, q) => p[0] - q[0]);
  const el = $('arrows').children; for (let i = 0; i < el.length; i++) { const n = near[i]; if (!n) { el[i].style.opacity = 0; continue; } const r = Math.min(W, H) * 0.4; el[i].style.opacity = Math.min(0.9, 1.25 - n[0] / 34); el[i].style.transform = `translate(${W / 2 + Math.sin(n[1]) * r}px,${H * 0.47 - Math.cos(n[1]) * r}px) rotate(${n[1]}rad)`; }
  hitK = Math.max(0, hitK - dt * 1.7); $('hit').style.opacity = hitK; if (hitK) $('hit').style.transform = `rotate(${hitA}rad)`;
}

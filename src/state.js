// Shared run state. Systems read the player from here and report damage back through it.
import * as THREE from 'three';
export const TIERS = [
  { id: 'I', name: 'Survivor', note: 'Learn the machine', hp: 0.75, dmg: 0.6, n: 0.75, boss: 0.85 },
  { id: 'II', name: 'Pilot', note: 'As it was meant to be', hp: 1, dmg: 0.85, n: 1, boss: 1 },
  { id: 'III', name: 'Inevitable', note: 'The whole hive, all at once', hp: 1.3, dmg: 1.25, n: 1.4, boss: 1.25 },
];
export const S = { phase: 'loading', tier: TIERS[1], threat: 1, t: 0, hp: 1000, maxHp: 1000, heat: 0, vent: false, energy: 1, maw: 0, mawT: 0, repair: 3, salvo: 0, score: 0, kills: 0, combo: 0, comboT: 0, shake: 0, slow: 1, safe: 0, objective: '' };
export const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, speed: 0 };   // HellMaw
export const hooks = { hurt() {}, kill() {}, message() {}, bossDown() {} };

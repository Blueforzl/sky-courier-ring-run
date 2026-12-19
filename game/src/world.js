// Valley generation: delivery rings, obstacles, drop fields and clouds are
// spawned ahead of the aircraft and pruned behind it, all from the seeded
// RNG so a seed always builds the same valley.

import { WORLD, difficulty } from './state.js';

const TOWER_KINDS = ['windmill', 'watertower', 'pylon', 'barn'];

// The river that threads the valley floor; render and drop zones share it.
export function riverX(z) {
  return Math.sin(z * 0.0042) * 34 + Math.sin(z * 0.0013 + 1.7) * 18;
}

// Gentle rolling height of the fields, used for tower bases and hill tint.
export function groundLift(x, z) {
  const edge = Math.max(0, Math.abs(x) - 86) / 150;
  return Math.min(34, edge * edge * 52) + Math.sin(z * 0.008 + x * 0.02) * 1.4;
}

function spawnRing(state) {
  const diff = difficulty(state);
  const last = state.rings[state.rings.length - 1];
  const baseX = last ? last.x : 0;
  const baseY = last ? last.y : WORLD.startAltitude;
  const x = clampTo(baseX + (state.rng() * 2 - 1) * diff.ringWander, -44, 44);
  const y = clampTo(baseY + (state.rng() * 2 - 1) * 30, 24, 92);
  state.rings.push({
    z: state.nextRingZ,
    x,
    y,
    radius: WORLD.ringRadius,
    passed: false,
    hit: false,
    pulse: state.rng() * Math.PI * 2,
  });
  state.nextRingZ += diff.ringGap * (0.88 + state.rng() * 0.3);
}

function spawnTower(state) {
  const diff = difficulty(state);
  // Keep towers out of the next ring's throat so a clean line always exists.
  let x = (state.rng() * 2 - 1) * 56;
  const nearRing = state.rings.find((r) => Math.abs(r.z - state.nextTowerZ) < 90);
  if (nearRing && Math.abs(x - nearRing.x) < 26) x = nearRing.x + (x < nearRing.x ? -34 : 34);
  state.towers.push({
    z: state.nextTowerZ,
    x: clampTo(x, -60, 60),
    height: 30 + state.rng() * 34,
    kind: TOWER_KINDS[Math.floor(state.rng() * TOWER_KINDS.length)],
    blink: state.rng() * Math.PI * 2,
    spin: state.rng() * Math.PI * 2,
  });
  state.nextTowerZ += diff.towerGap * (0.8 + state.rng() * 0.55);
}

function spawnDropZone(state) {
  // Painted target fields sit near the river meadows, off the ring line,
  // so a drop is a deliberate detour rather than a freebie.
  const side = state.rng() < 0.5 ? -1 : 1;
  state.dropZones.push({
    z: state.nextDropZ,
    x: clampTo(riverX(state.nextDropZ) + side * (26 + state.rng() * 18), -56, 56),
    radius: 17,
    done: false,
  });
  state.nextDropZ += 780 + state.rng() * 420;
}

function spawnCloud(state, z) {
  state.clouds.push({
    z,
    x: (state.rng() * 2 - 1) * 190,
    y: 96 + state.rng() * 70,
    scale: 0.7 + state.rng() * 1.5,
    puff: 3 + Math.floor(state.rng() * 3),
    drift: 1.5 + state.rng() * 3,
  });
}

function clampTo(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Fill the valley ahead of the plane; drop anything well behind.
export function populateWorld(state) {
  const ahead = state.plane.z + WORLD.viewDepth + 420;
  while (state.nextRingZ < ahead) spawnRing(state);
  while (state.nextTowerZ < ahead) spawnTower(state);
  while (state.nextDropZ < ahead) spawnDropZone(state);
  while (state.clouds.length < 26) {
    const farthest = state.clouds.reduce((m, c) => Math.max(m, c.z), state.plane.z);
    spawnCloud(state, farthest + 60 + state.rng() * 160);
  }
  const behind = state.plane.z - 90;
  state.rings = state.rings.filter((r) => r.z > behind);
  state.towers = state.towers.filter((t) => t.z > behind);
  state.dropZones = state.dropZones.filter((d) => d.z > behind);
  state.clouds = state.clouds.filter((c) => c.z > state.plane.z - 140);
}

// The next ring the pilot still has to thread, for HUD guidance.
export function nextRing(state) {
  return state.rings.find((r) => !r.passed) || null;
}

export function nextDropZone(state) {
  return state.dropZones.find((d) => !d.done && d.z > state.plane.z - 30) || null;
}

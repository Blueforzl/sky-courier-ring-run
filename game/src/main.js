// Sky Courier: Ring Run — game loop, flight model and scoring.
// Fly the dawn valley, thread glowing rings for time and fuel, drop
// parcels on painted fields, and keep the little mail plane in one piece.

import { WORLD, RUN, createState, resetRun, difficulty, clamp, addBanner, addMessage } from './state.js';
import { populateWorld, nextRing } from './world.js';
import { createInput, readControls } from './input.js';
import { createAudio } from './audio.js';
import { makeView, resizeView, drawScene } from './render.js';
import { drawHud, drawTitle, drawEnd, drawPaused } from './hud.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const view = makeView(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261219;
const shot = params.get('shot');
const state = createState(seed);
let best = 0;
let lastStamp = performance.now();
let exhaustTimer = 0;

const input = createInput(canvas, {
  onKey(code) {
    audio.unlock();
    if (code === 'KeyM') {
      state.muted = !state.muted;
      audio.setMuted(state.muted);
    }
    if (state.phase === 'title' && (code === 'Enter' || code === 'Space')) startSortie();
    else if (state.phase === 'flying' && code === 'KeyP') state.phase = 'paused';
    else if (state.phase === 'paused' && code === 'KeyP') state.phase = 'flying';
    else if ((state.phase === 'paused' || state.phase === 'end') && code === 'KeyR') startSortie();
    else if (state.phase === 'end' && code === 'Enter') startSortie();
  },
  onPointer() {
    audio.unlock();
    if (state.phase === 'title' || state.phase === 'end') startSortie();
  },
});

window.addEventListener('resize', () => resizeView(view));

function startSortie() {
  resetRun(state, seed + Math.floor(Math.random() * 100000));
  populateWorld(state);
  audio.click();
  audio.startEngine();
  addMessage(state, 'Thread the gold ring!');
  announce('Sortie started. Thread the gold ring.');
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function endSortie(reason) {
  state.phase = 'end';
  state.endReason = reason;
  best = Math.max(best, state.score);
  audio.updateEngine(0, false);
  audio.fanfare();
  announce(`Sortie complete. Score ${state.score}.`);
}

function burst(x, y, z, count, color, spread = 9) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * spread;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vz: (Math.random() - 0.5) * 8,
      life: 0.7 + Math.random() * 0.6,
      maxLife: 1.3,
      size: 0.55 + Math.random() * 0.8,
      color,
    });
  }
}

function damage(amount, why) {
  if (state.plane.invulnerable > 0) return;
  state.hull -= amount;
  state.combo = 0;
  state.shake = 1;
  state.flash = 1;
  state.plane.invulnerable = 1.4;
  audio.scrape();
  addBanner(state, why, '#ff8a7a', true);
  burst(state.plane.x, state.plane.y, state.plane.z + 20, 22, '#ffb84d', 13);
  if (state.hull <= 0) {
    state.hull = 0;
    endSortie('The mail plane came apart over the valley.');
  }
}

function dropParcel() {
  if (state.parcels <= 0) {
    addMessage(state, 'No parcels left aboard!');
    return;
  }
  state.parcels -= 1;
  state.fallingParcels.push({
    x: state.plane.x,
    y: state.plane.y - 3,
    z: state.plane.z + 24,
    vz: state.plane.speed * 0.42,
    vy: 0,
  });
  audio.dropWhistle();
}

function update(dt) {
  const plane = state.plane;
  state.time += dt;
  plane.propAngle += dt * (14 + plane.speed * 0.16);
  state.shake = Math.max(0, state.shake - dt * 2.6);
  state.flash = Math.max(0, state.flash - dt * 2.2);
  state.messageLife = Math.max(0, state.messageLife - dt);
  for (const banner of state.banners) banner.life -= dt;
  state.banners = state.banners.filter((b) => b.life > 0);
  for (const cloud of state.clouds) cloud.x += cloud.drift * dt;
  updateParticles(dt);
  if (state.phase !== 'flying') return;

  const controls = readControls(input, plane);
  const diff = difficulty(state);

  // Throttle: Shift pushes toward the cap, Ctrl/S eases back, and the
  // engine always settles toward cruise when neither is held.
  if (controls.throttle > 0) plane.speed += 46 * dt;
  else if (controls.throttle < 0) plane.speed -= 58 * dt;
  else plane.speed += (WORLD.cruiseSpeed - plane.speed) * Math.min(1, dt * 0.7);
  plane.speed = clamp(plane.speed, WORLD.minSpeed, diff.speedCap);

  // Bank and climb answer a little slower at low speed, crisper fast:
  // throttle discipline is part of the flying.
  const authority = 0.62 + (plane.speed / diff.speedCap) * 0.62;
  const targetVx = controls.bank * 44 * authority;
  const targetVy = controls.climb * 34 * authority;
  plane.vx += (targetVx - plane.vx) * Math.min(1, dt * 3.4);
  plane.vy += (targetVy - plane.vy) * Math.min(1, dt * 3.1);
  plane.x += plane.vx * dt;
  plane.y += plane.vy * dt;
  plane.bank += (controls.bank * 0.62 - plane.bank) * Math.min(1, dt * 5);
  plane.pitch += (controls.climb * 0.16 - plane.pitch) * Math.min(1, dt * 4);
  plane.z += plane.speed * 0.52 * dt;
  plane.invulnerable = Math.max(0, plane.invulnerable - dt);

  if (plane.x < -WORLD.laneHalfWidth || plane.x > WORLD.laneHalfWidth) {
    plane.x = clamp(plane.x, -WORLD.laneHalfWidth, WORLD.laneHalfWidth);
    plane.vx *= -0.25;
    addMessage(state, 'Valley wall — turn back!');
  }
  if (plane.y > WORLD.maxAltitude) {
    plane.y = WORLD.maxAltitude;
    plane.vy = Math.min(plane.vy, 0);
  }
  if (plane.y < WORLD.minAltitude) {
    plane.y = WORLD.minAltitude;
    plane.vy = Math.abs(plane.vy) * 0.5 + 7;
    damage(16, 'GROUND SCRAPE!');
  }

  // Clock and fuel: rings are the only filling station out here.
  state.clock -= dt;
  const burn = 0.85 + Math.max(0, plane.speed - WORLD.cruiseSpeed) / 46;
  state.fuel -= burn * dt;
  if (state.fuel <= 0) {
    state.fuel = 0;
    endSortie('Out of fuel — a quiet glide into the meadow.');
    return;
  }
  if (state.clock <= 0) {
    state.clock = 0;
    endSortie('The delivery clock ran out over the valley.');
    return;
  }

  if (input.dropQueued) {
    input.dropQueued = false;
    dropParcel();
  }

  populateWorld(state);
  checkRings();
  checkTowers();
  checkParcels(dt);

  // Exhaust puffs and wingtip trails.
  exhaustTimer -= dt;
  if (exhaustTimer <= 0) {
    exhaustTimer = 0.05;
    state.particles.push({
      x: plane.x + (Math.random() - 0.5) * 2,
      y: plane.y - 2.4,
      z: plane.z + 8,
      vx: -plane.vx * 0.12,
      vy: -2.5,
      vz: -16,
      life: 0.8,
      maxLife: 0.8,
      size: 0.5 + plane.speed / 320,
      color: 'rgba(245,240,230,0.9)',
    });
    if (Math.abs(plane.bank) > 0.34) {
      for (const side of [-1, 1]) {
        state.particles.push({
          x: plane.x + side * 23,
          y: plane.y + 1,
          z: plane.z + 14,
          vx: 0, vy: 0, vz: -10,
          life: 0.55, maxLife: 0.55, size: 0.42,
          color: 'rgba(255,255,255,0.95)',
        });
      }
    }
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);

  const speedRatio = (plane.speed - WORLD.minSpeed) / (diff.speedCap - WORLD.minSpeed);
  audio.updateEngine(clamp(speedRatio, 0, 1), true);
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function checkRings() {
  const plane = state.plane;
  for (const ring of state.rings) {
    if (ring.passed || plane.z < ring.z) continue;
    ring.passed = true;
    const dx = plane.x - ring.x;
    const dy = plane.y - ring.y;
    const offCentre = Math.hypot(dx, dy);
    if (offCentre <= ring.radius) {
      ring.hit = true;
      state.ringsHit += 1;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      const centreBonus = Math.round((1 - offCentre / ring.radius) * 300);
      const gained = RUN.ringScore + centreBonus + state.combo * 60;
      state.score += gained;
      state.clock += RUN.ringTimeBonus;
      state.fuel = Math.min(RUN.startFuel, state.fuel + RUN.ringFuelBonus);
      audio.ringChime(state.combo);
      addBanner(state, `+${gained}`, '#ffe9a8', state.combo >= 3);
      if (offCentre < ring.radius * 0.34) addBanner(state, 'DEAD CENTRE!', '#7dffb0');
      burst(ring.x, ring.y, ring.z, 30, '#ffd84d', 15);
      burst(ring.x, ring.y, ring.z, 16, '#6ee7ff', 11);
      announce(`Ring threaded. Score ${state.score}.`);
    } else {
      state.ringsMissed += 1;
      state.combo = 0;
      state.score = Math.max(0, state.score - RUN.missPenalty);
      audio.missBuzz();
      addBanner(state, 'RING MISSED −150', '#ff8a7a');
      announce('Ring missed.');
    }
  }
}

function checkTowers() {
  const plane = state.plane;
  for (const tower of state.towers) {
    if (Math.abs(plane.z - tower.z) > 7) continue;
    if (Math.abs(plane.x - tower.x) < 8.5 && plane.y < tower.height + 3) {
      damage(30, tower.kind === 'windmill' ? 'CLIPPED A WINDMILL!' : 'TOWER STRIKE!');
      plane.vx += plane.x < tower.x ? -22 : 22;
      plane.vy = Math.max(plane.vy, 13);
    }
  }
}

function checkParcels(dt) {
  for (const parcel of state.fallingParcels) {
    parcel.vy -= 26 * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    parcel.vz *= Math.max(0, 1 - dt * 0.55);
    if (parcel.y > 1) continue;
    parcel.y = 0;
    parcel.landed = true;
    const zone = state.dropZones.find(
      (d) => !d.done && Math.hypot(parcel.x - d.x, (parcel.z - d.z) * 0.62) <= d.radius,
    );
    if (zone) {
      zone.done = true;
      state.dropsHit += 1;
      const bullseye = Math.hypot(parcel.x - zone.x, (parcel.z - zone.z) * 0.62) < zone.radius * 0.38;
      const gained = RUN.dropScore + (bullseye ? 500 : 0);
      state.score += gained;
      state.clock += 3;
      audio.dropHit();
      addBanner(state, bullseye ? `BULLSEYE +${gained}` : `DELIVERED +${gained}`, '#7dffb0', true);
      burst(zone.x, 6, zone.z, 26, '#7dffb0', 12);
      announce(`Parcel delivered. Score ${state.score}.`);
    } else {
      addBanner(state, 'PARCEL IN THE FIELDS', '#ffc4a8');
      burst(parcel.x, 3, parcel.z, 12, '#c9a86a', 8);
    }
  }
  state.fallingParcels = state.fallingParcels.filter((p) => !p.landed);
}

function frame(stamp) {
  const dt = clamp((stamp - lastStamp) / 1000, 0, 0.05);
  lastStamp = stamp;
  if (shot) {
    // Screenshot scenes hold a composed moment; only the clock of small
    // animations (prop, pulses) advances, never the flight itself.
    state.time += dt;
    state.plane.propAngle += dt * 22;
  } else if (state.phase !== 'paused') {
    update(dt);
  }
  const now = state.time;
  drawScene(view, state, now);
  if (state.phase === 'flying' || state.phase === 'paused') drawHud(view, state, now);
  if (state.phase === 'title') drawTitle(view, state, best, now);
  if (state.phase === 'paused') drawPaused(view);
  if (state.phase === 'end') {
    drawHud(view, state, now);
    drawEnd(view, state, best);
  }
  requestAnimationFrame(frame);
}

// Deterministic composed scenes for screenshots: ?shot=flight|title|ring|end
function composeShot(name) {
  populateWorld(state);
  const plane = state.plane;
  if (name === 'title') {
    state.phase = 'title';
    plane.speed = 132;
    plane.bank = -0.18;
    plane.y = 74;
    state.rings[0].z = plane.z + 210;
    state.rings[0].x = 16;
    state.rings[0].y = 78;
    state.rings[1].z = plane.z + 460;
    state.rings[1].x = -24;
    state.rings[1].y = 66;
    return;
  }
  state.phase = 'flying';
  state.score = 8450;
  state.ringsHit = 9;
  state.dropsHit = 2;
  state.combo = 4;
  state.bestCombo = 5;
  state.clock = 64;
  state.fuel = 68;
  state.hull = 86;
  state.parcels = 4;
  plane.speed = 158;
  plane.y = 48;
  plane.bank = -0.3;
  if (name === 'flight') {
    // Cover moment: gold ring dead ahead, cyan ring beyond, valley lit.
    state.rings[0].z = plane.z + 132;
    state.rings[0].x = 10;
    state.rings[0].y = 56;
    state.rings[1].z = plane.z + 400;
    state.rings[1].x = -34;
    state.rings[1].y = 64;
    state.towers[0].z = plane.z + 290;
    state.towers[0].x = 58;
    state.towers[0].kind = 'windmill';
    state.towers[0].height = 58;
    state.dropZones[0].z = plane.z + 340;
    state.dropZones[0].x = -34;
    addBanner(state, '+860', '#ffe9a8');
  } else if (name === 'ring') {
    // Threading the ring with a parcel away toward the target field.
    plane.bank = 0.34;
    plane.speed = 172;
    state.rings[0].z = plane.z + 128;
    state.rings[0].x = 0;
    state.rings[0].y = 49;
    state.rings[1].z = plane.z + 390;
    state.rings[1].x = 22;
    state.rings[1].y = 66;
    state.dropZones[0].z = plane.z + 265;
    state.dropZones[0].x = -28;
    state.fallingParcels.push({ x: -19, y: 27, z: plane.z + 118, vz: 40, vy: -6 });
    burst(0, 49, plane.z + 128, 26, '#ffd84d', 14);
    addBanner(state, 'DEAD CENTRE!', '#7dffb0', true);
  } else if (name === 'end') {
    state.phase = 'end';
    state.score = 14750;
    state.ringsHit = 16;
    state.ringsMissed = 3;
    state.dropsHit = 4;
    state.bestCombo = 7;
    state.clock = 0;
    state.fuel = 12;
    state.endReason = 'The delivery clock ran out over the valley.';
    plane.z = 7240;
    state.rings.length = 0;
    state.nextRingZ = plane.z + 240;
    state.nextTowerZ = plane.z + 320;
    state.nextDropZ = plane.z + 520;
    state.clouds.length = 0;
    populateWorld(state);
    best = 14750;
  }
}

if (shot) composeShot(shot);
else populateWorld(state);
requestAnimationFrame(frame);

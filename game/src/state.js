// Sky Courier: Ring Run — shared constants, seeded randomness and run state.
// One small mail plane, a valley full of glowing delivery rings, a fuel gauge
// that never stops falling, and parcels to drop on painted target fields.

export const WORLD = {
  laneHalfWidth: 62, // how far sideways the valley walls let you stray
  minAltitude: 9, // metres above the fields; scrape lower and you bounce
  maxAltitude: 118,
  startAltitude: 46,
  cruiseSpeed: 118, // knots-ish display speed at neutral throttle
  minSpeed: 64,
  maxSpeed: 196,
  ringRadius: 17,
  viewDepth: 1250, // metres of valley drawn ahead
};

export const RUN = {
  startTime: 90, // seconds on the delivery clock
  ringTimeBonus: 4,
  ringFuelBonus: 7,
  missPenalty: 150,
  ringScore: 500,
  dropScore: 900,
  startFuel: 100,
  startHull: 100,
};

// Deterministic RNG so ?seed= screenshot scenes and replays match exactly.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// A fresh sortie. `phase` is 'title' | 'flying' | 'paused' | 'end'.
export function createState(seed) {
  return {
    phase: 'title',
    seed,
    rng: makeRng(seed),
    time: 0, // seconds since this sortie began
    clock: RUN.startTime, // delivery countdown
    score: 0,
    bestCombo: 0,
    combo: 0,
    ringsHit: 0,
    ringsMissed: 0,
    dropsHit: 0,
    parcels: 6,
    fuel: RUN.startFuel,
    hull: RUN.startHull,
    // Aircraft kinematics in valley coordinates: x sideways, y altitude,
    // z distance flown down the valley. vx/vy are sideways/climb rates.
    plane: {
      x: 0,
      y: WORLD.startAltitude,
      z: 0,
      vx: 0,
      vy: 0,
      speed: WORLD.cruiseSpeed,
      bank: 0, // visual roll, radians
      pitch: 0, // visual pitch, radians
      propAngle: 0,
      invulnerable: 0, // seconds of grace after a scrape
    },
    rings: [], // { z, x, y, radius, passed, hit }
    towers: [], // { z, x, height, kind, blink }
    dropZones: [], // { z, x, radius, done }
    fallingParcels: [], // { x, y, z, vz, vy }
    particles: [], // { x, y, z, vx, vy, vz, life, maxLife, size, color }
    clouds: [], // { x, y, z, scale, puff }
    banners: [], // floating score text { text, life, color, big }
    nextRingZ: 260,
    nextTowerZ: 340,
    nextDropZ: 520,
    shake: 0,
    flash: 0, // red vignette flash after damage
    message: '',
    messageLife: 0,
    endReason: '',
    muted: false,
  };
}

export function resetRun(state, seed) {
  const fresh = createState(seed);
  fresh.muted = state.muted;
  Object.assign(state, fresh);
  state.phase = 'flying';
  return state;
}

// Difficulty ramps with distance: rings tighten, towers crowd in, the
// little engine finds a few extra knots at full throttle.
export function difficulty(state) {
  const d = clamp(state.plane.z / 9000, 0, 1);
  return {
    ringGap: lerp(330, 235, d),
    towerGap: lerp(300, 175, d),
    speedCap: lerp(WORLD.maxSpeed, WORLD.maxSpeed + 34, d),
    ringWander: lerp(30, 46, d),
  };
}

export function addBanner(state, text, color = '#ffe9a8', big = false) {
  state.banners.push({ text, color, big, life: big ? 1.9 : 1.35 });
  if (state.banners.length > 4) state.banners.shift();
}

export function addMessage(state, text) {
  state.message = text;
  state.messageLife = 2.6;
}

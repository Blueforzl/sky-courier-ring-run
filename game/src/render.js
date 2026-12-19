// Chase-camera renderer. The valley is drawn with a simple perspective
// projection: every world point (x sideways, y altitude, z down-valley)
// lands on screen through project(), far rows first, so rings, towers,
// drop fields and the aircraft all share one consistent space.

import { WORLD, clamp, lerp } from './state.js';
import { riverX, groundLift } from './world.js';

export function makeView(canvas) {
  const view = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, horizon: 0, focal: 0 };
  resizeView(view);
  return view;
}

export function resizeView(view) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  view.canvas.width = Math.round(view.w * dpr);
  view.canvas.height = Math.round(view.h * dpr);
  view.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.horizon = view.h * 0.44;
  view.focal = view.h * 0.98;
}

// Project a world point. Camera rides behind and a little above the plane,
// following most (not all) of its sideways drift so banking reads on screen.
export function project(view, state, x, y, z) {
  const plane = state.plane;
  const dz = Math.max(1, z - plane.z);
  const scale = view.focal / (dz + 42);
  const camX = plane.x * 0.82;
  const camY = plane.y + 13;
  return {
    x: view.w / 2 + (x - camX) * scale,
    y: view.horizon + (camY - y) * scale + plane.pitch * view.h * 0.1,
    scale,
    dz,
  };
}

function hash(n) {
  let h = Math.imul(n ^ (n >>> 16), 2246822519);
  h ^= h >>> 13;
  return ((h >>> 0) % 10000) / 10000;
}

function fogMix(color, dz) {
  const t = clamp(dz / 880, 0, 1) * 0.52;
  return mixColor(color, [238, 186, 152], t);
}

function mixColor(a, b, t) {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r},${g},${bl})`;
}

export function drawScene(view, state, now) {
  const { ctx } = view;
  ctx.save();
  if (state.shake > 0.01) {
    const s = state.shake * 14;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawSky(view, state, now);
  drawFarMountains(view, state);
  drawTerrain(view, state);
  drawDropZones(view, state, now);
  drawTowers(view, state, now);
  drawRings(view, state, now);
  drawParcels(view, state);
  drawParticles(view, state);
  drawAircraft(view, state, now);
  drawSpeedLines(view, state);
  ctx.restore();
  drawVignette(view, state);
}

function drawSky(view, state, now) {
  const { ctx, w, horizon } = view;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  grad.addColorStop(0, '#1d2a5e');
  grad.addColorStop(0.42, '#4a5aa8');
  grad.addColorStop(0.72, '#c96f8e');
  grad.addColorStop(1, '#ffb877');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, horizon + 2);

  // Fading dawn stars in the upper sky.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = hash(i * 7 + 1) * w;
    const sy = hash(i * 13 + 5) * horizon * 0.5;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.7 + i));
    ctx.globalAlpha = tw * (1 - sy / (horizon * 0.55));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Low sun with a warm halo, drifting slowly against the valley walls.
  const sunX = w * 0.72 - state.plane.x * 1.6;
  const sunY = horizon - view.h * 0.085;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, view.h * 0.34);
  halo.addColorStop(0, 'rgba(255,224,160,0.95)');
  halo.addColorStop(0.18, 'rgba(255,180,110,0.55)');
  halo.addColorStop(1, 'rgba(255,160,100,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - view.h * 0.34, sunY - view.h * 0.34, view.h * 0.68, view.h * 0.68);
  ctx.beginPath();
  ctx.arc(sunX, sunY, view.h * 0.042, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3cf';
  ctx.fill();

  drawClouds(view, state);
}

function drawClouds(view, state) {
  const { ctx } = view;
  const sorted = [...state.clouds].sort((a, b) => b.z - a.z);
  for (const cloud of sorted) {
    const p = project(view, state, cloud.x, cloud.y, cloud.z);
    if (p.x < -260 || p.x > view.w + 260 || p.y > view.horizon + 30) continue;
    const r = Math.min(52, 26 * cloud.scale * p.scale * 0.55);
    if (r < 3 || p.dz < 170 || p.y < 46) continue;
    const warm = clamp(1 - p.dz / 700, 0.25, 1);
    ctx.fillStyle = `rgba(255,${Math.round(214 + warm * 30)},${Math.round(205 + warm * 40)},${0.5 + warm * 0.4})`;
    for (let i = 0; i < cloud.puff; i++) {
      const ox = (i - (cloud.puff - 1) / 2) * r * 0.85;
      const oy = Math.sin(i * 2.1 + cloud.z) * r * 0.16;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r * (1 - Math.abs(i - 1) * 0.14), r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(120,90,140,0.20)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.3, r * 1.7, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFarMountains(view, state) {
  const { ctx, w, horizon } = view;
  const drift = -state.plane.x * 2.2;
  // Two silhouette ridges with snow-dusted peaks, parallaxing at two rates.
  ridge(ctx, w, horizon, drift * 0.4, view.h * 0.13, '#6a6fae', 11);
  ridge(ctx, w, horizon, drift, view.h * 0.08, '#4a548c', 29);
}

function ridge(ctx, w, horizon, drift, height, color, seed) {
  ctx.beginPath();
  ctx.moveTo(-40, horizon + 2);
  const step = w / 30;
  for (let i = 0; i <= 32; i++) {
    const px = -40 + i * step + (drift % step);
    const wave = 0.62 + 0.3 * Math.sin(i * 1.7 + seed) + 0.22 * Math.sin(i * 0.53 + seed * 2);
    const peak = horizon - height * Math.max(0.34, wave);
    ctx.lineTo(px, peak);
  }
  ctx.lineTo(w + 40, horizon + 2);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const FIELD_COLORS = [
  [94, 158, 74], [122, 178, 82], [196, 178, 92], [76, 138, 70],
  [214, 196, 110], [106, 166, 96], [158, 132, 84], [86, 150, 88],
];

function drawTerrain(view, state) {
  const { ctx } = view;
  const planeZ = state.plane.z;
  // Rows of field quads, far to near. Row depth grows with distance so the
  // near ground rushes and the far ground settles into the haze.
  const rows = [];
  let dz = 26;
  while (dz < WORLD.viewDepth) {
    rows.push(dz);
    dz += 14 + dz * 0.055;
  }
  const colStep = 30;
  for (let r = rows.length - 2; r >= 0; r--) {
    const zNear = planeZ + rows[r];
    const zFar = planeZ + rows[r + 1];
    const segNear = Math.floor(zNear / 46);
    for (let cx = -255; cx < 255; cx += colStep) {
      const midX = cx + colStep / 2;
      const river = Math.abs(midX - riverX((zNear + zFar) / 2)) < 12;
      const a = project(view, state, cx, groundLift(cx, zNear), zNear);
      const b = project(view, state, cx + colStep, groundLift(cx + colStep, zNear), zNear);
      const c = project(view, state, cx + colStep, groundLift(cx + colStep, zFar), zFar);
      const d = project(view, state, cx, groundLift(cx, zFar), zFar);
      if (b.x < -60 || a.x > view.w + 60) continue;
      let color;
      if (river) {
        const shine = 0.5 + 0.5 * Math.sin(zNear * 0.05);
        color = [70 + shine * 60, 150 + shine * 50, 205];
      } else {
        const pick = Math.abs(segNear * 3 + Math.floor(cx / colStep) * 7) % FIELD_COLORS.length;
        color = FIELD_COLORS[pick];
        if (Math.abs(midX) > 120) color = [70, 116, 78]; // forested valley walls
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fillStyle = fogMix(color, rows[r]);
      ctx.fill();
    }
    drawTreeLine(view, state, zNear, segNear);
  }
  // Warm haze band where fields meet the mountains.
  const haze = ctx.createLinearGradient(0, view.horizon - 6, 0, view.horizon + view.h * 0.16);
  haze.addColorStop(0, 'rgba(255,196,150,0.26)');
  haze.addColorStop(1, 'rgba(255,196,150,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, view.horizon - 6, view.w, view.h * 0.16 + 6);
}

// Deterministic pine trees dotted along field edges and the valley walls.
function drawTreeLine(view, state, z, seg) {
  const { ctx } = view;
  for (let i = 0; i < 5; i++) {
    const h = hash(seg * 101 + i * 17);
    if (h < 0.42) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (66 + h * 130);
    const base = project(view, state, x, groundLift(x, z), z);
    const treeH = (9 + h * 7) * base.scale;
    if (treeH < 2 || base.x < -30 || base.x > view.w + 30) continue;
    ctx.fillStyle = fogMix([38, 92, 58], base.dz);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y - treeH);
    ctx.lineTo(base.x - treeH * 0.34, base.y);
    ctx.lineTo(base.x + treeH * 0.34, base.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fogMix([74, 52, 36], base.dz);
    ctx.fillRect(base.x - treeH * 0.05, base.y - treeH * 0.14, treeH * 0.1, treeH * 0.14);
  }
}

function drawDropZones(view, state, now) {
  const { ctx } = view;
  const sorted = [...state.dropZones].sort((a, b) => b.z - a.z);
  for (const zone of sorted) {
    const p = project(view, state, zone.x, 0, zone.z);
    const rx = zone.radius * p.scale;
    if (rx < 4 || p.x < -rx || p.x > view.w + rx) continue;
    const ry = rx * 0.3;
    const pulse = zone.done ? 0 : 0.5 + 0.5 * Math.sin(now * 4);
    const rings = [
      [1, zone.done ? 'rgba(120,130,120,0.75)' : 'rgba(224,64,54,0.92)'],
      [0.68, 'rgba(255,248,232,0.95)'],
      [0.4, zone.done ? 'rgba(120,130,120,0.8)' : 'rgba(224,64,54,0.95)'],
      [0.16, 'rgba(255,214,90,0.98)'],
    ];
    for (const [f, fill] of rings) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * f, ry * f, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (!zone.done) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * (1.12 + pulse * 0.12), ry * (1.12 + pulse * 0.12), 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,120,90,${0.35 + pulse * 0.4})`;
      ctx.lineWidth = Math.max(1.5, rx * 0.05);
      ctx.stroke();
      // Marker flag so the target reads from altitude.
      const poleH = 20 * p.scale;
      ctx.strokeStyle = '#f4ead2';
      ctx.lineWidth = Math.max(1, p.scale * 0.5);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - poleH);
      ctx.stroke();
      ctx.fillStyle = '#e04036';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - poleH);
      ctx.lineTo(p.x + 9 * p.scale, p.y - poleH + 3.2 * p.scale);
      ctx.lineTo(p.x, p.y - poleH + 6.4 * p.scale);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawTowers(view, state, now) {
  const sorted = [...state.towers].sort((a, b) => b.z - a.z);
  for (const tower of sorted) drawTower(view, state, tower, now);
}

function drawTower(view, state, tower, now) {
  const { ctx } = view;
  const base = project(view, state, tower.x, groundLift(tower.x, tower.z), tower.z);
  const top = project(view, state, tower.x, tower.height, tower.z);
  const s = base.scale;
  if (s < 0.12 || base.x < -160 || base.x > view.w + 160) return;
  const wHalf = 5.2 * s;
  const stone = fogMix([196, 178, 152], base.dz);
  const dark = fogMix([96, 84, 78], base.dz);

  if (tower.kind === 'barn') {
    const bw = 13 * s;
    const bh = tower.height * 0.42 * s;
    ctx.fillStyle = fogMix([168, 62, 48], base.dz);
    ctx.fillRect(base.x - bw, base.y - bh, bw * 2, bh);
    ctx.fillStyle = fogMix([110, 70, 52], base.dz);
    ctx.beginPath();
    ctx.moveTo(base.x - bw * 1.15, base.y - bh);
    ctx.lineTo(base.x, base.y - bh - 6 * s);
    ctx.lineTo(base.x + bw * 1.15, base.y - bh);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,220,0.85)';
    ctx.lineWidth = Math.max(1, s * 0.5);
    ctx.strokeRect(base.x - bw * 0.34, base.y - bh * 0.72, bw * 0.68, bh * 0.72);
  } else if (tower.kind === 'watertower') {
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(1.2, s * 0.9);
    for (const off of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(base.x + off * wHalf * 1.5, base.y);
      ctx.lineTo(base.x + off * wHalf * 0.8, top.y + 10 * s);
      ctx.stroke();
    }
    ctx.fillStyle = fogMix([128, 160, 178], base.dz);
    ctx.beginPath();
    ctx.ellipse(base.x, top.y + 5 * s, 8.4 * s, 6.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fogMix([84, 104, 124], base.dz);
    ctx.beginPath();
    ctx.moveTo(base.x - 8.4 * s, top.y + 2.4 * s);
    ctx.lineTo(base.x, top.y - 4.6 * s);
    ctx.lineTo(base.x + 8.4 * s, top.y + 2.4 * s);
    ctx.closePath();
    ctx.fill();
  } else if (tower.kind === 'pylon') {
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(1, s * 0.7);
    ctx.beginPath();
    ctx.moveTo(base.x - wHalf * 1.6, base.y);
    ctx.lineTo(base.x - wHalf * 0.4, top.y);
    ctx.lineTo(base.x + wHalf * 0.4, top.y);
    ctx.lineTo(base.x + wHalf * 1.6, base.y);
    ctx.moveTo(base.x - wHalf * 1.25, lerp(base.y, top.y, 0.35));
    ctx.lineTo(base.x + wHalf * 1.25, lerp(base.y, top.y, 0.35));
    ctx.moveTo(base.x - wHalf * 0.85, lerp(base.y, top.y, 0.68));
    ctx.lineTo(base.x + wHalf * 0.85, lerp(base.y, top.y, 0.68));
    ctx.moveTo(base.x - wHalf * 2.6, top.y + 2 * s);
    ctx.lineTo(base.x + wHalf * 2.6, top.y + 2 * s);
    ctx.stroke();
  } else {
    // Windmill: tapered stone tower, cap, and four slow sails.
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.moveTo(base.x - wHalf * 1.35, base.y);
    ctx.lineTo(base.x - wHalf * 0.72, top.y + 6 * s);
    ctx.lineTo(base.x + wHalf * 0.72, top.y + 6 * s);
    ctx.lineTo(base.x + wHalf * 1.35, base.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fogMix([140, 84, 58], base.dz);
    ctx.beginPath();
    ctx.moveTo(base.x - wHalf * 0.95, top.y + 6.4 * s);
    ctx.lineTo(base.x, top.y - 3.4 * s);
    ctx.lineTo(base.x + wHalf * 0.95, top.y + 6.4 * s);
    ctx.closePath();
    ctx.fill();
    const hubY = top.y + 4.4 * s;
    const blade = 13.5 * s;
    const angle = tower.spin + now * 0.9;
    ctx.strokeStyle = fogMix([246, 238, 220], base.dz);
    ctx.lineWidth = Math.max(1.4, s * 1.1);
    for (let i = 0; i < 4; i++) {
      const a = angle + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(base.x, hubY);
      ctx.lineTo(base.x + Math.cos(a) * blade, hubY + Math.sin(a) * blade);
      ctx.stroke();
      ctx.fillStyle = 'rgba(250,244,226,0.9)';
      const tipX = base.x + Math.cos(a) * blade;
      const tipY = hubY + Math.sin(a) * blade;
      ctx.beginPath();
      ctx.ellipse(tipX, tipY, blade * 0.2, blade * 0.1, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(base.x, hubY, Math.max(1.6, s * 1.1), 0, Math.PI * 2);
    ctx.fillStyle = '#7a4a34';
    ctx.fill();
  }

  // Aviation beacon on anything tall enough to matter.
  if (tower.height > 42) {
    const blink = Math.sin(now * 3.4 + tower.blink) > 0.25;
    if (blink) {
      const glow = ctx.createRadialGradient(base.x, top.y - 2 * s, 0, base.x, top.y - 2 * s, 7 * s);
      glow.addColorStop(0, 'rgba(255,70,60,0.95)');
      glow.addColorStop(1, 'rgba(255,70,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(base.x, top.y - 2 * s, 7 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRings(view, state, now) {
  const { ctx } = view;
  const sorted = [...state.rings].sort((a, b) => b.z - a.z);
  const next = state.rings.find((r) => !r.passed);
  for (const ring of sorted) {
    const p = project(view, state, ring.x, ring.y, ring.z);
    const radius = ring.radius * p.scale;
    if (radius < 3 || p.x < -radius * 2 || p.x > view.w + radius * 2) continue;
    const isNext = ring === next;
    const pulse = 0.5 + 0.5 * Math.sin(now * 3.2 + ring.pulse);
    const main = ring.hit ? '#7dffb0' : isNext ? '#ffd84d' : '#4de3ff';
    const glowColor = ring.hit
      ? 'rgba(90,255,160,'
      : isNext
        ? 'rgba(255,205,60,'
        : 'rgba(70,210,255,';

    // Light column to the ground so the gate reads from far off.
    if (isNext && !ring.passed) {
      const ground = project(view, state, ring.x, 0, ring.z);
      const beam = ctx.createLinearGradient(0, p.y, 0, ground.y);
      beam.addColorStop(0, 'rgba(255,216,77,0.30)');
      beam.addColorStop(1, 'rgba(255,216,77,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(p.x - radius * 0.16, p.y, radius * 0.32, ground.y - p.y);
    }

    // Outer glow, bright core, pale inner edge.
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `${glowColor}${0.16 + pulse * 0.14})`;
    ctx.lineWidth = Math.max(3, radius * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = main;
    ctx.lineWidth = Math.max(2.2, radius * 0.11);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 0.94, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1, radius * 0.035);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 0.9, 0, Math.PI * 2);
    ctx.fillStyle = `${glowColor}${isNext ? 0.1 + pulse * 0.06 : 0.05})`;
    ctx.fill();

    // Orbiting guide lights around the rim.
    const lights = 8;
    for (let i = 0; i < lights; i++) {
      const a = now * (isNext ? 1.6 : 0.8) + (i / lights) * Math.PI * 2 + ring.pulse;
      const lx = p.x + Math.cos(a) * radius;
      const ly = p.y + Math.sin(a) * radius;
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1.4, radius * 0.045), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // Chevron pointing through the gate on the next ring.
    if (isNext && radius > 26) {
      const bob = Math.sin(now * 4) * radius * 0.05;
      ctx.fillStyle = 'rgba(255,240,190,0.95)';
      ctx.beginPath();
      ctx.moveTo(p.x - radius * 0.2, p.y - radius * 0.14 + bob);
      ctx.lineTo(p.x + radius * 0.2, p.y - radius * 0.14 + bob);
      ctx.lineTo(p.x, p.y + radius * 0.14 + bob);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawParcels(view, state) {
  const { ctx } = view;
  for (const parcel of state.fallingParcels) {
    const p = project(view, state, parcel.x, parcel.y, parcel.z);
    const s = p.scale;
    if (s < 0.2) continue;
    // Little parachute canopy and strings.
    ctx.fillStyle = '#e8554a';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 7 * s, 6.4 * s, 3 * s, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f6ead2';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 7 * s, 3.2 * s, 3 * s, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,32,28,0.8)';
    ctx.lineWidth = Math.max(0.8, s * 0.35);
    ctx.beginPath();
    ctx.moveTo(p.x - 6 * s, p.y - 7 * s);
    ctx.lineTo(p.x, p.y - 1.6 * s);
    ctx.moveTo(p.x + 6 * s, p.y - 7 * s);
    ctx.lineTo(p.x, p.y - 1.6 * s);
    ctx.stroke();
    ctx.fillStyle = '#b9824e';
    ctx.fillRect(p.x - 2.6 * s, p.y - 1.8 * s, 5.2 * s, 4.2 * s);
    ctx.strokeStyle = '#7a5326';
    ctx.strokeRect(p.x - 2.6 * s, p.y - 1.8 * s, 5.2 * s, 4.2 * s);
  }
}

function drawParticles(view, state) {
  const { ctx } = view;
  for (const particle of state.particles) {
    const p = project(view, state, particle.x, particle.y, particle.z);
    const lifeRatio = particle.life / particle.maxLife;
    const r = particle.size * p.scale * (1.6 - lifeRatio);
    if (r < 0.6 || p.x < -40 || p.x > view.w + 40) continue;
    ctx.globalAlpha = clamp(lifeRatio, 0, 1) * 0.85;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The mail plane from behind: cream wings with red tips, a striped fuselage,
// bubble canopy with the pilot inside, spinning prop and a slung parcel.
function drawAircraft(view, state, now) {
  const { ctx } = view;
  const plane = state.plane;
  const p = project(view, state, plane.x, plane.y, plane.z + 55);
  const cx = p.x;
  const cy = p.y + Math.sin(now * 2.1) * 2.2;
  const unit = view.h / 800; // design unit so the plane scales with the window
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank);
  ctx.scale(unit, unit);

  // Soft shadow far below is drawn in world space by the terrain pass feel:
  // here a faint ellipse grounds the aircraft against the fields.
  ctx.fillStyle = 'rgba(30,40,30,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 150 - plane.y * 0.7, 120, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  const cream = '#f7ecd4';
  const creamShade = '#e3d2ac';
  const red = '#d63c32';
  const redDark = '#a82620';
  const ink = '#2c2a33';

  // Tailplane and fin first, behind the fuselage.
  ctx.fillStyle = creamShade;
  ctx.beginPath();
  ctx.moveTo(-72, 26);
  ctx.lineTo(-16, 14);
  ctx.lineTo(16, 14);
  ctx.lineTo(72, 26);
  ctx.lineTo(64, 38);
  ctx.lineTo(-64, 38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-8, 18);
  ctx.lineTo(0, -34);
  ctx.lineTo(10, 18);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1, -8, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9a8';
  ctx.fill();
  ctx.fillStyle = redDark;
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✉', 1, -4.5);

  // Main wing: broad, slightly swept, red tips and aileron lines.
  const wing = ctx.createLinearGradient(0, -16, 0, 26);
  wing.addColorStop(0, '#fff6df');
  wing.addColorStop(1, creamShade);
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-196, 2);
  ctx.lineTo(-52, -14);
  ctx.lineTo(52, -14);
  ctx.lineTo(196, 2);
  ctx.lineTo(188, 22);
  ctx.lineTo(48, 12);
  ctx.lineTo(-48, 12);
  ctx.lineTo(-188, 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,96,60,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.moveTo(side * 196, 2);
    ctx.lineTo(side * 158, -4);
    ctx.lineTo(side * 154, 16);
    ctx.lineTo(side * 188, 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,96,60,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(side * 152, 15);
    ctx.lineTo(side * 66, 6);
    ctx.moveTo(side * 110, -8);
    ctx.lineTo(side * 106, 11);
    ctx.stroke();
    // Roundel on each wing.
    ctx.beginPath();
    ctx.arc(side * 118, 2, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#2e5aa8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 118, 2, 8.4, 0, Math.PI * 2);
    ctx.fillStyle = '#f7ecd4';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 118, 2, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = red;
    ctx.fill();
  }

  // Wing struts down to the gear.
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 96, 12);
    ctx.lineTo(side * 34, 52);
    ctx.stroke();
  }

  // Fuselage: tapered body with a red cheatline, seen from the tail.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, creamShade);
  body.addColorStop(0.5, '#fff8e6');
  body.addColorStop(1, creamShade);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.bezierCurveTo(30, -54, 38, -22, 34, 16);
  ctx.bezierCurveTo(30, 44, 16, 58, 0, 58);
  ctx.bezierCurveTo(-16, 58, -30, 44, -34, 16);
  ctx.bezierCurveTo(-38, -22, -30, -54, 0, -58);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,96,60,0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-33, 8);
  ctx.quadraticCurveTo(0, 20, 33, 8);
  ctx.lineTo(31, 22);
  ctx.quadraticCurveTo(0, 34, -31, 22);
  ctx.closePath();
  ctx.fill();

  // Bubble canopy with pilot silhouette and a glass highlight.
  const glass = ctx.createLinearGradient(-20, -56, 20, -18);
  glass.addColorStop(0, 'rgba(190,230,255,0.95)');
  glass.addColorStop(0.55, 'rgba(90,150,205,0.92)');
  glass.addColorStop(1, 'rgba(46,84,140,0.95)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -34, 21, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2c22';
  ctx.beginPath();
  ctx.arc(0, -30, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a5a34'; // leather helmet
  ctx.beginPath();
  ctx.arc(0, -33, 8.8, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-8, -46, 5.5, 10, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -34, 21, 24, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Engine cowling ring and the propeller disc ahead of the nose.
  ctx.fillStyle = redDark;
  ctx.beginPath();
  ctx.ellipse(0, -56, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(240,240,235,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, -62, 47, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,250,245,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.translate(0, -62);
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = 'rgba(52,44,40,0.8)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 24, 0, 24, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath();
    ctx.ellipse(side * 44, 0, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(52,44,40,0.8)';
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, -62, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c14e';
  ctx.fill();

  // Fixed landing gear with spatted wheels.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(side * 16, 44);
    ctx.lineTo(side * 38, 72);
    ctx.stroke();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(side * 40, 76, 11, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(side * 40, 84, 8, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8d8d8';
    ctx.beginPath();
    ctx.arc(side * 40, 84, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Parcel slung under the belly while any remain aboard.
  if (state.parcels > 0) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, 52);
    ctx.lineTo(-9, 62);
    ctx.moveTo(9, 52);
    ctx.lineTo(9, 62);
    ctx.stroke();
    ctx.fillStyle = '#b9824e';
    ctx.fillRect(-14, 62, 28, 20);
    ctx.strokeStyle = '#7a5326';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-14, 62, 28, 20);
    ctx.beginPath();
    ctx.moveTo(-14, 72);
    ctx.lineTo(14, 72);
    ctx.moveTo(0, 62);
    ctx.lineTo(0, 82);
    ctx.stroke();
  }

  // Wingtip navigation lights: red left, green right, white strobe.
  const strobe = Math.sin(now * 6) > 0.86;
  for (const [x, color] of [[-193, '#ff4a3d'], [193, '#3dff7a']]) {
    const glow = ctx.createRadialGradient(x, 10, 0, x, 10, 17);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, 10, 17, 0, Math.PI * 2);
    ctx.fill();
  }
  if (strobe) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(0, 40, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSpeedLines(view, state) {
  const { ctx, w, h } = view;
  const ratio = clamp((state.plane.speed - 150) / 70, 0, 1);
  if (ratio <= 0 || state.phase !== 'flying') return;
  ctx.strokeStyle = `rgba(255,255,255,${0.1 + ratio * 0.22})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const a = hash(i * 41 + Math.floor(state.time * 9)) * Math.PI * 2;
    const r0 = Math.min(w, h) * (0.42 + hash(i * 7) * 0.2);
    const len = 26 + ratio * 60 * hash(i * 13);
    const cx = w / 2 + Math.cos(a) * r0;
    const cy = h / 2 + Math.sin(a) * r0 * 0.72;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len * 0.72);
    ctx.stroke();
  }
}

function drawVignette(view, state) {
  const { ctx, w, h } = view;
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  grad.addColorStop(0, 'rgba(10,10,30,0)');
  grad.addColorStop(1, 'rgba(10,10,30,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  if (state.flash > 0.01) {
    ctx.fillStyle = `rgba(220,40,30,${state.flash * 0.3})`;
    ctx.fillRect(0, 0, w, h);
  }
  if (state.fuel < 22 && state.phase === 'flying') {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 5);
    ctx.strokeStyle = `rgba(255,170,40,${0.25 + pulse * 0.4})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }
}

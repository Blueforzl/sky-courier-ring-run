// Instrument panel and screens. Everything the pilot needs is big and lit:
// altitude, speed and heading gauges, score, delivery clock, fuel, hull,
// and a guidance arrow to the next ring.

import { WORLD, clamp } from './state.js';
import { nextRing, nextDropZone } from './world.js';

const PANEL = 'rgba(14,20,38,0.72)';
const PANEL_EDGE = 'rgba(255,214,130,0.55)';
const AMBER = '#ffd84d';
const CYAN = '#6ee7ff';
const PAPER = '#fff6df';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, color = 'rgba(255,240,210,0.78)', align = 'left') {
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function value(ctx, text, x, y, size = 34, color = PAPER, align = 'left') {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function headingDegrees(state) {
  const drift = state.plane.vx * 0.9;
  return ((Math.round(24 + drift) % 360) + 360) % 360;
}

export function drawHud(view, state, now) {
  const { ctx, w, h } = view;
  const plane = state.plane;
  const u = clamp(h / 800, 0.72, 1.15);

  // Top-left: score block.
  panel(ctx, 18, 16, 252 * u, 104 * u);
  label(ctx, 'SCORE', 36, 16 + 30 * u, 14 * u);
  value(ctx, String(state.score).padStart(6, '0'), 34, 16 + 68 * u, 38 * u, AMBER);
  label(ctx, `RINGS ${state.ringsHit}  ·  DROPS ${state.dropsHit}`, 36, 16 + 96 * u, 15 * u, CYAN);
  if (state.combo >= 2) {
    value(ctx, `COMBO ×${state.combo}`, 252 * u, 16 + 34 * u, 20 * u, '#7dffb0', 'right');
  }

  // Top-centre: delivery clock and fuel.
  const clockW = 300 * u;
  panel(ctx, w / 2 - clockW / 2, 16, clockW, 104 * u);
  const clock = Math.max(0, state.clock);
  const clockText = `${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, '0')}`;
  label(ctx, 'DELIVERY TIME', w / 2, 16 + 28 * u, 14 * u, 'rgba(255,240,210,0.78)', 'center');
  const urgent = clock < 15 && Math.sin(now * 6) > 0;
  value(ctx, clockText, w / 2, 16 + 66 * u, 42 * u, urgent ? '#ff6a5e' : PAPER, 'center');
  drawBar(ctx, w / 2 - 118 * u, 16 + 80 * u, 236 * u, 13 * u, state.fuel / 100,
    state.fuel < 22 ? '#ff8a3d' : '#ffb84d', 'FUEL');

  // Top-right: next ring guidance.
  const ring = nextRing(state);
  panel(ctx, w - 18 - 252 * u, 16, 252 * u, 104 * u);
  label(ctx, 'NEXT RING', w - 36, 16 + 30 * u, 14 * u, 'rgba(255,240,210,0.78)', 'right');
  if (ring) {
    const dist = Math.max(0, Math.round(ring.z - plane.z));
    value(ctx, `${dist} m`, w - 34, 16 + 68 * u, 38 * u, AMBER, 'right');
    const dx = ring.x - plane.x;
    const dy = ring.y - plane.y;
    drawGuideArrow(ctx, w - 18 - 252 * u + 44 * u, 16 + 56 * u, 26 * u, dx, dy, now);
    const hint = Math.abs(dx) < 7 && Math.abs(dy) < 7 ? 'ON LINE!' : dx < -7 ? '◀ BANK LEFT' : dx > 7 ? 'BANK RIGHT ▶' : dy > 7 ? '▲ CLIMB' : '▼ DESCEND';
    label(ctx, hint, w - 36, 16 + 96 * u, 15 * u, hint === 'ON LINE!' ? '#7dffb0' : CYAN, 'right');
  } else {
    value(ctx, '— m', w - 34, 16 + 68 * u, 38 * u, AMBER, 'right');
  }

  // Bottom-left: round ALT and SPD gauges, lit like real instruments.
  drawGauge(ctx, 96 * u, h - 104 * u, 76 * u, {
    title: 'ALT',
    unit: 'ft',
    reading: Math.round(plane.y * 32.8),
    ratio: plane.y / WORLD.maxAltitude,
    color: CYAN,
  });
  drawGauge(ctx, 268 * u, h - 104 * u, 76 * u, {
    title: 'SPD',
    unit: 'kt',
    reading: Math.round(plane.speed),
    ratio: (plane.speed - WORLD.minSpeed) / (WORLD.maxSpeed + 34 - WORLD.minSpeed),
    color: AMBER,
  });

  // Bottom-right: heading tape, hull, parcels.
  const boxW = 320 * u;
  const boxX = w - 18 - boxW;
  const boxY = h - 16 - 150 * u;
  panel(ctx, boxX, boxY, boxW, 150 * u);
  label(ctx, 'HDG', boxX + 18 * u, boxY + 30 * u, 14 * u);
  value(ctx, `${String(headingDegrees(state)).padStart(3, '0')}°`, boxX + boxW - 18 * u, boxY + 38 * u, 34 * u, PAPER, 'right');
  drawCompassTape(ctx, boxX + 18 * u, boxY + 50 * u, boxW - 36 * u, 26 * u, headingDegrees(state));
  drawBar(ctx, boxX + 18 * u, boxY + 92 * u, boxW - 36 * u, 14 * u, state.hull / 100,
    state.hull < 35 ? '#ff6a5e' : '#7dffb0', 'HULL');
  label(ctx, `PARCELS ×${state.parcels}`, boxX + 18 * u, boxY + 136 * u, 16 * u, CYAN);
  const zone = nextDropZone(state);
  if (zone && state.parcels > 0) {
    const dist = Math.max(0, Math.round(zone.z - plane.z));
    label(ctx, `DROP ${dist} m · SPACE`, boxX + boxW - 18 * u, boxY + 136 * u, 15 * u, AMBER, 'right');
  }

  // Centre reticle: where the nose is pointing, ring alignment aid.
  ctx.strokeStyle = 'rgba(255,246,223,0.65)';
  ctx.lineWidth = 2;
  const rx = w / 2;
  const ry = h * 0.44;
  ctx.beginPath();
  ctx.arc(rx, ry, 17 * u, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx - 30 * u, ry);
  ctx.lineTo(rx - 20 * u, ry);
  ctx.moveTo(rx + 20 * u, ry);
  ctx.lineTo(rx + 30 * u, ry);
  ctx.moveTo(rx, ry - 30 * u);
  ctx.lineTo(rx, ry - 20 * u);
  ctx.stroke();

  drawBanners(view, state);
  if (state.messageLife > 0) {
    ctx.globalAlpha = clamp(state.messageLife, 0, 1);
    value(ctx, state.message, w / 2, h * 0.24, 30 * u, PAPER, 'center');
    ctx.globalAlpha = 1;
  }
  if (state.muted) label(ctx, 'MUTED (M)', w - 24, h - 178 * u, 13 * u, 'rgba(255,240,210,0.6)', 'right');
}

function drawBar(ctx, x, y, w, h, ratio, color, text) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  const fillW = Math.max(0, clamp(ratio, 0, 1)) * w;
  if (fillW > 2) {
    ctx.beginPath();
    ctx.roundRect(x, y, fillW, h, h / 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.font = `800 ${Math.round(h * 0.92)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,16,8,0.85)';
  ctx.fillText(text, x + w / 2, y + h * 0.82);
}

function drawGauge(ctx, cx, cy, r, gauge) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,16,32,0.82)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Tick ring from -225° to 45°.
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = r * (i % 5 === 0 ? 0.78 : 0.86);
    ctx.strokeStyle = i >= 9 ? '#ff6a5e' : 'rgba(255,240,210,0.75)';
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const needleA = Math.PI * 0.75 + clamp(gauge.ratio, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = gauge.color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleA) * r * 0.16, cy - Math.sin(needleA) * r * 0.16);
  ctx.lineTo(cx + Math.cos(needleA) * r * 0.8, cy + Math.sin(needleA) * r * 0.8);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = PAPER;
  ctx.fill();
  label(ctx, gauge.title, cx, cy - r * 0.42, r * 0.3, 'rgba(255,240,210,0.85)', 'center');
  value(ctx, String(gauge.reading), cx, cy + r * 0.62, r * 0.44, gauge.color, 'center');
  label(ctx, gauge.unit, cx, cy + r * 0.86, r * 0.26, 'rgba(255,240,210,0.7)', 'center');
}

function drawCompassTape(ctx, x, y, w, h, heading) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fill();
  ctx.clip();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  const firstTick = Math.ceil((heading - 60) / 15) * 15;
  for (let tick = firstTick; tick <= heading + 60; tick += 15) {
    const deg = tick - heading;
    const shown = ((tick % 360) + 360) % 360;
    const px = x + w / 2 + (deg / 60) * (w / 2);
    ctx.strokeStyle = 'rgba(255,240,210,0.8)';
    ctx.lineWidth = deg % 45 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + h - 4);
    ctx.lineTo(px, y + h - (deg % 45 === 0 ? 12 : 8));
    ctx.stroke();
    if (names[shown]) {
      ctx.font = `800 ${Math.round(h * 0.62)}px system-ui, sans-serif`;
      ctx.fillStyle = shown === 0 ? '#ff8a7a' : PAPER;
      ctx.fillText(names[shown], px, y + h * 0.62);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(x + w / 2 - 7, y - 2);
  ctx.lineTo(x + w / 2 + 7, y - 2);
  ctx.lineTo(x + w / 2, y + 8);
  ctx.closePath();
  ctx.fill();
}

function drawGuideArrow(ctx, cx, cy, r, dx, dy, now) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,216,77,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const angle = Math.atan2(-dy, dx);
  const mag = clamp(Math.hypot(dx, dy) / 42, 0.18, 1);
  const bob = 1 + Math.sin(now * 5) * 0.08;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(mag * bob, mag * bob);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(r * 0.78, 0);
  ctx.lineTo(-r * 0.45, -r * 0.42);
  ctx.lineTo(-r * 0.18, 0);
  ctx.lineTo(-r * 0.45, r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBanners(view, state) {
  const { ctx, w, h } = view;
  state.banners.forEach((banner, i) => {
    const alpha = clamp(banner.life / 0.5, 0, 1);
    const rise = (1.35 - Math.min(banner.life, 1.35)) * 34;
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${banner.big ? 54 : 36}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(20,16,40,0.75)';
    const y = h * 0.34 - rise - i * 46;
    ctx.strokeText(banner.text, w / 2, y);
    ctx.fillStyle = banner.color;
    ctx.fillText(banner.text, w / 2, y);
    ctx.globalAlpha = 1;
  });
}

export function drawTitle(view, state, best, now) {
  const { ctx, w, h } = view;
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(12,16,44,0.42)');
  shade.addColorStop(0.55, 'rgba(12,16,44,0.08)');
  shade.addColorStop(1, 'rgba(12,16,44,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  const u = clamp(h / 800, 0.72, 1.15);

  ctx.textAlign = 'center';
  ctx.font = `900 ${Math.round(96 * u)}px system-ui, sans-serif`;
  ctx.lineWidth = 12 * u;
  ctx.strokeStyle = 'rgba(24,18,52,0.85)';
  ctx.strokeText('SKY COURIER', w / 2, h * 0.24);
  const titleGrad = ctx.createLinearGradient(0, h * 0.14, 0, h * 0.26);
  titleGrad.addColorStop(0, '#fff6df');
  titleGrad.addColorStop(1, '#ffb84d');
  ctx.fillStyle = titleGrad;
  ctx.fillText('SKY COURIER', w / 2, h * 0.24);
  ctx.font = `900 ${Math.round(58 * u)}px system-ui, sans-serif`;
  ctx.lineWidth = 9 * u;
  ctx.strokeText('R I N G   R U N', w / 2, h * 0.24 + 66 * u);
  ctx.fillStyle = CYAN;
  ctx.fillText('R I N G   R U N', w / 2, h * 0.24 + 66 * u);
  value(ctx, 'Thread the dawn rings. Drop the parcels. Beat the clock.', w / 2, h * 0.24 + 112 * u, 24 * u, PAPER, 'center');

  const boxW = Math.min(760 * u, w - 60);
  const boxX = w / 2 - boxW / 2;
  const boxY = h * 0.56;
  panel(ctx, boxX, boxY, boxW, 196 * u, 18);
  const lines = [
    ['◀ ▶ / A D / mouse', 'bank and turn'],
    ['▲ ▼ / W', 'climb and descend'],
    ['SHIFT / CTRL', 'throttle up / ease off'],
    ['SPACE', 'drop a parcel on the red target field'],
    ['P pause · M mute', 'rings give +4s and fuel'],
  ];
  lines.forEach(([keys, what], i) => {
    const y = boxY + (40 + i * 34) * u;
    value(ctx, keys, boxX + boxW * 0.46, y, 21 * u, AMBER, 'right');
    label(ctx, what, boxX + boxW * 0.5, y, 20 * u, PAPER, 'left');
  });

  const pulse = 0.72 + 0.28 * Math.sin(now * 3.4);
  ctx.globalAlpha = pulse;
  value(ctx, '▶  PRESS ENTER OR CLICK TO FLY', w / 2, boxY + 196 * u + 58 * u, 32 * u, '#7dffb0', 'center');
  ctx.globalAlpha = 1;
  if (best > 0) label(ctx, `BEST SORTIE  ${best}`, w / 2, boxY + 196 * u + 92 * u, 18 * u, 'rgba(255,240,210,0.85)', 'center');
  void state;
}

export function drawEnd(view, state, best) {
  const { ctx, w, h } = view;
  ctx.fillStyle = 'rgba(10,14,36,0.58)';
  ctx.fillRect(0, 0, w, h);
  const u = clamp(h / 800, 0.72, 1.15);
  const boxW = Math.min(620 * u, w - 60);
  const boxH = 470 * u;
  const boxX = w / 2 - boxW / 2;
  const boxY = h / 2 - boxH / 2;
  panel(ctx, boxX, boxY, boxW, boxH, 20);
  value(ctx, 'SORTIE COMPLETE', w / 2, boxY + 72 * u, 46 * u, AMBER, 'center');
  label(ctx, state.endReason || 'The valley thanks you, courier.', w / 2, boxY + 112 * u, 20 * u, PAPER, 'center');
  value(ctx, String(state.score), w / 2, boxY + 190 * u, 76 * u, PAPER, 'center');
  label(ctx, 'FINAL SCORE', w / 2, boxY + 222 * u, 15 * u, 'rgba(255,240,210,0.75)', 'center');
  const rows = [
    ['Rings threaded', `${state.ringsHit}  (missed ${state.ringsMissed})`],
    ['Parcels delivered', `${state.dropsHit}`],
    ['Best combo', `×${state.bestCombo}`],
    ['Distance flown', `${(state.plane.z / 1000).toFixed(1)} km`],
    ['Best sortie', `${Math.max(best, state.score)}`],
  ];
  rows.forEach(([name, val], i) => {
    const y = boxY + (268 + i * 36) * u;
    label(ctx, name, boxX + 64 * u, y, 20 * u, 'rgba(255,240,210,0.85)', 'left');
    value(ctx, val, boxX + boxW - 64 * u, y, 22 * u, CYAN, 'right');
  });
  value(ctx, 'PRESS R OR CLICK TO FLY AGAIN', w / 2, boxY + boxH - 30 * u, 24 * u, '#7dffb0', 'center');
}

export function drawPaused(view) {
  const { ctx, w, h } = view;
  ctx.fillStyle = 'rgba(10,14,36,0.45)';
  ctx.fillRect(0, 0, w, h);
  value(ctx, 'PAUSED', w / 2, h / 2 - 10, 56, AMBER, 'center');
  label(ctx, 'P to resume · R to restart', w / 2, h / 2 + 34, 22, PAPER, 'center');
}

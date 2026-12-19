// Keyboard and mouse control. Arrows/WASD bank and climb, Shift opens the
// throttle, Ctrl or S closes it, Space drops a parcel, P pauses, M mutes.
// Moving the mouse also steers: the plane leans toward the pointer.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 0.5, // normalised pointer position, 0..1
    mouseY: 0.5,
    mouseActive: false,
    dropQueued: false,
  };

  const GAME_KEYS = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'ShiftLeft', 'ShiftRight',
    'ControlLeft', 'ControlRight',
  ]);

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') input.dropQueued = true;
    hooks.onKey(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) / rect.width;
    input.mouseY = (event.clientY - rect.top) / rect.height;
    input.mouseActive = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    hooks.onPointer(event);
  });
  canvas.addEventListener('pointerleave', () => {
    input.mouseActive = false;
  });

  return input;
}

// Resolve raw keys + pointer into flight intents in the range -1..1.
export function readControls(input, plane) {
  const k = input.keys;
  let bank = 0;
  let climb = 0;
  let throttle = 0;
  if (k.has('ArrowLeft') || k.has('KeyA')) bank -= 1;
  if (k.has('ArrowRight') || k.has('KeyD')) bank += 1;
  if (k.has('ArrowUp') || k.has('KeyW')) climb += 1;
  if (k.has('ArrowDown')) climb -= 1;
  if (k.has('ShiftLeft') || k.has('ShiftRight')) throttle += 1;
  if (k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyS')) throttle -= 1;

  // Pointer steering blends in only when no bank/climb key is held, so the
  // keyboard always wins an argument.
  if (input.mouseActive && bank === 0) {
    const targetX = (input.mouseX - 0.5) * 110;
    bank = clampUnit((targetX - plane.x) / 34);
  }
  if (input.mouseActive && climb === 0) {
    const targetY = 96 - input.mouseY * 84;
    climb = clampUnit((targetY - plane.y) / 30);
  }
  return { bank, climb, throttle };
}

function clampUnit(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

// Keyboard + mouse input. Keys: arrows/WASD to drive, Space to drift,
// Enter to start, P/Esc to pause. Mouse: on-screen pedals (gas, brake,
// steer left/right) drawn by the renderer; the renderer hands this module
// their screen rectangles each frame.
export function createInput() {
  return {
    keys: new Set(),
    throttle: 0,
    brake: 0,
    steer: 0,
    drift: false,
    pointer: { x: 0, y: 0, down: false },
    pedals: null, // { gas, brake, left, right } rects in screen pixels
    pressedEnter: false,
    pressedPause: false,
  };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  Enter: 'enter',
  KeyP: 'pause', Escape: 'pause',
};

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    const k = KEYMAP[e.code];
    if (!k) return;
    if (k === 'enter') input.pressedEnter = true;
    if (k === 'pause') input.pressedPause = true;
    if (['up', 'down', 'left', 'right', 'drift'].includes(k)) e.preventDefault();
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    const k = KEYMAP[e.code];
    if (k) input.keys.delete(k);
  });
  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect();
    input.pointer.x = e.clientX - r.left;
    input.pointer.y = e.clientY - r.top;
  };
  canvas.addEventListener('pointerdown', (e) => {
    setPointer(e);
    input.pointer.down = true;
  });
  window.addEventListener('pointermove', (e) => {
    if (input.pointer.down) setPointer(e);
  });
  window.addEventListener('pointerup', () => {
    input.pointer.down = false;
  });
}

function hit(rect, x, y) {
  return !!rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

// Read the current frame's input into throttle/brake/steer/drift (0..1, -1..1).
export function pollInput(input) {
  const k = input.keys;
  let throttle = k.has('up') ? 1 : 0;
  let brake = k.has('down') ? 1 : 0;
  let steer = (k.has('left') ? -1 : 0) + (k.has('right') ? 1 : 0);
  if (input.pointer.down && input.pedals) {
    const p = input.pointer;
    if (hit(input.pedals.gas, p.x, p.y)) throttle = 1;
    if (hit(input.pedals.brake, p.x, p.y)) brake = 1;
    if (hit(input.pedals.left, p.x, p.y)) steer -= 1;
    if (hit(input.pedals.right, p.x, p.y)) steer += 1;
  }
  input.throttle = throttle;
  input.brake = brake;
  input.steer = Math.max(-1, Math.min(1, steer));
  input.drift = k.has('drift');
}

export function consumeEnter(input) {
  const v = input.pressedEnter || (input.pointer.down && input._clickedStart);
  input.pressedEnter = false;
  return v;
}

export function consumePause(input) {
  const v = input.pressedPause;
  input.pressedPause = false;
  return v;
}

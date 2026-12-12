// Keyboard and mouse, translated into game intents. Held keys drive movement;
// one-shot presses (chalk, compass, pause) queue up for the main loop to
// consume once. Mouse positions arrive in logical canvas coordinates.

import { VIEW } from './config.js';

const held = new Set();
const pressedQueue = [];
let mouse = { x: 0, y: 0, down: false, clicked: null, wheel: 0 };

const MOVE_KEYS = {
  arrowup: 'up', w: 'up',
  arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left',
  arrowright: 'right', d: 'right',
};

export function attachInput(canvas, onFirstGesture) {
  window.addEventListener('keydown', (event) => {
    onFirstGesture();
    const key = event.key.toLowerCase();
    if (MOVE_KEYS[key] || key === ' ') event.preventDefault();
    if (!event.repeat) pressedQueue.push(key);
    held.add(key);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => held.clear());

  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const point = toLogical(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    onFirstGesture();
    const point = toLogical(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.down = true;
    mouse.clicked = point;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    mouse.wheel += Math.sign(event.deltaY);
  }, { passive: false });
}

export function movementVector() {
  let x = 0;
  let y = 0;
  for (const key of held) {
    const dir = MOVE_KEYS[key];
    if (dir === 'up') y -= 1;
    else if (dir === 'down') y += 1;
    else if (dir === 'left') x -= 1;
    else if (dir === 'right') x += 1;
  }
  const length = Math.hypot(x, y);
  if (length === 0) return { x: 0, y: 0, active: false };
  return { x: x / length, y: y / length, active: true };
}

export function sprintHeld() {
  return held.has('shift');
}

export function consumePresses() {
  const presses = pressedQueue.slice();
  pressedQueue.length = 0;
  return presses;
}

export function consumeClick() {
  const click = mouse.clicked;
  mouse.clicked = null;
  return click;
}

export function consumeWheel() {
  const wheel = mouse.wheel;
  mouse.wheel = 0;
  return wheel;
}

export function mousePosition() {
  return mouse;
}

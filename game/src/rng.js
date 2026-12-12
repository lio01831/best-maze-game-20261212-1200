// Deterministic randomness: every maze, decoration and particle in Lanterndeep
// comes from a seeded generator, so a level is the same maze on every visit
// and its par time means something.

export function makeRng(seed) {
  // mulberry32: small, fast, good enough distribution for maze carving.
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngInt(rng, exclusiveMax) {
  return Math.floor(rng() * exclusiveMax);
}

export function rngRange(rng, min, max) {
  return min + rng() * (max - min);
}

export function shuffleInPlace(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rngInt(rng, i + 1);
    const held = list[i];
    list[i] = list[j];
    list[j] = held;
  }
  return list;
}

// A stable 0..1 hash of a cell coordinate, for stone variation and moss that
// must not shimmer between frames.
export function cellHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const tenths = Math.floor((seconds - whole) * 10);
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}.${tenths}`;
}

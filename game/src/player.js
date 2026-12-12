// The explorer: smooth acceleration-based movement with wall sliding, so
// corridors feel responsive and a dead end is felt in the hands, not just
// seen. Collision is circle-against-wall-segment with positional push-out.

import { PLAYER } from './config.js';
import { WALL, cellIndex, gateAt, inBounds } from './maze.js';
import { clamp } from './rng.js';

export function makePlayer(start) {
  return {
    x: start.x + 0.5,
    y: start.y + 0.5,
    vx: 0,
    vy: 0,
    facing: 1,
    bobPhase: 0,
    stamina: PLAYER.staminaMax,
    cellX: start.x,
    cellY: start.y,
    steps: 0,
    distance: 0,
    strideAccumulator: 0,
    bumpCooldown: 0,
  };
}

export function updatePlayer(player, maze, input, sprinting, dt) {
  const events = { bumpStrength: 0, enteredCell: false, footstep: false, sprinting: false };
  const wantSprint = sprinting && input.active && player.stamina > 1;
  const topSpeed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  events.sprinting = wantSprint && Math.hypot(player.vx, player.vy) > PLAYER.walkSpeed * 0.8;
  if (wantSprint) {
    player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }

  if (input.active) {
    player.vx += input.x * PLAYER.acceleration * dt;
    player.vy += input.y * PLAYER.acceleration * dt;
    if (input.x !== 0) player.facing = input.x > 0 ? 1 : -1;
  } else {
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > 0) {
      const drop = Math.min(speed, PLAYER.friction * dt);
      player.vx -= (player.vx / speed) * drop;
      player.vy -= (player.vy / speed) * drop;
    }
  }
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > topSpeed) {
    player.vx = (player.vx / speed) * topSpeed;
    player.vy = (player.vy / speed) * topSpeed;
  }

  // Sub-step so a sprint can never tunnel through a wall at low frame rates.
  const subSteps = Math.max(1, Math.ceil((speed * dt) / 0.12));
  const stepDt = dt / subSteps;
  for (let i = 0; i < subSteps; i++) {
    player.x += player.vx * stepDt;
    player.y += player.vy * stepDt;
    const impact = resolveCollisions(player, maze);
    if (impact > events.bumpStrength) events.bumpStrength = impact;
  }

  const moved = speed * dt;
  player.distance += moved;
  player.strideAccumulator += moved;
  if (player.strideAccumulator > 0.62 && speed > 0.6) {
    player.strideAccumulator = 0;
    events.footstep = true;
  }
  player.bobPhase += moved * 5.2;

  const cellX = Math.floor(player.x);
  const cellY = Math.floor(player.y);
  if (cellX !== player.cellX || cellY !== player.cellY) {
    player.cellX = cellX;
    player.cellY = cellY;
    player.steps += 1;
    events.enteredCell = true;
  }
  player.bumpCooldown = Math.max(0, player.bumpCooldown - dt);
  return events;
}

function resolveCollisions(player, maze) {
  let strongestImpact = 0;
  const cx = Math.floor(player.x);
  const cy = Math.floor(player.y);
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (!inBounds(maze, x, y)) continue;
      const walls = maze.walls[cellIndex(maze, x, y)];
      // North and west walls of every nearby cell cover each shared wall
      // once; the far boundary is added by the rim cells themselves.
      if (walls & WALL.N) strongestImpact = Math.max(strongestImpact, pushFromSegment(player, x, y, x + 1, y));
      if (walls & WALL.W) strongestImpact = Math.max(strongestImpact, pushFromSegment(player, x, y, x, y + 1));
      if (x === maze.cols - 1 && (walls & WALL.E)) {
        strongestImpact = Math.max(strongestImpact, pushFromSegment(player, x + 1, y, x + 1, y + 1));
      }
      if (y === maze.rows - 1 && (walls & WALL.S)) {
        strongestImpact = Math.max(strongestImpact, pushFromSegment(player, x, y + 1, x + 1, y + 1));
      }
      const gate = gateAt(maze, x, y);
      if (gate && !gate.open) {
        strongestImpact = Math.max(strongestImpact, pushFromBox(player, x, y, x + 1, y + 1));
      }
    }
  }
  player.x = clamp(player.x, PLAYER.radius, maze.cols - PLAYER.radius);
  player.y = clamp(player.y, PLAYER.radius, maze.rows - PLAYER.radius);
  return strongestImpact;
}

function pushFromSegment(player, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lengthSq = abx * abx + aby * aby;
  const t = clamp(((player.x - ax) * abx + (player.y - ay) * aby) / lengthSq, 0, 1);
  const nearX = ax + abx * t;
  const nearY = ay + aby * t;
  let dx = player.x - nearX;
  let dy = player.y - nearY;
  const dist = Math.hypot(dx, dy);
  if (dist >= PLAYER.radius) return 0;
  if (dist < 0.0001) {
    dx = -aby;
    dy = abx;
  } else {
    dx /= dist;
    dy /= dist;
  }
  const impactSpeed = -(player.vx * dx + player.vy * dy);
  player.x = nearX + dx * PLAYER.radius;
  player.y = nearY + dy * PLAYER.radius;
  if (impactSpeed > 0) {
    player.vx += dx * impactSpeed;
    player.vy += dy * impactSpeed;
  }
  return Math.max(0, impactSpeed);
}

function pushFromBox(player, minX, minY, maxX, maxY) {
  const nearX = clamp(player.x, minX, maxX);
  const nearY = clamp(player.y, minY, maxY);
  let dx = player.x - nearX;
  let dy = player.y - nearY;
  const dist = Math.hypot(dx, dy);
  if (dist >= PLAYER.radius) return 0;
  if (dist < 0.0001) {
    // Center inside the gate cell: leave by the nearest face.
    const exits = [
      { d: player.x - minX, nx: -1, ny: 0, px: minX - PLAYER.radius, py: player.y },
      { d: maxX - player.x, nx: 1, ny: 0, px: maxX + PLAYER.radius, py: player.y },
      { d: player.y - minY, nx: 0, ny: -1, px: player.x, py: minY - PLAYER.radius },
      { d: maxY - player.y, nx: 0, ny: 1, px: player.x, py: maxY + PLAYER.radius },
    ].sort((a, b) => a.d - b.d);
    const exit = exits[0];
    const impactSpeed = -(player.vx * exit.nx + player.vy * exit.ny);
    player.x = exit.px;
    player.y = exit.py;
    if (impactSpeed > 0) {
      player.vx += exit.nx * impactSpeed;
      player.vy += exit.ny * impactSpeed;
    }
    return Math.max(0, impactSpeed);
  }
  dx /= dist;
  dy /= dist;
  const impactSpeed = -(player.vx * dx + player.vy * dy);
  player.x = nearX + dx * PLAYER.radius;
  player.y = nearY + dy * PLAYER.radius;
  if (impactSpeed > 0) {
    player.vx += dx * impactSpeed;
    player.vy += dy * impactSpeed;
  }
  return Math.max(0, impactSpeed);
}

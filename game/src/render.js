// Scene rendering: carved-stone corridors under a warm lantern, fog of war
// that keeps explored halls dimly remembered, and a teal exit portal that
// glows through the dark so the way out is always worth hunting for.

import { VIEW, PALETTE, LANTERN } from './config.js';
import { WALL, cellIndex, gateAt } from './maze.js';
import { cellHash, clamp, lerp } from './rng.js';

export function makeCamera() {
  return { x: 0, y: 0, cellPx: 44, zoom: 1, shake: 0 };
}

export function viewportSize() {
  return { width: VIEW.width - VIEW.sidebarWidth, height: VIEW.height };
}

export function updateCamera(camera, maze, player, dt, snap = false) {
  const view = viewportSize();
  const fitPx = Math.min(view.width / maze.cols, view.height / maze.rows);
  const targetPx = clamp(fitPx * camera.zoom, 26, 72);
  camera.cellPx = snap ? targetPx : lerp(camera.cellPx, targetPx, Math.min(1, dt * 6));
  const halfW = view.width / camera.cellPx / 2;
  const halfH = view.height / camera.cellPx / 2;
  const focusX = maze.cols * camera.cellPx <= view.width ? maze.cols / 2 : player.x;
  const focusY = maze.rows * camera.cellPx <= view.height ? maze.rows / 2 : player.y;
  const targetX = clamp(focusX, halfW - 1.2, Math.max(halfW - 1.2, maze.cols - halfW + 1.2));
  const targetY = clamp(focusY, halfH - 1.2, Math.max(halfH - 1.2, maze.rows - halfH + 1.2));
  if (snap) {
    camera.x = targetX;
    camera.y = targetY;
  } else {
    const blend = Math.min(1, dt * 5);
    camera.x = lerp(camera.x, targetX, blend);
    camera.y = lerp(camera.y, targetY, blend);
  }
  camera.shake = Math.max(0, camera.shake - dt * 2.4);
}

export function cellToScreen(camera, cellX, cellY) {
  const view = viewportSize();
  return {
    x: view.width / 2 + (cellX - camera.x) * camera.cellPx,
    y: view.height / 2 + (cellY - camera.y) * camera.cellPx,
  };
}

export function screenToCell(camera, screenX, screenY) {
  const view = viewportSize();
  return {
    x: camera.x + (screenX - view.width / 2) / camera.cellPx,
    y: camera.y + (screenY - view.height / 2) / camera.cellPx,
  };
}

// ---- particles -----------------------------------------------------------

export function makeParticles() {
  return [];
}

export function spawnBurst(particles, x, y, color, count, speed = 2.2) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = (0.3 + Math.random() * 0.7) * speed;
    particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.6,
      life: 0.7 + Math.random() * 0.8,
      age: 0,
      size: 0.03 + Math.random() * 0.05,
      color,
      gravity: 1.6,
    });
  }
}

export function spawnDust(particles, x, y) {
  particles.push({
    x: x + (Math.random() - 0.5) * 0.3,
    y: y + (Math.random() - 0.5) * 0.3,
    vx: (Math.random() - 0.5) * 0.25,
    vy: -0.12 - Math.random() * 0.2,
    life: 1.4 + Math.random(),
    age: 0,
    size: 0.025 + Math.random() * 0.04,
    color: PALETTE.lanternCore,
    gravity: -0.05,
  });
}

function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

// ---- the scene -----------------------------------------------------------

export function drawScene(ctx, game, time, dt) {
  const { maze, camera, explored, player } = game;
  const view = viewportSize();
  updateParticles(game.particles, dt);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, view.width, view.height);
  ctx.clip();
  if (camera.shake > 0) {
    const magnitude = camera.shake * 7;
    ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
  }

  drawDarkness(ctx, view);
  drawExploredFloors(ctx, game);
  drawChalkMarks(ctx, game);
  drawPickups(ctx, game, time);
  drawGates(ctx, game, time);
  drawExitPortal(ctx, game, time);
  drawWalls(ctx, game);
  drawPlayer(ctx, game, time);
  drawParticles(ctx, game);
  drawLighting(ctx, game, time);
  drawPathDots(ctx, game, time);
  if (game.compassTimer > 0) drawCompassArrow(ctx, game, time);
  ctx.restore();
}

function drawDarkness(ctx, view) {
  const gradient = ctx.createRadialGradient(
    view.width / 2, view.height / 2, 80,
    view.width / 2, view.height / 2, view.width * 0.75,
  );
  gradient.addColorStop(0, PALETTE.nightSoft);
  gradient.addColorStop(1, PALETTE.night);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, view.width, view.height);
}

function visibleCellRange(game) {
  const { maze, camera } = game;
  const view = viewportSize();
  const halfW = view.width / camera.cellPx / 2 + 1;
  const halfH = view.height / camera.cellPx / 2 + 1;
  return {
    x0: Math.max(0, Math.floor(camera.x - halfW)),
    x1: Math.min(maze.cols - 1, Math.ceil(camera.x + halfW)),
    y0: Math.max(0, Math.floor(camera.y - halfH)),
    y1: Math.min(maze.rows - 1, Math.ceil(camera.y + halfH)),
  };
}

function drawExploredFloors(ctx, game) {
  const { maze, camera, explored } = game;
  const range = visibleCellRange(game);
  const px = camera.cellPx;
  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = range.x0; x <= range.x1; x++) {
      if (!explored.has(cellIndex(maze, x, y))) continue;
      const corner = cellToScreen(camera, x, y);
      const tone = cellHash(x, y, 3);
      ctx.fillStyle = tone > 0.5 ? PALETTE.floorA : PALETTE.floorB;
      ctx.fillRect(corner.x, corner.y, px + 1, px + 1);
      ctx.strokeStyle = PALETTE.floorEdge;
      ctx.lineWidth = 1;
      ctx.strokeRect(corner.x + 0.5, corner.y + 0.5, px - 1, px - 1);
      drawFloorDetail(ctx, x, y, corner, px);
    }
  }
  drawEntranceMarker(ctx, game);
}

function drawFloorDetail(ctx, x, y, corner, px) {
  const speck = cellHash(x, y, 7);
  if (speck > 0.72) {
    // A hairline crack wandering across the flagstone.
    ctx.strokeStyle = 'rgba(10,16,24,0.55)';
    ctx.lineWidth = Math.max(1, px * 0.03);
    ctx.beginPath();
    let cx = corner.x + px * (0.15 + speck * 0.3);
    let cy = corner.y + px * 0.12;
    ctx.moveTo(cx, cy);
    for (let i = 0; i < 3; i++) {
      cx += px * (cellHash(x, y, 20 + i) - 0.3) * 0.4;
      cy += px * 0.26;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  } else if (speck < 0.2) {
    ctx.fillStyle = 'rgba(120,150,140,0.20)';
    for (let i = 0; i < 3; i++) {
      const gx = corner.x + px * cellHash(x, y, 40 + i);
      const gy = corner.y + px * cellHash(x, y, 60 + i);
      ctx.beginPath();
      ctx.arc(gx, gy, px * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawEntranceMarker(ctx, game) {
  const { maze, camera, explored } = game;
  if (!explored.has(cellIndex(maze, maze.start.x, maze.start.y))) return;
  const center = cellToScreen(camera, maze.start.x + 0.5, maze.start.y + 0.5);
  const px = camera.cellPx;
  ctx.strokeStyle = 'rgba(242,193,78,0.5)';
  ctx.lineWidth = Math.max(1.5, px * 0.045);
  ctx.beginPath();
  ctx.arc(center.x, center.y, px * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(center.x, center.y, px * 0.24, 0, Math.PI * 2);
  ctx.stroke();
}

function wallSegments(game) {
  const { maze, explored } = game;
  const range = visibleCellRange(game);
  const segments = [];
  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = range.x0; x <= range.x1; x++) {
      if (!explored.has(cellIndex(maze, x, y))) continue;
      const walls = maze.walls[cellIndex(maze, x, y)];
      if (walls & WALL.N) segments.push([x, y, x + 1, y]);
      if (walls & WALL.W) segments.push([x, y, x, y + 1]);
      if (x === maze.cols - 1 && (walls & WALL.E)) segments.push([x + 1, y, x + 1, y + 1]);
      if (y === maze.rows - 1 && (walls & WALL.S)) segments.push([x, y + 1, x + 1, y + 1]);
      // A wall bordering an explored cell is drawn even when the cell on its
      // far side is still dark, so corridors read as enclosed stone.
      if (walls & WALL.E) segments.push([x + 1, y, x + 1, y + 1]);
      if (walls & WALL.S) segments.push([x, y + 1, x + 1, y + 1]);
    }
  }
  return segments;
}

function drawWalls(ctx, game) {
  const { camera } = game;
  const px = camera.cellPx;
  const segments = wallSegments(game);
  const passes = [
    { color: PALETTE.wallShade, width: 0.21, dy: 0.045 },
    { color: PALETTE.wallFace, width: 0.185, dy: 0 },
    { color: PALETTE.wallTop, width: 0.07, dy: -0.045 },
  ];
  ctx.lineCap = 'round';
  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = Math.max(2, px * pass.width);
    ctx.beginPath();
    for (const [ax, ay, bx, by] of segments) {
      const a = cellToScreen(camera, ax, ay + pass.dy);
      const b = cellToScreen(camera, bx, by + pass.dy);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  }
  drawWallMoss(ctx, game, segments);
}

function drawWallMoss(ctx, game, segments) {
  const { camera } = game;
  const px = camera.cellPx;
  ctx.fillStyle = PALETTE.moss;
  for (const [ax, ay, bx, by] of segments) {
    const seed = cellHash(ax * 3 + bx, ay * 3 + by, 11);
    if (seed < 0.55) continue;
    const t = 0.2 + seed * 0.6;
    const point = cellToScreen(camera, ax + (bx - ax) * t, ay + (by - ay) * t);
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(point.x, point.y - px * 0.05, px * 0.055, 0, Math.PI * 2);
    ctx.arc(point.x + px * 0.07, point.y - px * 0.03, px * 0.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawChalkMarks(ctx, game) {
  const { camera, explored, maze } = game;
  const px = camera.cellPx;
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = Math.max(2, px * 0.07);
  ctx.lineCap = 'round';
  for (const mark of game.chalkMarks) {
    if (!explored.has(cellIndex(maze, mark.x, mark.y))) continue;
    const center = cellToScreen(camera, mark.x + 0.5, mark.y + 0.5);
    const arm = px * 0.2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(center.x - arm, center.y - arm * 0.8);
    ctx.lineTo(center.x + arm, center.y + arm * 0.9);
    ctx.moveTo(center.x + arm, center.y - arm * 0.9);
    ctx.lineTo(center.x - arm * 0.9, center.y + arm);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawPickups(ctx, game, time) {
  const { maze, camera, explored } = game;
  for (const key of maze.keys) {
    if (key.taken || !explored.has(cellIndex(maze, key.x, key.y))) continue;
    drawKey(ctx, camera, key.x + 0.5, key.y + 0.5, time);
  }
  for (const flask of maze.flasks) {
    if (flask.taken || !explored.has(cellIndex(maze, flask.x, flask.y))) continue;
    drawFlask(ctx, camera, flask.x + 0.5, flask.y + 0.5, time);
  }
}

function drawKey(ctx, camera, cellX, cellY, time) {
  const px = camera.cellPx;
  const bob = Math.sin(time * 2.6 + cellX * 1.7) * px * 0.05;
  const center = cellToScreen(camera, cellX, cellY);
  const glow = ctx.createRadialGradient(center.x, center.y + bob, 2, center.x, center.y + bob, px * 0.55);
  glow.addColorStop(0, 'rgba(242,193,78,0.35)');
  glow.addColorStop(1, 'rgba(242,193,78,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(center.x - px * 0.55, center.y + bob - px * 0.55, px * 1.1, px * 1.1);

  ctx.save();
  ctx.translate(center.x, center.y + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = PALETTE.gold;
  ctx.fillStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(2.5, px * 0.09);
  ctx.beginPath();
  ctx.arc(-px * 0.16, 0, px * 0.13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-px * 0.04, 0);
  ctx.lineTo(px * 0.3, 0);
  ctx.stroke();
  ctx.fillRect(px * 0.16, 0, px * 0.07, px * 0.16);
  ctx.fillRect(px * 0.27, 0, px * 0.07, px * 0.2);
  ctx.restore();
}

function drawFlask(ctx, camera, cellX, cellY, time) {
  const px = camera.cellPx;
  const bob = Math.sin(time * 2.1 + cellY * 2.3) * px * 0.04;
  const center = cellToScreen(camera, cellX, cellY);
  const glow = ctx.createRadialGradient(center.x, center.y + bob, 2, center.x, center.y + bob, px * 0.5);
  glow.addColorStop(0, 'rgba(224,138,60,0.32)');
  glow.addColorStop(1, 'rgba(224,138,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(center.x - px * 0.5, center.y + bob - px * 0.5, px, px);

  ctx.save();
  ctx.translate(center.x, center.y + bob);
  ctx.fillStyle = 'rgba(190,225,235,0.85)';
  ctx.beginPath();
  ctx.moveTo(-px * 0.07, -px * 0.26);
  ctx.lineTo(px * 0.07, -px * 0.26);
  ctx.lineTo(px * 0.07, -px * 0.1);
  ctx.quadraticCurveTo(px * 0.24, px * 0.02, px * 0.2, px * 0.18);
  ctx.quadraticCurveTo(px * 0.16, px * 0.3, 0, px * 0.3);
  ctx.quadraticCurveTo(-px * 0.16, px * 0.3, -px * 0.2, px * 0.18);
  ctx.quadraticCurveTo(-px * 0.24, px * 0.02, -px * 0.07, -px * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.oil;
  ctx.beginPath();
  ctx.ellipse(0, px * 0.17, px * 0.15, px * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-px * 0.08, -px * 0.34, px * 0.16, px * 0.1);
  ctx.restore();
}

function drawGates(ctx, game, time) {
  const { maze, camera, explored } = game;
  const px = camera.cellPx;
  for (const gate of maze.gates) {
    if (!explored.has(cellIndex(maze, gate.x, gate.y))) continue;
    const corner = cellToScreen(camera, gate.x, gate.y);
    const openAmount = gate.openAnim ?? (gate.open ? 1 : 0);
    // Stone frame.
    ctx.fillStyle = PALETTE.wallShade;
    ctx.fillRect(corner.x + px * 0.04, corner.y + px * 0.02, px * 0.1, px * 0.96);
    ctx.fillRect(corner.x + px * 0.86, corner.y + px * 0.02, px * 0.1, px * 0.96);
    ctx.fillRect(corner.x + px * 0.04, corner.y + px * 0.02, px * 0.92, px * 0.1);
    // Iron bars that sink into the floor as the gate opens.
    const sink = openAmount * px * 0.82;
    ctx.fillStyle = '#39434e';
    for (let i = 0; i < 5; i++) {
      const bx = corner.x + px * (0.2 + i * 0.15);
      ctx.fillRect(bx, corner.y + px * 0.1 + sink, px * 0.055, px * 0.84 - sink);
    }
    ctx.fillRect(corner.x + px * 0.14, corner.y + px * 0.44 + sink, px * 0.72, px * 0.06);
    if (openAmount < 0.6) {
      // Lock plate with a golden keyhole: the reason to hunt for a key.
      const cx = corner.x + px * 0.5;
      const cy = corner.y + px * 0.52 + sink;
      ctx.fillStyle = '#57636f';
      ctx.beginPath();
      ctx.roundRect(cx - px * 0.13, cy - px * 0.15, px * 0.26, px * 0.3, px * 0.05);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(cx, cy - px * 0.03, px * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - px * 0.022, cy - px * 0.02, px * 0.045, px * 0.1);
    }
  }
}

function drawExitPortal(ctx, game, time) {
  const { maze, camera, explored } = game;
  const px = camera.cellPx;
  const center = cellToScreen(camera, maze.exit.x + 0.5, maze.exit.y + 0.5);
  const known = explored.has(cellIndex(maze, maze.exit.x, maze.exit.y));
  // A faint beacon leaks through the dark even before the exit is found;
  // once explored, the portal itself is drawn in full.
  const beacon = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, px * (known ? 1.5 : 0.9));
  beacon.addColorStop(0, known ? 'rgba(79,227,193,0.4)' : 'rgba(79,227,193,0.13)');
  beacon.addColorStop(1, 'rgba(79,227,193,0)');
  ctx.fillStyle = beacon;
  const reach = px * 1.5;
  ctx.fillRect(center.x - reach, center.y - reach, reach * 2, reach * 2);
  if (!known) return;

  // Stone arch.
  ctx.strokeStyle = PALETTE.wallTop;
  ctx.lineWidth = Math.max(3, px * 0.11);
  ctx.beginPath();
  ctx.arc(center.x, center.y + px * 0.08, px * 0.36, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(center.x - px * 0.36, center.y + px * 0.08);
  ctx.lineTo(center.x - px * 0.36, center.y + px * 0.42);
  ctx.moveTo(center.x + px * 0.36, center.y + px * 0.08);
  ctx.lineTo(center.x + px * 0.36, center.y + px * 0.42);
  ctx.stroke();
  // Swirling doorway.
  const swirl = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, px * 0.34);
  swirl.addColorStop(0, PALETTE.portalCore);
  swirl.addColorStop(0.55, PALETTE.portal);
  swirl.addColorStop(1, 'rgba(20,110,95,0.85)');
  ctx.fillStyle = swirl;
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + px * 0.06, px * 0.27, px * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,255,244,0.8)';
  ctx.lineWidth = Math.max(1.5, px * 0.04);
  for (let i = 0; i < 3; i++) {
    const phase = time * 1.8 + i * 2.1;
    ctx.beginPath();
    ctx.ellipse(
      center.x + Math.sin(phase) * px * 0.07,
      center.y + px * 0.06 + Math.cos(phase * 0.8) * px * 0.1,
      px * (0.1 + i * 0.06),
      px * (0.16 + i * 0.08),
      phase * 0.25,
      0,
      Math.PI * 1.4,
    );
    ctx.stroke();
  }
}

function drawPlayer(ctx, game, time) {
  const { camera, player } = game;
  const px = camera.cellPx;
  const center = cellToScreen(camera, player.x, player.y);
  const speed = Math.hypot(player.vx, player.vy);
  const bob = Math.abs(Math.sin(player.bobPhase)) * px * 0.045 * Math.min(1, speed);
  const sway = Math.sin(player.bobPhase) * px * 0.02 * Math.min(1, speed);

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + px * 0.3, px * 0.24, px * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(center.x + sway, center.y - bob);
  ctx.scale(player.facing * 1.22, 1.22);
  // Cloak.
  const cloakGrad = ctx.createLinearGradient(0, -px * 0.34, 0, px * 0.34);
  cloakGrad.addColorStop(0, PALETTE.cloak);
  cloakGrad.addColorStop(1, PALETTE.cloakDark);
  ctx.fillStyle = cloakGrad;
  ctx.beginPath();
  ctx.moveTo(0, -px * 0.36);
  ctx.quadraticCurveTo(px * 0.3, -px * 0.1, px * 0.26, px * 0.32);
  ctx.quadraticCurveTo(px * 0.1, px * 0.26, 0, px * 0.33);
  ctx.quadraticCurveTo(-px * 0.12, px * 0.25, -px * 0.27, px * 0.32);
  ctx.quadraticCurveTo(-px * 0.3, -px * 0.08, 0, -px * 0.36);
  ctx.fill();
  // Hood and shadowed face.
  ctx.fillStyle = PALETTE.cloakDark;
  ctx.beginPath();
  ctx.arc(px * 0.02, -px * 0.3, px * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1420';
  ctx.beginPath();
  ctx.arc(px * 0.06, -px * 0.29, px * 0.125, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.beginPath();
  ctx.arc(px * 0.1, -px * 0.3, px * 0.022, 0, Math.PI * 2);
  ctx.arc(px * 0.155, -px * 0.3, px * 0.022, 0, Math.PI * 2);
  ctx.fill();
  // Scarf.
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-px * 0.13, -px * 0.16, px * 0.3, px * 0.07);
  // Arm reaching to the lantern.
  ctx.strokeStyle = PALETTE.cloakDark;
  ctx.lineWidth = Math.max(2.5, px * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px * 0.12, -px * 0.05);
  ctx.quadraticCurveTo(px * 0.3, px * 0.02, px * 0.38, px * 0.1);
  ctx.stroke();
  ctx.restore();

  drawLantern(ctx, game, time, center, bob);
}

function drawLantern(ctx, game, time, playerCenter, bob) {
  const { camera, player } = game;
  const px = camera.cellPx;
  const swing = Math.sin(player.bobPhase * 0.9) * px * 0.03;
  const x = playerCenter.x + player.facing * px * 0.4 + swing;
  const y = playerCenter.y + px * 0.14 - bob;
  ctx.strokeStyle = '#2c2c34';
  ctx.lineWidth = Math.max(1.5, px * 0.04);
  ctx.beginPath();
  ctx.arc(x, y - px * 0.1, px * 0.07, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3a3f47';
  ctx.beginPath();
  ctx.roundRect(x - px * 0.09, y - px * 0.1, px * 0.18, px * 0.24, px * 0.03);
  ctx.fill();
  const flame = 0.85 + Math.sin(time * 11) * 0.1 + Math.sin(time * 23.7) * 0.05;
  const flameGrad = ctx.createRadialGradient(x, y + px * 0.02, 1, x, y + px * 0.02, px * 0.11 * flame);
  flameGrad.addColorStop(0, PALETTE.lanternCore);
  flameGrad.addColorStop(0.6, PALETTE.lantern);
  flameGrad.addColorStop(1, 'rgba(255,140,40,0.15)');
  ctx.fillStyle = flameGrad;
  ctx.beginPath();
  ctx.ellipse(x, y + px * 0.02, px * 0.055 * flame, px * 0.085 * flame, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, game) {
  const { camera } = game;
  const px = camera.cellPx;
  for (const p of game.particles) {
    const point = cellToScreen(camera, p.x, p.y);
    const fade = 1 - p.age / p.life;
    ctx.globalAlpha = Math.max(0, fade) * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(1, p.size * px), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLighting(ctx, game, time) {
  const { camera, player, maze, explored } = game;
  const view = viewportSize();
  const px = camera.cellPx;
  const center = cellToScreen(camera, player.x, player.y);
  const oilShare = clamp(game.oil / 100, 0, 1);
  const flicker = 1 + Math.sin(time * 9.3) * LANTERN.flickerAmount
    + Math.sin(time * 23.1) * LANTERN.flickerAmount * 0.6;
  const radiusCells = lerp(LANTERN.minRadiusCells, LANTERN.lightRadiusCells, oilShare) * flicker;
  const radius = radiusCells * px;

  // Darkness that the lantern pushes back; explored halls stay dimly lit.
  const dark = ctx.createRadialGradient(center.x, center.y, radius * 0.25, center.x, center.y, radius);
  dark.addColorStop(0, 'rgba(4,8,16,0)');
  dark.addColorStop(0.55, 'rgba(4,8,16,0.10)');
  dark.addColorStop(1, 'rgba(4,8,16,0.50)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, view.width, view.height);

  // Warm tint inside the light.
  const warm = ctx.createRadialGradient(center.x, center.y, 4, center.x, center.y, radius * 0.85);
  warm.addColorStop(0, 'rgba(255,184,92,0.20)');
  warm.addColorStop(0.6, 'rgba(255,160,70,0.07)');
  warm.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(center.x - radius, center.y - radius, radius * 2, radius * 2);

  // The portal's own glow, drawn over the dark once it has been found.
  if (explored.has(cellIndex(maze, maze.exit.x, maze.exit.y))) {
    const exit = cellToScreen(camera, maze.exit.x + 0.5, maze.exit.y + 0.5);
    const pulse = 1 + Math.sin(time * 2.4) * 0.08;
    const glow = ctx.createRadialGradient(exit.x, exit.y, 2, exit.x, exit.y, px * 1.35 * pulse);
    glow.addColorStop(0, 'rgba(79,227,193,0.30)');
    glow.addColorStop(1, 'rgba(79,227,193,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(exit.x - px * 1.4, exit.y - px * 1.4, px * 2.8, px * 2.8);
  }

  // Vignette to seat the scene.
  const vignette = ctx.createRadialGradient(
    view.width / 2, view.height / 2, view.height * 0.42,
    view.width / 2, view.height / 2, view.width * 0.72,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, view.width, view.height);
}

function drawPathDots(ctx, game, time) {
  if (!game.walkPath || game.walkPath.length === 0) return;
  const { camera } = game;
  const px = camera.cellPx;
  ctx.fillStyle = PALETTE.lanternCore;
  game.walkPath.forEach((cell, i) => {
    const point = cellToScreen(camera, cell.x + 0.5, cell.y + 0.5);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5 - i * 0.7);
    ctx.globalAlpha = 0.25 + pulse * 0.45;
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(2, px * 0.07), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawCompassArrow(ctx, game, time) {
  const { camera, player } = game;
  if (!game.compassTarget) return;
  const px = camera.cellPx;
  const center = cellToScreen(camera, player.x, player.y);
  const dx = game.compassTarget.x + 0.5 - player.x;
  const dy = game.compassTarget.y + 0.5 - player.y;
  const angle = Math.atan2(dy, dx);
  const fade = clamp(game.compassTimer / 0.5, 0, 1);
  const orbit = px * (1.05 + Math.sin(time * 4) * 0.07);
  const tipX = center.x + Math.cos(angle) * orbit;
  const tipY = center.y + Math.sin(angle) * orbit;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.gold;
  ctx.strokeStyle = 'rgba(60,40,5,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px * 0.34, 0);
  ctx.lineTo(-px * 0.20, -px * 0.20);
  ctx.lineTo(-px * 0.08, 0);
  ctx.lineTo(-px * 0.20, px * 0.20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
}

// The explorer's map: it fills in cell by cell as lantern light reveals the
// maze, marking keys, gates, chalk and (once found) the way out. Reading it
// well is half the game, so it stays large and legible in the sidebar.

import { PALETTE } from './config.js';
import { WALL, cellIndex } from './maze.js';

export function exploredShare(game) {
  return game.explored.size / (game.maze.cols * game.maze.rows);
}

export function drawMinimap(ctx, game, box, time) {
  const { maze, explored, player } = game;
  ctx.fillStyle = '#0a1420';
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.width, box.height, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = 12;
  const cellPx = Math.min((box.width - pad * 2) / maze.cols, (box.height - pad * 2) / maze.rows);
  const originX = box.x + (box.width - cellPx * maze.cols) / 2;
  const originY = box.y + (box.height - cellPx * maze.rows) / 2;
  const at = (cx, cy) => ({ x: originX + cx * cellPx, y: originY + cy * cellPx });

  // Explored floor.
  ctx.fillStyle = 'rgba(94,130,150,0.28)';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(cellIndex(maze, x, y))) continue;
      const point = at(x, y);
      ctx.fillRect(point.x, point.y, cellPx + 0.5, cellPx + 0.5);
    }
  }

  // Walls of explored cells.
  ctx.strokeStyle = '#a8c4d4';
  ctx.lineWidth = Math.max(1.4, cellPx * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(cellIndex(maze, x, y))) continue;
      const walls = maze.walls[cellIndex(maze, x, y)];
      const a = at(x, y);
      const b = at(x + 1, y + 1);
      if (walls & WALL.N) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, a.y); }
      if (walls & WALL.W) { ctx.moveTo(a.x, a.y); ctx.lineTo(a.x, b.y); }
      if (walls & WALL.E) { ctx.moveTo(b.x, a.y); ctx.lineTo(b.x, b.y); }
      if (walls & WALL.S) { ctx.moveTo(a.x, b.y); ctx.lineTo(b.x, b.y); }
    }
  }
  ctx.stroke();

  // Chalk marks the player left behind.
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 1.6;
  for (const mark of game.chalkMarks) {
    if (!explored.has(cellIndex(maze, mark.x, mark.y))) continue;
    const center = at(mark.x + 0.5, mark.y + 0.5);
    const arm = Math.max(2.5, cellPx * 0.22);
    ctx.beginPath();
    ctx.moveTo(center.x - arm, center.y - arm);
    ctx.lineTo(center.x + arm, center.y + arm);
    ctx.moveTo(center.x + arm, center.y - arm);
    ctx.lineTo(center.x - arm, center.y + arm);
    ctx.stroke();
  }

  // Keys and gates that have been seen.
  for (const key of maze.keys) {
    if (key.taken || !explored.has(cellIndex(maze, key.x, key.y))) continue;
    const center = at(key.x + 0.5, key.y + 0.5);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(center.x, center.y, Math.max(2.6, cellPx * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const gate of maze.gates) {
    if (!explored.has(cellIndex(maze, gate.x, gate.y))) continue;
    const corner = at(gate.x, gate.y);
    ctx.fillStyle = gate.open ? 'rgba(120,200,160,0.55)' : PALETTE.danger;
    ctx.fillRect(corner.x + cellPx * 0.18, corner.y + cellPx * 0.18, cellPx * 0.64, cellPx * 0.64);
  }

  // The way out, once found.
  if (explored.has(cellIndex(maze, maze.exit.x, maze.exit.y))) {
    const center = at(maze.exit.x + 0.5, maze.exit.y + 0.5);
    const pulse = 1 + Math.sin(time * 3.2) * 0.18;
    ctx.fillStyle = PALETTE.portal;
    ctx.beginPath();
    ctx.arc(center.x, center.y, Math.max(3.4, cellPx * 0.3) * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.portalCore;
    ctx.beginPath();
    ctx.arc(center.x, center.y, Math.max(1.6, cellPx * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }

  // Entrance and the explorer.
  const start = at(maze.start.x + 0.5, maze.start.y + 0.5);
  ctx.strokeStyle = 'rgba(242,193,78,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(start.x, start.y, Math.max(3, cellPx * 0.26), 0, Math.PI * 2);
  ctx.stroke();

  const here = at(player.x, player.y);
  const halo = ctx.createRadialGradient(here.x, here.y, 1, here.x, here.y, cellPx * 1.6);
  halo.addColorStop(0, 'rgba(255,184,92,0.55)');
  halo.addColorStop(1, 'rgba(255,184,92,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(here.x - cellPx * 1.6, here.y - cellPx * 1.6, cellPx * 3.2, cellPx * 3.2);
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.strokeStyle = PALETTE.cloak;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(here.x, here.y, Math.max(3.2, cellPx * 0.26), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

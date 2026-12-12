// Screenshot staging, following the kit's shots.json convention: a ?shot=
// query puts the game into a named, deterministic state (a mid-run depth, the
// title, a locked gate, a cleared panel) so the maker's screenshots are real
// renders of the game's own code at a chosen moment. Normal play never
// passes a shot parameter and is unaffected.

import { LANTERN, scoreForRun } from './config.js';
import { cellIndex, findPath, revealAround } from './maze.js';
import { spawnBurst, spawnDust } from './render.js';

export function shotFromQuery() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}

// The honest route through a level: start, each key, its gate, the exit.
function trueRouteCells(maze) {
  const cells = [];
  let at = maze.start;
  const shut = new Set(maze.gates.map((g) => cellIndex(maze, g.x, g.y)));
  const blocked = (x, y) => shut.has(cellIndex(maze, x, y));
  const legs = [];
  for (let i = 0; i < maze.keys.length; i++) {
    legs.push(maze.keys[i]);
    legs.push(maze.gates[i]);
  }
  legs.push(maze.exit);
  for (const target of legs) {
    // A gate leg ends on the gate cell itself, which is shut until reached.
    const legBlocked = (x, y) => blocked(x, y) && !(x === target.x && y === target.y);
    const leg = findPath(maze, at, target, legBlocked);
    for (const cell of leg.slice(cells.length === 0 ? 0 : 1)) cells.push(cell);
    at = target;
    const gate = maze.gates.find((g) => g.x === target.x && g.y === target.y);
    if (gate) shut.delete(cellIndex(maze, gate.x, gate.y));
  }
  return cells;
}

// Walk the explorer along the true route to a share of its length, revealing
// the map as the lantern would, collecting and opening what the route passes.
function simulateWalk(game, share) {
  const { maze } = game;
  const route = trueRouteCells(maze);
  const stopAt = Math.min(route.length - 1, Math.floor(route.length * share));
  for (let i = 0; i <= stopAt; i++) {
    const cell = route[i];
    revealAround(maze, cell.x, cell.y, LANTERN.revealDepth, game.explored);
    for (const key of maze.keys) {
      if (!key.taken && key.x === cell.x && key.y === cell.y) {
        key.taken = true;
        game.keysHeld += 1;
        game.keysCollected += 1;
      }
    }
    for (const gate of maze.gates) {
      if (!gate.open && gate.x === cell.x && gate.y === cell.y && game.keysHeld > 0) {
        gate.open = true;
        gate.openAnim = 1;
        game.keysHeld -= 1;
      }
    }
    for (const flask of maze.flasks) {
      if (!flask.taken && flask.x === cell.x && flask.y === cell.y) flask.taken = true;
    }
  }
  const here = route[stopAt];
  const ahead = route[Math.min(route.length - 1, stopAt + 1)];
  game.player.x = here.x + 0.5;
  game.player.y = here.y + 0.5;
  game.player.cellX = here.x;
  game.player.cellY = here.y;
  game.player.facing = ahead.x >= here.x ? 1 : -1;
  game.player.steps = stopAt + Math.floor(stopAt * 0.35);
  return route;
}

function scatterChalk(game, route, count) {
  const junctions = route.filter((cell, i) => i > 4 && i % 9 === 0);
  for (const cell of junctions.slice(0, count)) {
    game.chalkMarks.push({ x: cell.x, y: cell.y });
  }
  game.chalkLeft = Math.max(0, game.chalkLeft - game.chalkMarks.length);
}

function settleScore(game) {
  game.score = scoreForRun(game.time, game.player.steps, game.keysCollected);
}

export function applyShot(game, shot, startLevel) {
  game.staged = true;
  game.renderTime = 12.4;
  if (shot === 'title') {
    startLevel(1);
    simulateWalk(game, 0.45);
    game.screen = 'title';
    game.progress = { unlocked: 3, stars: [3, 2, 1, 0, 0, 0, 0, 0] };
    game.camera.zoom = 1.15;
    return;
  }
  if (shot === 'gate') {
    startLevel(4);
    const route = simulateWalk(game, 0.52);
    scatterChalk(game, route, 3);
    game.time = 141.7;
    game.oil = 47;
    game.compassLeft = 2;
    // The compass is mid-hint, pointing at the next key the route needs.
    const nextKey = game.maze.keys.find((k) => !k.taken);
    game.compassTarget = nextKey || game.maze.exit;
    game.compassTimer = 2.2;
    game.camera.zoom = 1.3;
    game.message = 'Locked. The compass smells a key nearby.';
    game.messageTimer = 3;
    settleScore(game);
    return;
  }
  if (shot === 'win') {
    startLevel(2);
    simulateWalk(game, 1);
    // A thorough explorer: reveal a little more of the side branches.
    for (const cell of trueRouteCells(game.maze)) {
      revealAround(game.maze, cell.x, cell.y, LANTERN.revealDepth + 2, game.explored);
    }
    game.time = game.parSeconds - 9.6;
    game.oil = 58;
    game.lastResult = {
      seconds: game.time,
      steps: game.player.steps,
      stars: 3,
      score: scoreForRun(game.time, game.player.steps, game.keysCollected),
      exploredShare: game.explored.size / (game.maze.cols * game.maze.rows),
    };
    game.score = game.lastResult.score;
    game.screen = 'cleared';
    spawnBurst(game.particles, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, '#4fe3c1', 46, 2.6);
    spawnBurst(game.particles, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, '#f2c14e', 26, 1.8);
    for (const p of game.particles) p.age = p.life * 0.35;
    return;
  }
  // Default and 'cover': late in Twin Key Hollow, portal in sight, map well
  // filled, one key still in hand for the last gate behind... ahead.
  startLevel(3);
  const route = simulateWalk(game, 0.93);
  scatterChalk(game, route, 4);
  game.time = 76.8;
  game.oil = 64;
  game.compassLeft = 2;
  game.camera.zoom = 1.22;
  game.message = 'The way out glows ahead.';
  game.messageTimer = 3;
  settleScore(game);
  for (let i = 0; i < 26; i++) spawnDust(game.particles, game.player.x, game.player.y);
  spawnBurst(game.particles, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, '#4fe3c1', 18, 1.1);
  for (const p of game.particles) p.age = p.life * 0.4;
}

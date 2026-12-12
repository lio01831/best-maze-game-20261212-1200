// Maze construction and route-finding. A maze is a grid of cells; each cell
// carries a wall bitmask (N=1, E=2, S=4, W=8). Locked gates sit on cells of
// the solution route and each key hides in a branch you can reach before its
// gate, so every generated level is solvable by construction.

import { makeRng, rngInt, shuffleInPlace } from './rng.js';

export const WALL = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = [
  { dx: 0, dy: -1, wall: WALL.N, opposite: WALL.S },
  { dx: 1, dy: 0, wall: WALL.E, opposite: WALL.W },
  { dx: 0, dy: 1, wall: WALL.S, opposite: WALL.N },
  { dx: -1, dy: 0, wall: WALL.W, opposite: WALL.E },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function generateMaze(level) {
  const rng = makeRng(level.seed);
  const maze = {
    cols: level.cols,
    rows: level.rows,
    walls: new Uint8Array(level.cols * level.rows).fill(15),
    start: { x: 0, y: level.rows - 1 },
    exit: { x: level.cols - 1, y: 0 },
    gates: [],
    keys: [],
    flasks: [],
    solution: [],
    routeCells: 0,
  };
  carvePassages(maze, rng);
  braidLoops(maze, rng, level.braid);
  maze.exit = farthestCell(maze, maze.start);
  maze.solution = findPath(maze, maze.start, maze.exit, () => false);
  placeGatesAndKeys(maze, rng, level.gates);
  placeFlasks(maze, rng, level.flasks);
  maze.routeCells = measureTrueRoute(maze);
  return maze;
}

function carvePassages(maze, rng) {
  // Iterative recursive-backtracker: a perfect maze (exactly one route
  // between any two cells) before braiding opens some loops.
  const visited = new Uint8Array(maze.cols * maze.rows);
  const stack = [maze.start];
  visited[cellIndex(maze, maze.start.x, maze.start.y)] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)]) {
        options.push({ dir, nx, ny });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const choice = options[rngInt(rng, options.length)];
    maze.walls[cellIndex(maze, cell.x, cell.y)] &= ~choice.dir.wall;
    maze.walls[cellIndex(maze, choice.nx, choice.ny)] &= ~choice.dir.opposite;
    visited[cellIndex(maze, choice.nx, choice.ny)] = 1;
    stack.push({ x: choice.nx, y: choice.ny });
  }
}

function braidLoops(maze, rng, braid) {
  // Knock out a share of the remaining inner walls. Loops forgive wrong
  // turns; the campaign braids less as it deepens, so dead ends cost more.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (rng() >= braid) continue;
      const standing = DIRS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return inBounds(maze, nx, ny)
          && (maze.walls[cellIndex(maze, x, y)] & dir.wall) !== 0;
      });
      if (standing.length === 0) continue;
      const dir = standing[rngInt(rng, standing.length)];
      maze.walls[cellIndex(maze, x, y)] &= ~dir.wall;
      maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
    }
  }
}

export function openNeighbors(maze, x, y) {
  const walls = maze.walls[cellIndex(maze, x, y)];
  const result = [];
  for (const dir of DIRS) {
    if ((walls & dir.wall) === 0) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (inBounds(maze, nx, ny)) result.push({ x: nx, y: ny });
    }
  }
  return result;
}

export function bfsDistances(maze, from, isBlocked) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    for (const next of openNeighbors(maze, cell.x, cell.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (dist[idx] !== -1 || isBlocked(next.x, next.y)) continue;
      dist[idx] = d + 1;
      queue.push(next);
    }
  }
  return dist;
}

export function findPath(maze, from, to, isBlocked) {
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [from];
  prev[cellIndex(maze, from.x, from.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const next of openNeighbors(maze, cell.x, cell.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (prev[idx] !== -2 || isBlocked(next.x, next.y)) continue;
      prev[idx] = cellIndex(maze, cell.x, cell.y);
      queue.push(next);
    }
  }
  const targetIdx = cellIndex(maze, to.x, to.y);
  if (prev[targetIdx] === -2) return [];
  const path = [];
  for (let idx = targetIdx; idx !== -1; idx = prev[idx]) {
    path.push({ x: idx % maze.cols, y: Math.floor(idx / maze.cols) });
  }
  return path.reverse();
}

function farthestCell(maze, from) {
  const dist = bfsDistances(maze, from, () => false);
  let best = from;
  let bestDist = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}

function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbors(maze, x, y).length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

function placeGatesAndKeys(maze, rng, gateCount) {
  if (gateCount === 0) return;
  const path = maze.solution;
  const taken = new Set([
    cellIndex(maze, maze.start.x, maze.start.y),
    cellIndex(maze, maze.exit.x, maze.exit.y),
  ]);
  // Gates stand on the solution route, spaced along it, so the way out is
  // always worth finding and always locked behind a detour.
  for (let i = 0; i < gateCount; i++) {
    const at = Math.floor(((i + 1) / (gateCount + 1)) * (path.length - 1));
    let cell = path[at];
    let guard = 0;
    while ((taken.has(cellIndex(maze, cell.x, cell.y)) || isNextToGate(maze, cell)) && guard < path.length) {
      cell = path[(at + ++guard) % path.length];
    }
    maze.gates.push({ x: cell.x, y: cell.y, open: false });
    taken.add(cellIndex(maze, cell.x, cell.y));
  }
  // Each key hides off-route in the region reachable once earlier gates are
  // open but this one is still shut: the detour is forced, never impossible.
  const onPath = new Set(path.map((c) => cellIndex(maze, c.x, c.y)));
  for (let i = 0; i < maze.gates.length; i++) {
    const shut = new Set(maze.gates.slice(i).map((g) => cellIndex(maze, g.x, g.y)));
    const dist = bfsDistances(maze, maze.start, (x, y) => shut.has(cellIndex(maze, x, y)));
    const candidates = deadEnds(maze)
      .filter((c) => dist[cellIndex(maze, c.x, c.y)] > 2 && !taken.has(cellIndex(maze, c.x, c.y)))
      .sort((a, b) => keySpotScore(maze, b, onPath, dist) - keySpotScore(maze, a, onPath, dist));
    const pool = candidates.slice(0, Math.max(1, Math.floor(candidates.length / 3)));
    const spot = pool.length > 0 ? pool[rngInt(rng, pool.length)] : farthestCell(maze, maze.start);
    maze.keys.push({ x: spot.x, y: spot.y, taken: false });
    taken.add(cellIndex(maze, spot.x, spot.y));
  }
}

function isNextToGate(maze, cell) {
  return maze.gates.some((g) => Math.abs(g.x - cell.x) + Math.abs(g.y - cell.y) <= 1);
}

function keySpotScore(maze, cell, onPath, dist) {
  // Prefer dead ends far from the start and off the solution route: a key
  // you must leave the obvious road to fetch.
  const offRoute = onPath.has(cellIndex(maze, cell.x, cell.y)) ? 0 : 40;
  return offRoute + dist[cellIndex(maze, cell.x, cell.y)];
}

function placeFlasks(maze, rng, flaskCount) {
  const taken = new Set([
    cellIndex(maze, maze.start.x, maze.start.y),
    cellIndex(maze, maze.exit.x, maze.exit.y),
    ...maze.gates.map((g) => cellIndex(maze, g.x, g.y)),
    ...maze.keys.map((k) => cellIndex(maze, k.x, k.y)),
  ]);
  const spots = shuffleInPlace(rng, deadEnds(maze)
    .filter((c) => !taken.has(cellIndex(maze, c.x, c.y))));
  for (const spot of spots) {
    if (maze.flasks.length >= flaskCount) break;
    if (maze.flasks.some((f) => Math.abs(f.x - spot.x) + Math.abs(f.y - spot.y) < 5)) continue;
    maze.flasks.push({ x: spot.x, y: spot.y, taken: false });
  }
}

function measureTrueRoute(maze) {
  // The honest route length for par time: start, each key in order, exit,
  // with gates opening as their keys are fetched.
  let total = 0;
  let at = maze.start;
  const shut = new Set(maze.gates.map((g) => cellIndex(maze, g.x, g.y)));
  const blocked = (x, y) => shut.has(cellIndex(maze, x, y));
  for (let i = 0; i < maze.keys.length; i++) {
    total += Math.max(0, findPath(maze, at, maze.keys[i], blocked).length - 1);
    at = maze.keys[i];
    // The leg to a gate ends on the gate cell, shut until the key turns.
    const gate = maze.gates[i];
    const toGate = (x, y) => blocked(x, y) && !(x === gate.x && y === gate.y);
    total += Math.max(0, findPath(maze, at, gate, toGate).length - 1);
    at = gate;
    shut.delete(cellIndex(maze, gate.x, gate.y));
  }
  total += Math.max(0, findPath(maze, at, maze.exit, blocked).length - 1);
  return total;
}

export function gateAt(maze, x, y) {
  return maze.gates.find((g) => g.x === x && g.y === y) || null;
}

// Fog of war: lantern light spills through corridors, so the map fills along
// passages rather than in a circle. Closed gates are seen but not seen past.
export function revealAround(maze, cx, cy, depth, explored) {
  const dist = new Map([[cellIndex(maze, cx, cy), 0]]);
  const queue = [{ x: cx, y: cy }];
  explored.add(cellIndex(maze, cx, cy));
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(cellIndex(maze, cell.x, cell.y));
    if (d >= depth) continue;
    const gate = gateAt(maze, cell.x, cell.y);
    if (gate && !gate.open && !(cell.x === cx && cell.y === cy)) continue;
    for (const next of openNeighbors(maze, cell.x, cell.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (dist.has(idx)) continue;
      dist.set(idx, d + 1);
      explored.add(idx);
      queue.push(next);
    }
  }
}

// Lanterndeep: eight lantern-lit mazes. Walk the dark, fetch keys for iron
// gates, chalk the junctions you fear, and reach the teal door before your
// oil runs thin. This module owns the game state and the frame loop; drawing,
// sound, input and maze-making live in their own files.

import { VIEW, LEVELS, LANTERN, TOOLS, levelParSeconds, starsForTime, scoreForRun } from './config.js';
import { generateMaze, revealAround, findPath, cellIndex, gateAt } from './maze.js';
import { makePlayer, updatePlayer } from './player.js';
import {
  makeCamera, updateCamera, drawScene, screenToCell, viewportSize,
  makeParticles, spawnBurst, spawnDust,
} from './render.js';
import {
  drawSidebar, drawTitle, drawClearedPanel, drawCampaignPanel, drawPausePanel,
  drawToast, sidebarButtons, titleButtons, panelButtons, pointInRect,
} from './hud.js';
import {
  attachInput, movementVector, sprintHeld, consumePresses, consumeClick, consumeWheel,
} from './input.js';
import {
  ensureAudio, toggleMute, playFootstep, playBump, playKeyPickup, playGateOpen,
  playGateLocked, playFlaskPickup, playChalkMark, playCompass, playClick,
  playWinFanfare, playLevelStart,
} from './audio.js';
import { shotFromQuery, applyShot } from './staging.js';
import { clamp } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const game = {
  screen: 'title',
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  player: null,
  explored: new Set(),
  chalkMarks: [],
  keysHeld: 0,
  keysCollected: 0,
  oil: 100,
  chalkLeft: TOOLS.chalkPerLevel,
  compassLeft: TOOLS.compassCharges,
  compassTimer: 0,
  compassTarget: null,
  time: 0,
  parSeconds: 60,
  score: 0,
  totalScore: 0,
  camera: makeCamera(),
  particles: makeParticles(),
  walkPath: [],
  message: '',
  messageTimer: 0,
  lastResult: null,
  progress: loadProgress(),
  staged: false,
  renderTime: 0,
  lockedMessageCooldown: 0,
  dustTimer: 0,
};

function loadProgress() {
  try {
    const raw = window.localStorage.getItem('lanterndeep-progress');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.unlocked === 'number' && Array.isArray(parsed.stars)) return parsed;
    }
  } catch (err) {
    // Storage can be unavailable (private mode, hosted sandbox): play anyway.
  }
  return { unlocked: 0, stars: LEVELS.map(() => 0) };
}

function saveProgress() {
  try {
    window.localStorage.setItem('lanterndeep-progress', JSON.stringify(game.progress));
  } catch (err) {
    // Progress simply will not persist; the run itself is unaffected.
  }
}

function startLevel(index) {
  game.levelIndex = clamp(index, 0, LEVELS.length - 1);
  game.level = LEVELS[game.levelIndex];
  game.maze = generateMaze(game.level);
  game.player = makePlayer(game.maze.start);
  game.explored = new Set();
  game.chalkMarks = [];
  game.keysHeld = 0;
  game.keysCollected = 0;
  game.oil = 100;
  game.chalkLeft = TOOLS.chalkPerLevel;
  game.compassLeft = TOOLS.compassCharges;
  game.compassTimer = 0;
  game.compassTarget = null;
  game.time = 0;
  game.parSeconds = levelParSeconds(game.maze.routeCells, game.maze.gates.length);
  game.score = scoreForRun(0, 0, 0);
  game.walkPath = [];
  game.particles = makeParticles();
  game.message = '';
  game.messageTimer = 0;
  game.camera.zoom = 1;
  revealAround(game.maze, game.player.cellX, game.player.cellY, LANTERN.revealDepth, game.explored);
  updateCamera(game.camera, game.maze, game.player, 0, true);
  game.screen = 'playing';
}

function showMessage(text, seconds = 2.6) {
  game.message = text;
  game.messageTimer = seconds;
}

function objectiveCell() {
  // What the compass smells: a key when a shut gate still bars the way and
  // your hands are empty, otherwise the exit itself.
  const shutGates = game.maze.gates.filter((g) => !g.open);
  const looseKeys = game.maze.keys.filter((k) => !k.taken);
  if (shutGates.length > 0 && game.keysHeld === 0 && looseKeys.length > 0) {
    return looseKeys
      .map((k) => ({ cell: k, d: Math.abs(k.x - game.player.cellX) + Math.abs(k.y - game.player.cellY) }))
      .sort((a, b) => a.d - b.d)[0].cell;
  }
  return game.maze.exit;
}

function useCompass() {
  if (game.compassLeft <= 0) {
    showMessage('The compass is spent for this depth.');
    return;
  }
  game.compassLeft -= 1;
  game.time += TOOLS.compassPenaltySeconds;
  const objective = objectiveCell();
  const shut = new Set(game.maze.gates.filter((g) => !g.open).map((g) => cellIndex(game.maze, g.x, g.y)));
  let path = findPath(
    game.maze,
    { x: game.player.cellX, y: game.player.cellY },
    objective,
    (x, y) => shut.has(cellIndex(game.maze, x, y)),
  );
  if (path.length === 0) {
    // A shut gate bars the direct route: point at the gate itself instead.
    const gate = game.maze.gates.find((g) => !g.open);
    if (gate) {
      path = findPath(
        game.maze,
        { x: game.player.cellX, y: game.player.cellY },
        gate,
        (x, y) => shut.has(cellIndex(game.maze, x, y)) && !(x === gate.x && y === gate.y),
      );
    }
  }
  // Point along the corridor, not through walls: aim at a cell a few steps
  // down the true route.
  game.compassTarget = path.length > 1 ? path[Math.min(path.length - 1, 3)] : objective;
  game.compassTimer = TOOLS.compassSeconds;
  playCompass();
  showMessage(`Compass hint — +${TOOLS.compassPenaltySeconds}s on the clock.`);
}

function dropChalk() {
  const { cellX, cellY } = game.player;
  const existing = game.chalkMarks.findIndex((m) => m.x === cellX && m.y === cellY);
  if (existing >= 0) {
    game.chalkMarks.splice(existing, 1);
    game.chalkLeft += 1;
    showMessage('Chalk mark rubbed out.');
    return;
  }
  if (game.chalkLeft <= 0) {
    showMessage('No chalk left. Trust the map.');
    return;
  }
  game.chalkMarks.push({ x: cellX, y: cellY });
  game.chalkLeft -= 1;
  playChalkMark();
}

function setWalkTarget(screenPoint) {
  const view = viewportSize();
  if (screenPoint.x > view.width) return;
  const cell = screenToCell(game.camera, screenPoint.x, screenPoint.y);
  const target = { x: Math.floor(cell.x), y: Math.floor(cell.y) };
  if (!game.explored.has(cellIndex(game.maze, target.x, target.y))) {
    showMessage('That dark is unmapped — walk it first.');
    return;
  }
  const shut = new Set(game.maze.gates.filter((g) => !g.open).map((g) => cellIndex(game.maze, g.x, g.y)));
  const path = findPath(
    game.maze,
    { x: game.player.cellX, y: game.player.cellY },
    target,
    (x, y) => shut.has(cellIndex(game.maze, x, y)) || !game.explored.has(cellIndex(game.maze, x, y)),
  );
  if (path.length > 1) {
    game.walkPath = path.slice(1);
  }
}

function walkPathInput() {
  if (game.walkPath.length === 0) return null;
  const next = game.walkPath[0];
  const dx = next.x + 0.5 - game.player.x;
  const dy = next.y + 0.5 - game.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.14) {
    game.walkPath.shift();
    return walkPathInput();
  }
  return { x: dx / dist, y: dy / dist, active: true };
}

function checkPickupsAndGates(dt) {
  const { maze, player } = game;
  for (const key of maze.keys) {
    if (key.taken) continue;
    if (Math.hypot(player.x - (key.x + 0.5), player.y - (key.y + 0.5)) < 0.55) {
      key.taken = true;
      game.keysHeld += 1;
      game.keysCollected += 1;
      playKeyPickup();
      spawnBurst(game.particles, key.x + 0.5, key.y + 0.5, '#f2c14e', 16, 1.6);
      showMessage('Golden key in hand. Somewhere, a gate waits.');
    }
  }
  for (const flask of maze.flasks) {
    if (flask.taken) continue;
    if (Math.hypot(player.x - (flask.x + 0.5), player.y - (flask.y + 0.5)) < 0.55) {
      flask.taken = true;
      game.oil = clamp(game.oil + 45, 0, 100);
      playFlaskPickup();
      spawnBurst(game.particles, flask.x + 0.5, flask.y + 0.5, '#e08a3c', 14, 1.3);
      showMessage('Oil flask — the lantern flares brighter.');
    }
  }
  game.lockedMessageCooldown = Math.max(0, game.lockedMessageCooldown - dt);
  for (const gate of maze.gates) {
    if (gate.openAnim === undefined) gate.openAnim = gate.open ? 1 : 0;
    if (gate.open && gate.openAnim < 1) gate.openAnim = Math.min(1, gate.openAnim + dt * 1.6);
    if (gate.open) continue;
    const dist = Math.hypot(player.x - (gate.x + 0.5), player.y - (gate.y + 0.5));
    if (dist < 1.05 && game.keysHeld > 0) {
      gate.open = true;
      game.keysHeld -= 1;
      playGateOpen();
      spawnBurst(game.particles, gate.x + 0.5, gate.y + 0.5, '#a8c4d4', 20, 1.8);
      showMessage('The key turns. Iron sinks into the floor.');
      game.walkPath = [];
    } else if (dist < 1.05 && game.lockedMessageCooldown === 0) {
      playGateLocked();
      showMessage('Locked fast. A golden key opens this gate.');
      game.lockedMessageCooldown = 3;
    }
  }
}

function clearLevel() {
  const seconds = game.time;
  const stars = starsForTime(seconds, game.parSeconds);
  const score = scoreForRun(seconds, game.player.steps, game.keysCollected);
  game.lastResult = {
    seconds,
    steps: game.player.steps,
    stars,
    score,
    exploredShare: game.explored.size / (game.maze.cols * game.maze.rows),
  };
  game.score = score;
  game.totalScore += score;
  game.progress.stars[game.levelIndex] = Math.max(game.progress.stars[game.levelIndex] || 0, stars);
  game.progress.unlocked = Math.max(game.progress.unlocked, Math.min(LEVELS.length - 1, game.levelIndex + 1));
  saveProgress();
  playWinFanfare();
  spawnBurst(game.particles, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, '#4fe3c1', 60, 3);
  spawnBurst(game.particles, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, '#f2c14e', 34, 2.2);
  game.screen = game.levelIndex === LEVELS.length - 1 ? 'campaign' : 'cleared';
}

function updatePlaying(dt) {
  game.time += dt;
  game.oil = clamp(game.oil - game.level.oilDrain * dt, 0, 100);
  game.compassTimer = Math.max(0, game.compassTimer - dt);
  game.messageTimer = Math.max(0, game.messageTimer - dt);

  const manual = movementVector();
  if (manual.active) game.walkPath = [];
  const input = manual.active ? manual : (walkPathInput() || { x: 0, y: 0, active: false });
  const events = updatePlayer(game.player, game.maze, input, sprintHeld(), dt);
  if (events.footstep) playFootstep(events.sprinting);
  if (events.bumpStrength > 1.6 && game.player.bumpCooldown === 0) {
    playBump(clamp(events.bumpStrength / 5, 0, 1));
    game.camera.shake = Math.min(0.5, events.bumpStrength / 9);
    game.player.bumpCooldown = 0.35;
  }
  revealAround(game.maze, game.player.cellX, game.player.cellY, LANTERN.revealDepth, game.explored);
  checkPickupsAndGates(dt);

  game.dustTimer -= dt;
  if (game.dustTimer <= 0) {
    game.dustTimer = 0.22;
    spawnDust(game.particles, game.player.x, game.player.y);
  }

  game.score = scoreForRun(game.time, game.player.steps, game.keysCollected);
  const exitDist = Math.hypot(
    game.player.x - (game.maze.exit.x + 0.5),
    game.player.y - (game.maze.exit.y + 0.5),
  );
  if (exitDist < 0.5) clearLevel();
}

function handlePresses() {
  for (const key of consumePresses()) {
    if (key === 'm') {
      const nowMuted = toggleMute();
      showMessage(nowMuted ? 'Sound off.' : 'Sound on.');
      continue;
    }
    if (game.screen === 'playing') {
      if (key === 'c') dropChalk();
      else if (key === 'h') useCompass();
      else if (key === 'p' || key === 'escape') game.screen = 'paused';
      else if (key === 'r') startLevel(game.levelIndex);
    } else if (game.screen === 'paused') {
      if (key === 'p' || key === 'escape' || key === 'enter' || key === ' ') game.screen = 'playing';
      else if (key === 'r') startLevel(game.levelIndex);
    } else if (game.screen === 'title') {
      if (key === 'enter' || key === ' ') beginDescent();
    } else if (game.screen === 'cleared') {
      if (key === 'enter' || key === ' ') advanceAfterClear();
      else if (key === 'r') startLevel(game.levelIndex);
    } else if (game.screen === 'campaign') {
      if (key === 'enter' || key === ' ' || key === 'escape') toTitle();
    }
  }
}

function beginDescent() {
  playLevelStart();
  startLevel(Math.min(game.progress.unlocked, LEVELS.length - 1));
}

function advanceAfterClear() {
  if (game.levelIndex + 1 < LEVELS.length) {
    playLevelStart();
    startLevel(game.levelIndex + 1);
  } else {
    toTitle();
  }
}

function toTitle() {
  startLevel(Math.min(game.progress.unlocked, LEVELS.length - 1));
  game.screen = 'title';
}

function handleClick() {
  const click = consumeClick();
  if (!click) return;
  if (game.screen === 'title') {
    for (const button of titleButtons(game.progress)) {
      if (!pointInRect(click, button)) continue;
      if (button.id === 'start') {
        playClick();
        beginDescent();
      } else if (!button.locked) {
        playClick();
        playLevelStart();
        startLevel(Number(button.id.split('-')[1]));
      }
      return;
    }
    return;
  }
  if (game.screen === 'paused' || game.screen === 'cleared' || game.screen === 'campaign') {
    const kind = game.screen === 'paused' ? 'pause' : game.screen;
    for (const button of panelButtons(kind)) {
      if (!pointInRect(click, button)) continue;
      playClick();
      if (button.id === 'resume') game.screen = 'playing';
      else if (button.id === 'restart' || button.id === 'replay') startLevel(game.levelIndex);
      else if (button.id === 'next') advanceAfterClear();
      else if (button.id === 'menu') toTitle();
      return;
    }
    return;
  }
  if (game.screen === 'playing') {
    for (const button of sidebarButtons()) {
      if (!pointInRect(click, button)) continue;
      playClick();
      if (button.id === 'pause') game.screen = 'paused';
      else if (button.id === 'restart') startLevel(game.levelIndex);
      else if (button.id === 'mute') toggleMute();
      else if (button.id === 'menu') toTitle();
      return;
    }
    setWalkTarget(click);
  }
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  const dt = Math.min(0.05, Math.max(0, now - (frame.last || now)));
  frame.last = now;

  if (!game.staged) {
    handlePresses();
    handleClick();
    const wheel = consumeWheel();
    if (wheel !== 0 && game.screen === 'playing') {
      game.camera.zoom = clamp(game.camera.zoom * (wheel > 0 ? 0.9 : 1.11), 0.75, 1.9);
    }
    if (game.screen === 'playing') updatePlaying(dt);
    game.renderTime = now;
  }

  updateCamera(game.camera, game.maze, game.player, game.staged ? 0 : dt, game.staged);
  drawScene(ctx, game, game.renderTime, game.staged ? 0 : dt);
  drawSidebar(ctx, game, game.renderTime);
  drawToast(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game, game.renderTime);
  else if (game.screen === 'paused') drawPausePanel(ctx, game);
  else if (game.screen === 'cleared') drawClearedPanel(ctx, game);
  else if (game.screen === 'campaign') drawCampaignPanel(ctx, game);
}

attachInput(canvas, ensureAudio);
window.lanterndeep = game; // for tinkering in the console
startLevel(Math.min(game.progress.unlocked, LEVELS.length - 1));
game.screen = 'title';
const shot = shotFromQuery();
if (shot) applyShot(game, shot, startLevel);
requestAnimationFrame(frame);

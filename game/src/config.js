// Lanterndeep tuning: palette, physics constants and the eight-level campaign table.
// Every other module reads its numbers from here so the game can be rebalanced in one place.

export const VIEW = {
  width: 1280,          // logical canvas size; CSS scales it to the window
  height: 800,
  sidebarWidth: 304,    // right-hand panel: stats, minimap, legend
};

export const PALETTE = {
  night: '#060b14',        // unexplored darkness
  nightSoft: '#0a1220',
  floorA: '#2c4050',       // corridor stone, two alternating tones
  floorB: '#253745',
  floorEdge: '#18242f',
  wallFace: '#5f7c8d',     // carved stone wall body
  wallTop: '#93b4c4',      // lit top edge of a wall
  wallShade: '#33485a',    // shadowed base of a wall
  moss: '#4e7d5a',
  lantern: '#ffb85c',      // warm lantern light
  lanternCore: '#ffe3ae',
  portal: '#4fe3c1',       // exit portal teal
  portalCore: '#d8fff4',
  gold: '#f2c14e',         // keys and score
  chalk: '#f4f1e6',
  oil: '#e08a3c',
  ink: '#e8eef2',          // HUD text
  inkDim: '#93a7b4',
  panel: '#0d1622',
  panelEdge: '#22384a',
  danger: '#e05c4c',
  cloak: '#b84a5e',        // the explorer's cloak
  cloakDark: '#8c3547',
};

export const PLAYER = {
  radius: 0.30,          // collision radius, in cells
  walkSpeed: 3.4,        // cells per second
  sprintSpeed: 5.2,
  acceleration: 26,      // cells per second^2 toward the input direction
  friction: 18,          // cells per second^2 when no input
  staminaMax: 100,
  staminaDrain: 34,      // per second while sprinting
  staminaRegen: 22,      // per second while not sprinting
};

export const LANTERN = {
  lightRadiusCells: 5.4,   // full-oil light radius, in cells
  minRadiusCells: 2.0,     // radius on an empty lantern
  revealDepth: 7,          // corridor-graph distance that fog of war reveals
  flickerAmount: 0.05,
};

export const TOOLS = {
  chalkPerLevel: 14,
  compassCharges: 3,
  compassSeconds: 2.6,     // how long the hint arrow stays up
  compassPenaltySeconds: 5,
};

// The campaign. Mazes grow, loops (braid) thin out so dead ends bite harder,
// and later depths hide the way out behind more locked gates. Oil drains
// faster the deeper you go, so a wrong turn costs more than time.
export const LEVELS = [
  { name: 'The Shallow Hedges', cols: 15, rows: 11, braid: 0.34, gates: 0, flasks: 2, oilDrain: 0.55, seed: 1201 },
  { name: 'Mossgate Steps',     cols: 17, rows: 13, braid: 0.28, gates: 1, flasks: 2, oilDrain: 0.65, seed: 2317 },
  { name: 'The Drowned Court',  cols: 21, rows: 15, braid: 0.24, gates: 1, flasks: 3, oilDrain: 0.75, seed: 3407 },
  { name: 'Twin Key Hollow',    cols: 23, rows: 17, braid: 0.20, gates: 2, flasks: 3, oilDrain: 0.85, seed: 4513 },
  { name: 'The Sunken Arcade',  cols: 27, rows: 19, braid: 0.17, gates: 2, flasks: 4, oilDrain: 0.95, seed: 5623 },
  { name: 'Thornwick Deep',     cols: 29, rows: 21, braid: 0.14, gates: 3, flasks: 4, oilDrain: 1.05, seed: 6731 },
  { name: 'The Long Dark',      cols: 33, rows: 23, braid: 0.11, gates: 3, flasks: 5, oilDrain: 1.15, seed: 7841 },
  { name: 'Heart of Lanterndeep', cols: 37, rows: 25, braid: 0.08, gates: 4, flasks: 6, oilDrain: 1.25, seed: 8951 },
];

export const SCORE = {
  base: 3000,
  perSecond: 9,
  perStep: 2,
  perKey: 150,
  floor: 120,
};

export function levelParSeconds(solutionCells, gates) {
  // A brisk, near-perfect run: solution length at a steady pace plus a
  // detour allowance for every key the route forces you to fetch.
  return Math.round(solutionCells * 0.52 + gates * 14);
}

export function starsForTime(seconds, parSeconds) {
  if (seconds <= parSeconds) return 3;
  if (seconds <= parSeconds * 1.7) return 2;
  return 1;
}

export function scoreForRun(seconds, steps, keysCollected) {
  const raw = SCORE.base - SCORE.perSecond * seconds - SCORE.perStep * steps
    + SCORE.perKey * keysCollected;
  return Math.max(SCORE.floor, Math.round(raw));
}

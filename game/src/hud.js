// Everything around the maze: the sidebar ledger (time, steps, keys, oil,
// tools, the filling map), the title screen, and the pause / cleared panels.
// Buttons report their rectangles so the main loop can route mouse clicks.

import { VIEW, PALETTE, LEVELS } from './config.js';
import { drawMinimap, exploredShare } from './minimap.js';
import { formatTime, clamp } from './rng.js';
import { isMuted } from './audio.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export function sidebarButtons() {
  const x = VIEW.width - VIEW.sidebarWidth + 18;
  const y = VIEW.height - 58;
  const width = (VIEW.sidebarWidth - 36 - 18) / 4;
  return ['pause', 'restart', 'mute', 'menu'].map((id, i) => ({
    id,
    x: x + i * (width + 6),
    y,
    width,
    height: 40,
  }));
}

export function drawSidebar(ctx, game, time) {
  const x0 = VIEW.width - VIEW.sidebarWidth;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x0, 0, VIEW.sidebarWidth, VIEW.height);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(x0, 0, 2, VIEW.height);

  const pad = 18;
  const innerX = x0 + pad;
  const innerW = VIEW.sidebarWidth - pad * 2;
  let y = 34;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = `700 21px ${SERIF}`;
  ctx.fillText('LANTERNDEEP', innerX, y);
  y += 24;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 16px ${SANS}`;
  ctx.fillText(`Depth ${game.levelIndex + 1} of ${LEVELS.length} — ${game.level.name}`, innerX, y);
  y += 14;
  rule(ctx, innerX, y, innerW);
  y += 30;

  // The run, timed and counted.
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `600 11px ${SANS}`;
  ctx.fillText('TIME', innerX, y);
  ctx.fillText('STEPS', innerX + 128, y);
  ctx.fillText('SCORE', innerX + 196, y);
  y += 30;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 27px ${MONO}`;
  ctx.fillText(formatTime(game.time), innerX, y);
  ctx.font = `700 24px ${MONO}`;
  ctx.fillText(String(game.player.steps), innerX + 128, y);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(String(game.score), innerX + 196, y);
  y += 16;
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `12px ${SANS}`;
  ctx.fillText(`par ${formatTime(game.parSeconds)}`, innerX, y);
  y += 24;

  drawKeyRow(ctx, game, innerX, y);
  y += 34;
  drawGauge(ctx, innerX, y, innerW, 'LANTERN OIL', game.oil / 100,
    game.oil < 25 ? PALETTE.danger : PALETTE.oil);
  y += 34;
  drawGauge(ctx, innerX, y, innerW, 'STAMINA', game.player.stamina / 100, '#7fb069');
  y += 40;

  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 13px ${SANS}`;
  ctx.fillText(`Chalk  ${game.chalkLeft}   (C)`, innerX, y);
  ctx.fillText(`Compass  ${game.compassLeft}   (H)`, innerX + 140, y);
  y += 18;

  const mapSize = innerW;
  drawMinimap(ctx, game, { x: innerX, y, width: mapSize, height: mapSize }, time);
  y += mapSize + 22;
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `12px ${SANS}`;
  const share = Math.round(exploredShare(game) * 100);
  ctx.fillText(`Map explored  ${share}%`, innerX, y);
  ctx.textAlign = 'right';
  ctx.fillText('teal dot = way out', innerX + innerW, y);
  ctx.textAlign = 'left';
  y += 26;

  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `12.5px ${SANS}`;
  const hints = [
    'WASD / arrows — walk      Shift — sprint',
    'Click a mapped cell — walk there',
    'C — chalk mark      H — compass hint',
    'Wheel — zoom      P — pause      M — mute',
  ];
  for (const hint of hints) {
    ctx.fillText(hint, innerX, y);
    y += 18;
  }

  drawSidebarButtons(ctx, game);
}

function rule(ctx, x, y, width) {
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(x, y, width, 1.5);
}

function drawKeyRow(ctx, game, x, y) {
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `600 11px ${SANS}`;
  ctx.fillText('KEYS', x, y + 4);
  const total = Math.max(1, game.maze.keys.length);
  for (let i = 0; i < total; i++) {
    const cx = x + 52 + i * 30;
    const held = i < game.keysHeld;
    const collected = i < game.keysCollected;
    ctx.strokeStyle = held ? PALETTE.gold : 'rgba(147,167,180,0.45)';
    ctx.fillStyle = held ? PALETTE.gold : 'rgba(147,167,180,0.25)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, y, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 5, y);
    ctx.lineTo(cx + 17, y);
    ctx.stroke();
    ctx.fillRect(cx + 12, y, 3, 6);
    ctx.fillRect(cx + 16, y, 3, 8);
    if (collected && !held) {
      ctx.fillStyle = PALETTE.inkDim;
      ctx.font = `11px ${SANS}`;
      ctx.fillText('used', cx - 6, y + 18);
    }
  }
  if (game.maze.keys.length === 0) {
    ctx.fillStyle = PALETTE.inkDim;
    ctx.font = `12px ${SANS}`;
    ctx.fillText('no locks on this depth', x + 52, y + 4);
  }
}

function drawGauge(ctx, x, y, width, label, share, color) {
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `600 11px ${SANS}`;
  ctx.fillText(label, x, y);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(clamp(share, 0, 1) * 100)}%`, x + width, y);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#16232f';
  ctx.beginPath();
  ctx.roundRect(x, y + 6, width, 10, 5);
  ctx.fill();
  if (share > 0.005) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y + 6, Math.max(10, width * clamp(share, 0, 1)), 10, 5);
    ctx.fill();
  }
}

function drawSidebarButtons(ctx, game) {
  const labels = { pause: 'Pause', restart: 'Restart', mute: isMuted() ? 'Unmute' : 'Mute', menu: 'Menu' };
  for (const button of sidebarButtons()) {
    drawButton(ctx, button, labels[button.id], false);
  }
}

export function drawButton(ctx, rect, label, primary) {
  ctx.fillStyle = primary ? '#8a5a1e' : '#16232f';
  ctx.strokeStyle = primary ? PALETTE.gold : PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.width, rect.height, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = primary ? '#ffe9bd' : PALETTE.ink;
  ctx.font = `600 15px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.width / 2, rect.y + rect.height / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function pointInRect(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.width
    && point.y >= rect.y && point.y <= rect.y + rect.height;
}

// ---- title screen --------------------------------------------------------

export function titleButtons(progress) {
  const cx = VIEW.width / 2;
  const buttons = [
    { id: 'start', x: cx - 170, y: 402, width: 340, height: 56 },
  ];
  LEVELS.forEach((level, i) => {
    buttons.push({
      id: `level-${i}`,
      x: cx - 268 + i * 68,
      y: 492,
      width: 60,
      height: 60,
      locked: i > progress.unlocked,
    });
  });
  return buttons;
}

export function drawTitle(ctx, game, time) {
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(4,8,15,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.textAlign = 'center';
  // Lantern glow behind the title.
  const glow = ctx.createRadialGradient(cx, 215, 10, cx, 215, 330);
  glow.addColorStop(0, 'rgba(255,184,92,0.28)');
  glow.addColorStop(1, 'rgba(255,184,92,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 340, 0, 680, 430);

  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 84px ${SERIF}`;
  ctx.fillText('LANTERNDEEP', cx, 228);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `italic 20px ${SERIF}`;
  ctx.fillText('Eight dark mazes. One lantern. Find the teal door before the oil runs thin.', cx, 268);

  ctx.font = `15px ${SANS}`;
  ctx.fillStyle = PALETTE.inkDim;
  const lines = [
    'Walk with WASD or arrows, sprint with Shift, or click a mapped cell to walk there.',
    'Fetch golden keys to open iron gates. Chalk (C) marks a junction; the compass (H)',
    'points the way for a few seconds, at a 5-second penalty. Oil flasks refill your light.',
    'Every run is timed and counted: beat par for three stars.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, 308 + i * 23));

  const buttons = titleButtons(game.progress);
  drawButton(ctx, buttons[0], game.progress.unlocked > 0 ? 'Continue the descent' : 'Begin the descent', true);
  ctx.textAlign = 'center';

  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `600 12px ${SANS}`;
  ctx.fillText('DEPTHS', cx, 482);
  for (const button of buttons.slice(1)) {
    const index = Number(button.id.split('-')[1]);
    ctx.fillStyle = button.locked ? 'rgba(16,26,38,0.85)' : '#16232f';
    ctx.strokeStyle = button.locked ? 'rgba(34,56,74,0.6)' : PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(button.x, button.y, button.width, button.height, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = button.locked ? 'rgba(147,167,180,0.4)' : PALETTE.ink;
    ctx.font = `700 20px ${SERIF}`;
    ctx.fillText(String(index + 1), button.x + button.width / 2, button.y + 27);
    const stars = game.progress.stars[index] || 0;
    ctx.font = `13px ${SANS}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(button.locked ? 'locked' : '★'.repeat(stars) + '☆'.repeat(3 - stars),
      button.x + button.width / 2, button.y + 48);
  }

  ctx.fillStyle = 'rgba(147,167,180,0.75)';
  ctx.font = `13px ${SANS}`;
  ctx.fillText('An original maze game. Sound on recommended — M mutes.', cx, 612);
  ctx.textAlign = 'left';
}

// ---- panels --------------------------------------------------------------

export function panelButtons(kind) {
  const cx = VIEW.width / 2;
  if (kind === 'cleared') {
    return [
      { id: 'next', x: cx - 250, y: 548, width: 230, height: 52 },
      { id: 'replay', x: cx + 20, y: 548, width: 230, height: 52 },
    ];
  }
  if (kind === 'campaign') {
    return [{ id: 'menu', x: cx - 130, y: 548, width: 260, height: 52 }];
  }
  return [
    { id: 'resume', x: cx - 250, y: 470, width: 230, height: 52 },
    { id: 'restart', x: cx + 20, y: 470, width: 230, height: 52 },
    { id: 'menu', x: cx - 130, y: 538, width: 260, height: 52 },
  ];
}

function drawPanelCard(ctx, title, subtitle) {
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(3,6,12,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(13,22,34,0.96)';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - 310, 168, 620, 470, 18);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 42px ${SERIF}`;
  ctx.fillText(title, cx, 238);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `italic 17px ${SERIF}`;
  ctx.fillText(subtitle, cx, 270);
}

function statRow(ctx, label, value, y, highlight = false) {
  const cx = VIEW.width / 2;
  ctx.font = `600 13px ${SANS}`;
  ctx.fillStyle = PALETTE.inkDim;
  ctx.textAlign = 'right';
  ctx.fillText(label, cx - 24, y);
  ctx.font = `700 22px ${MONO}`;
  ctx.fillStyle = highlight ? PALETTE.gold : PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.fillText(value, cx + 24, y);
  ctx.textAlign = 'center';
}

export function drawClearedPanel(ctx, game) {
  const result = game.lastResult;
  const cx = VIEW.width / 2;
  drawPanelCard(ctx, 'Depth cleared', `${game.level.name} — the lantern holds`);
  ctx.font = `44px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('★'.repeat(result.stars) + '☆'.repeat(3 - result.stars), cx, 332);
  statRow(ctx, 'TIME', formatTime(result.seconds), 384);
  statRow(ctx, 'PAR', formatTime(game.parSeconds), 420);
  statRow(ctx, 'STEPS', String(result.steps), 456);
  statRow(ctx, 'MAP EXPLORED', `${Math.round(result.exploredShare * 100)}%`, 492);
  statRow(ctx, 'SCORE', String(result.score), 528, true);
  const buttons = panelButtons('cleared');
  drawButton(ctx, buttons[0], game.levelIndex + 1 < LEVELS.length ? 'Next depth' : 'Finish', true);
  drawButton(ctx, buttons[1], 'Replay depth', false);
  ctx.textAlign = 'left';
}

export function drawCampaignPanel(ctx, game) {
  const cx = VIEW.width / 2;
  drawPanelCard(ctx, 'The heart is lit', 'Every depth of Lanterndeep, walked and mapped');
  const totalStars = game.progress.stars.reduce((sum, s) => sum + s, 0);
  ctx.font = `40px ${SANS}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`${totalStars} / ${LEVELS.length * 3} stars`, cx, 340);
  statRow(ctx, 'TOTAL SCORE', String(game.totalScore), 404, true);
  statRow(ctx, 'DEPTHS', `${LEVELS.length} of ${LEVELS.length}`, 448);
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `15px ${SANS}`;
  ctx.fillText('Replay any depth from the title screen to chase a faster lantern.', cx, 500);
  drawButton(ctx, panelButtons('campaign')[0], 'Back to the surface', true);
  ctx.textAlign = 'left';
}

export function drawPausePanel(ctx, game) {
  drawPanelCard(ctx, 'Paused', 'The dark waits with you');
  statRow(ctx, 'TIME', formatTime(game.time), 356);
  statRow(ctx, 'STEPS', String(game.player.steps), 400);
  statRow(ctx, 'MAP EXPLORED', `${Math.round(exploredShare(game) * 100)}%`, 444);
  const buttons = panelButtons('pause');
  drawButton(ctx, buttons[0], 'Resume', true);
  drawButton(ctx, buttons[1], 'Restart depth', false);
  drawButton(ctx, buttons[2], 'Title screen', false);
  ctx.textAlign = 'left';
}

export function drawToast(ctx, game) {
  if (game.messageTimer <= 0 || !game.message) return;
  const alpha = clamp(game.messageTimer / 0.4, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 17px ${SANS}`;
  const width = ctx.measureText(game.message).width + 36;
  const x = 24;
  const y = VIEW.height - 64;
  ctx.fillStyle = 'rgba(10,18,28,0.88)';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.roundRect(x, y, width, 42, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.message, x + 18, y + 22);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

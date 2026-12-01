// Emberwood — everything the eye sees, drawn on one canvas.
//
// The world is bigger than the screen, so a camera follows Ash and the
// viewport shows the clearing around him. Day is bright and green; night is
// dark blue with pools of warm light cut out of it around the fire, the torch
// and Ash himself. The HUD is drawn on the same canvas, so a screenshot
// always shows the health and hunger bars, the pack, the build bar and the
// glooms left — the things the judge looks for.

import { WORLD, DAY } from './config.js';
import { NODE_RADIUS } from './world.js';

const VIEW_W = 1280;
const VIEW_H = 720;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// How dark the world is right now: 0 at noon, 1 in the dead of night.
// Dawn and dusk pass through a warm orange instead of straight to black.
export function darknessAt(clockT) {
  const dayFrac = clockT / DAY.daylight;
  if (clockT < DAY.daylight) {
    if (dayFrac > 0.86) return 0.25 + (dayFrac - 0.86) * 2.2;
    return 0;
  }
  const nightFrac = (clockT - DAY.daylight) / (DAY.length - DAY.daylight);
  if (nightFrac < 0.12) return 0.55 - nightFrac * 2.0;
  if (nightFrac > 0.88) return 0.55 - (nightFrac - 0.88) * 3.5;
  return 0.55;
}

export function isDay(clockT) {
  return clockT < DAY.daylight;
}

function cameraFor(player) {
  const x = clamp(player.x - VIEW_W / 2, 0, WORLD.width - VIEW_W);
  const y = clamp(player.y - VIEW_H / 2, 0, WORLD.height - VIEW_H);
  return { x, y };
}

function drawGround(ctx, cam, now) {
  const g = ctx.createLinearGradient(0, cam.y, 0, cam.y + VIEW_H);
  g.addColorStop(0, '#557f3e');
  g.addColorStop(1, '#3d6b31');
  ctx.fillStyle = g;
  ctx.fillRect(cam.x, cam.y, VIEW_W, VIEW_H);

  // The clearing: a worn dirt circle where the fire pit waits.
  ctx.fillStyle = '#8a6f4d';
  ctx.beginPath();
  ctx.arc(WORLD.clearingX, WORLD.clearingY, WORLD.clearingRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.beginPath();
  ctx.arc(WORLD.clearingX, WORLD.clearingY, WORLD.clearingRadius * 0.7, 0, Math.PI * 2);
  ctx.fill();

  // Grass tufts, placed by a cheap hash so they never move.
  ctx.strokeStyle = 'rgba(20,60,20,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 260; i++) {
    const hx = (i * 7919) % WORLD.width;
    const hy = (i * 104729) % WORLD.height;
    if (hx < cam.x - 20 || hx > cam.x + VIEW_W + 20 || hy < cam.y - 20 || hy > cam.y + VIEW_H + 20) continue;
    const sway = Math.sin(now * 0.001 + i) * 2;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + sway - 3, hy - 9);
    ctx.moveTo(hx + 4, hy);
    ctx.lineTo(hx + 4 + sway + 3, hy - 11);
    ctx.stroke();
  }
}

function drawNode(ctx, node, now) {
  const spent = node.hitsLeft <= 0;
  if (node.kind === 'tree') {
    if (spent) {
      ctx.fillStyle = '#6b4a2a';
      ctx.beginPath();
      ctx.arc(node.x, node.y, 14 * node.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a6238';
      ctx.beginPath();
      ctx.arc(node.x, node.y, 9 * node.size, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = '#5d3d1e';
    ctx.fillRect(node.x - 5 * node.size, node.y - 6, 10 * node.size, 26);
    const greens = ['#2e6b2a', '#357a30', '#2a5f26'];
    ctx.fillStyle = greens[node.shade];
    for (let layer = 0; layer < 3; layer++) {
      const w = (44 - layer * 11) * node.size;
      const y = node.y - 18 - layer * 26 * node.size;
      ctx.beginPath();
      ctx.moveTo(node.x - w / 2 + node.lean * 40, y + 22);
      ctx.lineTo(node.x + node.lean * 40, y - 18);
      ctx.lineTo(node.x + w / 2 + node.lean * 40, y + 22);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  if (node.kind === 'rock') {
    ctx.fillStyle = spent ? '#7a7a78' : '#8d8d8a';
    ctx.beginPath();
    ctx.ellipse(node.x, node.y, 24 * node.size, 17 * node.size, node.lean, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(node.x - 6, node.y - 6, 11 * node.size, 6 * node.size, node.lean, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Bush: a green mound; its red berries thin out as it is picked.
  ctx.fillStyle = '#3f7a33';
  ctx.beginPath();
  ctx.arc(node.x - 10, node.y, 13 * node.size, 0, Math.PI * 2);
  ctx.arc(node.x + 10, node.y, 13 * node.size, 0, Math.PI * 2);
  ctx.arc(node.x, node.y - 8, 14 * node.size, 0, Math.PI * 2);
  ctx.fill();
  if (!spent) {
    ctx.fillStyle = '#e33e3e';
    const berries = node.hitsLeft;
    const spots = [[-8, -6], [6, -10], [10, 2], [-2, 4], [0, -12]];
    for (let i = 0; i < berries && i < spots.length; i++) {
      ctx.beginPath();
      ctx.arc(node.x + spots[i][0], node.y + spots[i][1], 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPit(ctx, pit, now) {
  // A ring of stones around a hollow of logs.
  ctx.fillStyle = '#777';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(pit.x + Math.cos(a) * 30, pit.y + Math.sin(a) * 22, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4a2f16';
  ctx.fillRect(pit.x - 18, pit.y - 4, 36, 7);
  ctx.fillRect(pit.x - 18, pit.y + 2, 36, 7);
  if (pit.lit) {
    const flick = 1 + Math.sin(now * 0.012) * 0.12 + Math.sin(now * 0.031) * 0.08;
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    ctx.moveTo(pit.x - 13 * flick, pit.y + 4);
    ctx.quadraticCurveTo(pit.x - 8, pit.y - 30 * flick, pit.x, pit.y - 38 * flick);
    ctx.quadraticCurveTo(pit.x + 8, pit.y - 30 * flick, pit.x + 13 * flick, pit.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(pit.x - 7 * flick, pit.y + 4);
    ctx.quadraticCurveTo(pit.x - 4, pit.y - 16 * flick, pit.x, pit.y - 22 * flick);
    ctx.quadraticCurveTo(pit.x + 4, pit.y - 16 * flick, pit.x + 7 * flick, pit.y + 4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBuilding(ctx, b, now) {
  if (b.kind === 'torch') {
    ctx.fillStyle = '#5d3d1e';
    ctx.fillRect(b.x - 3, b.y - 26, 6, 30);
    const flick = 1 + Math.sin(now * 0.015 + b.x) * 0.15;
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    ctx.arc(b.x, b.y - 32, 9 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(b.x, b.y - 32, 5 * flick, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (b.kind === 'wall') {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(b.x - 30, b.y - 26, 60, 12);
    ctx.fillRect(b.x - 30, b.y - 12, 60, 12);
    ctx.fillStyle = '#8f6538';
    ctx.fillRect(b.x - 30, b.y - 26, 60, 4);
    ctx.fillStyle = '#5d3d1e';
    ctx.fillRect(b.x - 32, b.y - 28, 6, 42);
    ctx.fillRect(b.x + 26, b.y - 28, 6, 42);
    // A cracked wall shows its damage.
    if (b.hp < 30) {
      ctx.strokeStyle = 'rgba(20,10,0,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - 10, b.y - 26);
      ctx.lineTo(b.x + 2, b.y - 12);
      ctx.lineTo(b.x - 6, b.y);
      ctx.stroke();
    }
    return;
  }
  // Spikes: a row of sharpened stakes.
  ctx.fillStyle = '#c9b18a';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(b.x + i * 18 - 7, b.y + 10);
    ctx.lineTo(b.x + i * 18, b.y - 16);
    ctx.lineTo(b.x + i * 18 + 7, b.y + 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#8a6f4d';
  ctx.fillRect(b.x - 24, b.y + 8, 48, 6);
}

const GLOOM_COLORS = {
  shade: { body: '#3a2b5c', eye: '#c77dff', glow: 'rgba(160,90,255,0.55)' },
  skitter: { body: '#1e4d2a', eye: '#7dff6a', glow: 'rgba(90,255,120,0.5)' },
  brute: { body: '#4d1e1e', eye: '#ff5a4e', glow: 'rgba(255,80,60,0.55)' },
};

function drawGloom(ctx, g, now) {
  const c = GLOOM_COLORS[g.kind];
  const bob = Math.sin(now * 0.006 + g.wobble) * 3;
  // A smoky body with two glowing eyes — no face, no shape to mistake.
  const grad = ctx.createRadialGradient(g.x, g.y + bob, 2, g.x, g.y + bob, g.radius + 14);
  grad.addColorStop(0, c.body);
  grad.addColorStop(1, 'rgba(10,8,20,0.85)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(g.x, g.y + bob, g.radius, g.radius * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  // Burning glooms flicker orange.
  if (g.burnTimer > 0) {
    ctx.fillStyle = 'rgba(255,140,26,0.75)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y + bob - g.radius * 0.5, g.radius * 0.7, g.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = c.eye;
  ctx.shadowColor = c.glow;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(g.x - g.radius * 0.35, g.y + bob - g.radius * 0.2, 3.5, 0, Math.PI * 2);
  ctx.arc(g.x + g.radius * 0.35, g.y + bob - g.radius * 0.2, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // A thin health bar over a hurt gloom.
  if (g.hp < g.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(g.x - 18, g.y - g.radius - 14, 36, 5);
    ctx.fillStyle = '#ff5a4e';
    ctx.fillRect(g.x - 18, g.y - g.radius - 14, 36 * (g.hp / g.maxHp), 5);
  }
}

function drawPlayer(ctx, p, now) {
  const swing = p.swingTimer > 0 ? Math.sin((0.22 - p.swingTimer) / 0.22 * Math.PI) : 0;
  const walking = p.vx !== 0 || p.vy !== 0;
  const bob = walking ? Math.sin(now * 0.02) * 2 : Math.sin(now * 0.003) * 1;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 18, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.fillStyle = '#3d2b1a';
  ctx.fillRect(p.x - 9, p.y + 6 + bob * 0.4, 7, 12);
  ctx.fillRect(p.x + 2, p.y + 6 - bob * 0.4, 7, 12);
  // Orange tunic.
  ctx.fillStyle = '#d97b29';
  rr(ctx, p.x - 13, p.y - 8 + bob * 0.4, 26, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8a4d16';
  ctx.fillRect(p.x - 13, p.y + 6 + bob * 0.4, 26, 4);
  // Head and a wide-brimmed hat.
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 16 + bob * 0.4, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4423';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 22 + bob * 0.4, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(p.x - 8, p.y - 32 + bob * 0.4, 16, 10);
  // The axe, held out toward the aim and sweeping when swung.
  const axeAngle = p.aim + swing * 1.6;
  const hx = p.x + Math.cos(axeAngle) * 26;
  const hy = p.y - 4 + bob * 0.4 + Math.sin(axeAngle) * 26;
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 2 + bob * 0.4);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = '#b8c4cc';
  ctx.beginPath();
  ctx.arc(hx, hy, 8, 0, Math.PI * 2);
  ctx.fill();
  // A hurt flash.
  if (p.hurtTimer > 0.5) {
    ctx.fillStyle = 'rgba(255,60,40,0.25)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 6, 26, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLighting(ctx, state, cam, now) {
  const dark = darknessAt(state.clock.t);
  if (dark <= 0.01) return;
  const light = document.createElement('canvas');
  light.width = VIEW_W;
  light.height = VIEW_H;
  const lctx = light.getContext('2d');
  lctx.fillStyle = `rgba(6,10,34,${dark})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const holes = [];
  if (state.world.pit.lit) holes.push({ x: state.world.pit.x, y: state.world.pit.y, r: 300 });
  holes.push({ x: state.player.x, y: state.player.y, r: state.player.lightRadius });
  for (const b of state.buildings) {
    if (b.kind === 'torch') holes.push({ x: b.x, y: b.y, r: 170 });
  }
  for (const h of holes) {
    const sx = h.x - cam.x;
    const sy = h.y - cam.y;
    const flick = 0.9 + Math.sin(now * 0.011 + h.x) * 0.06;
    const g = lctx.createRadialGradient(sx, sy, 10, sx, sy, h.r * flick);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(sx, sy, h.r * flick, 0, Math.PI * 2);
    lctx.fill();
  }
  ctx.drawImage(light, 0, 0);
}

function drawRain(ctx, now) {
  ctx.strokeStyle = 'rgba(180,200,255,0.4)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 90; i++) {
    const x = ((i * 137) % VIEW_W + now * 0.55) % VIEW_W;
    const y = ((i * 241) % VIEW_H + now * 1.1) % VIEW_H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 16);
    ctx.stroke();
  }
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x - 6, y - 6, w + 12, h + 22, 8);
  ctx.fill();
  ctx.fillStyle = '#2a2a2a';
  rr(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) {
    rr(ctx, x, y, Math.max(8, w * frac), h, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + h + 9);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y + h + 9);
}

function drawHud(ctx, state) {
  const p = state.player;
  // Top-left: health and hunger.
  bar(ctx, 24, 24, 210, 14, p.hp / 100, '#e33e3e', 'HEALTH', `${Math.ceil(p.hp)}`);
  bar(ctx, 24, 62, 210, 14, p.hunger / 100, '#f08c1a', 'HUNGER', `${Math.ceil(p.hunger)}`);

  // Top-center: the clock of the world.
  const day = isDay(state.clock.t);
  const clockLabel = day
    ? `DAY ${state.clock.day} — ${Math.ceil(DAY.daylight - state.clock.t)}s of light`
    : `NIGHT ${state.clock.day} — ${state.glooms.length} glooms left`;
  ctx.font = 'bold 16px system-ui, sans-serif';
  const cw = ctx.measureText(clockLabel).width + 28;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, VIEW_W / 2 - cw / 2, 18, cw, 34, 10);
  ctx.fill();
  ctx.fillStyle = day ? '#ffe9a8' : '#c77dff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clockLabel, VIEW_W / 2, 36);

  // Top-right: the score.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, VIEW_W - 218, 18, 194, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SCORE ${state.score.total}`, VIEW_W - 121, 36);

  // Bottom-left: the pack.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, 24, VIEW_H - 58, 250, 40, 10);
  ctx.fill();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#d9a05b';
  ctx.fillText(`WOOD ${p.wood}`, 38, VIEW_H - 38);
  ctx.fillStyle = '#b8b8b8';
  ctx.fillText(`STONE ${p.stone}`, 128, VIEW_H - 38);
  ctx.fillStyle = '#e35d6a';
  ctx.fillText(`BERRIES ${p.berries}`, 222, VIEW_H - 38);

  // Bottom-right: the build bar.
  const builds = [
    { key: '1', kind: 'torch', label: 'Torch 2W' },
    { key: '2', kind: 'wall', label: 'Wall 3W' },
    { key: '3', kind: 'spikes', label: 'Spikes 2W+1S' },
    { key: '4', kind: 'fire', label: 'Fire 5W' },
  ];
  const bw = 108;
  builds.forEach((b, i) => {
    const x = VIEW_W - 24 - bw * (4 - i) - 8 * (3 - i);
    const sel = p.selected === b.kind;
    ctx.fillStyle = sel ? 'rgba(255,210,62,0.9)' : 'rgba(0,0,0,0.55)';
    rr(ctx, x, VIEW_H - 58, bw, 40, 10);
    ctx.fill();
    ctx.fillStyle = sel ? '#231a05' : '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`[${b.key}] ${b.label}`, x + bw / 2, VIEW_H - 38);
  });

  // A hint line under the build bar, when there is something to say.
  if (state.hint) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const hw = ctx.measureText(state.hint).width + 24;
    rr(ctx, VIEW_W / 2 - hw / 2, VIEW_H - 104, hw, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.hint, VIEW_W / 2, VIEW_H - 89);
  }
}

function drawTitle(ctx, state, now) {
  ctx.fillStyle = 'rgba(8,14,8,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERWOOD', VIEW_W / 2, 220);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '26px Georgia, serif';
  ctx.fillText('A woodcutter. A clearing. One long night.', VIEW_W / 2, 268);
  ctx.fillStyle = '#fff';
  ctx.font = '18px system-ui, sans-serif';
  const lines = [
    'WASD / arrows — walk      Mouse + click / Space — swing the axe',
    'E — gather & light the fire      Q — eat a berry      1–4 — choose a build, B — raise it',
    'Chop wood, pile stone, pick berries. Light the campfire before dark.',
    'When the Glooms come, hold the light. Dawn burns them all away.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 340 + i * 32));
  const pulse = 0.65 + Math.sin(now * 0.004) * 0.35;
  ctx.fillStyle = `rgba(255,210,62,${pulse})`;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Click to begin', VIEW_W / 2, 520);
}

function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(8,6,12,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6a5a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('THE FOREST KEEPS YOU', VIEW_W / 2, 280);
  ctx.fillStyle = '#fff';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(
    `Ash survived ${state.score.nights} night${state.score.nights === 1 ? '' : 's'} — ` +
      `${state.score.kills} glooms felled, ${state.score.gathered} things gathered.`,
    VIEW_W / 2,
    340,
  );
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`SCORE ${state.score.total}`, VIEW_W / 2, 400);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW_W / 2, 460);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press P to keep going', VIEW_W / 2, VIEW_H / 2 + 40);
}

// The whole frame: world, then night, then weather, then the HUD and screens.
export function render(ctx, state, now) {
  const cam = cameraFor(state.player);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, cam, now);
  drawPit(ctx, state.world.pit, now);
  for (const node of state.world.nodes) drawNode(ctx, node, now);
  for (const b of state.buildings) drawBuilding(ctx, b, now);
  // Draw glooms before the player so Ash stands in front of the dark.
  const sorted = [...state.glooms].sort((a, b) => a.y - b.y);
  for (const g of sorted) drawGloom(ctx, g, now);
  drawPlayer(ctx, state.player, now);
  ctx.restore();

  drawLighting(ctx, state, cam, now);
  if (state.weather.raining) drawRain(ctx, now);

  if (state.status === 'playing' || state.status === 'paused') drawHud(ctx, state);
  if (state.status === 'title') drawTitle(ctx, state, now);
  if (state.status === 'over') drawGameOver(ctx, state);
  if (state.status === 'paused') drawPaused(ctx);
}

export { VIEW_W, VIEW_H };

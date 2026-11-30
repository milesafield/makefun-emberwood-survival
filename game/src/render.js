// Drawing only: the world's state and the current screen in, pixels out. The camera shows a
// 1280x720 window of the 2048x1440 clearing and follows the player. Night is a darkness overlay
// with holes punched for every light, so the campfire genuinely pushes the dark back. Rain, when
// a night brings it, falls as slanted streaks over the whole view. Text that holds a number is
// rebuilt only when the number changes, so a frame allocates nothing.

import { BUILD, DAY_END, DUSK_END, ENEMY, FIRE, PALETTE, PLAYER, VIEW, WORLD } from './config.js';
import { gloomsLeft } from './enemies.js';
import { CENTRE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const TITLE_FONT = 'Georgia, "Times New Roman", serif';

/** Darkness of the night overlay at each part of the cycle (0 = day, 1 = deep night). */
function darknessAt(timeOfDay) {
  if (timeOfDay < DAY_END) return 0;
  if (timeOfDay < DUSK_END) return ((timeOfDay - DAY_END) / (DUSK_END - DAY_END)) * 0.3;
  return 0.3 + ((timeOfDay - DUSK_END) / (1 - DUSK_END)) * 0.48;
}

/** Sky tint over the world at each part of the cycle: [colour, alpha]. */
function tintAt(timeOfDay) {
  if (timeOfDay < DAY_END) return ['#ffd76a', 0.05];
  if (timeOfDay < DUSK_END) return ['#ff7a2e', 0.13];
  return ['#2a3f8f', 0.16];
}

/** A deterministic hash of an integer, for stable rain-drop placement. */
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lightCtx = lightCanvas.getContext('2d');
  const ground = document.createElement('canvas');
  ground.width = WORLD.width;
  ground.height = WORLD.height;
  const scoreLabel = cachedLabel('Score ');
  const dayLabel = cachedLabel('Day ');
  const nightLabel = cachedLabel('Night ');
  const gloomsLabel = cachedLabel('Glooms left: ');
  const woodLabel = cachedLabel('');
  const stoneLabel = cachedLabel('');
  const berryLabel = cachedLabel('');
  const bestLabel = cachedLabel('Best ');
  const finalLabel = cachedLabel('Score ');
  const fonts = new Map();

  // The ground, painted once: grass mottling, a dirt clearing at the campfire, and a dark
  // treeline hemming the world in. Trees and rocks are entities, drawn over this.
  (function paintGround() {
    const g = ground.getContext('2d');
    let seed = 1337;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    g.fillStyle = PALETTE.grassDay;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    for (let i = 0; i < 5200; i += 1) {
      const x = rand() * WORLD.width;
      const y = rand() * WORLD.height;
      g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,220,0.05)';
      g.fillRect(x, y, 3 + rand() * 7, 2 + rand() * 4);
    }
    for (let i = 0; i < 260; i += 1) {
      const x = rand() * WORLD.width;
      const y = rand() * WORLD.height;
      g.fillStyle = 'rgba(120,160,90,0.25)';
      g.beginPath();
      g.arc(x, y, 4 + rand() * 10, 0, Math.PI * 2);
      g.fill();
    }
    // Dirt clearing around the campfire.
    const dirt = g.createRadialGradient(CENTRE.x, CENTRE.y, 10, CENTRE.x, CENTRE.y, 210);
    dirt.addColorStop(0, PALETTE.dirt);
    dirt.addColorStop(0.7, '#5d4a33');
    dirt.addColorStop(1, 'rgba(93,74,51,0)');
    g.fillStyle = dirt;
    g.beginPath();
    g.arc(CENTRE.x, CENTRE.y, 210, 0, Math.PI * 2);
    g.fill();
    // Stone ring around the fire pit.
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      g.fillStyle = PALETTE.rockDark;
      g.beginPath();
      g.arc(CENTRE.x + Math.cos(a) * 34, CENTRE.y + Math.sin(a) * 34, 7, 0, Math.PI * 2);
      g.fill();
    }
    // Dark treeline at the edges: the forest hems the clearing in.
    g.fillStyle = 'rgba(10,26,16,0.55)';
    g.fillRect(0, 0, WORLD.width, 46);
    g.fillRect(0, WORLD.height - 46, WORLD.width, 46);
    g.fillRect(0, 0, 46, WORLD.height);
    g.fillRect(WORLD.width - 46, 0, 46, WORLD.height);
    for (let i = 0; i < 240; i += 1) {
      const edge = Math.floor(rand() * 4);
      const x = edge < 2 ? rand() * WORLD.width : edge === 2 ? rand() * 40 : WORLD.width - rand() * 40;
      const y = edge < 2 ? (edge === 0 ? rand() * 40 : WORLD.height - rand() * 40) : rand() * WORLD.height;
      g.fillStyle = rand() < 0.5 ? PALETTE.pineDark : '#16281c';
      g.beginPath();
      g.moveTo(x, y - 26 - rand() * 20);
      g.lineTo(x - 16, y + 8);
      g.lineTo(x + 16, y + 8);
      g.closePath();
      g.fill();
    }
  })();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, font) {
    const key = `${size}:${font ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${font ?? FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.hudPanel;
    roundRect(x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 2;
    context.stroke();
  }

  function bar(x, y, w, h, frac, color, back) {
    context.fillStyle = back ?? 'rgba(0,0,0,0.55)';
    roundRect(x, y, w, h, h / 2);
    context.fill();
    if (frac > 0) {
      context.fillStyle = color;
      roundRect(x + 2, y + 2, Math.max(6, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2);
      context.fill();
    }
  }

  function updateCamera(state) {
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
    camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, state.player.x - VIEW.width / 2)) + shakeX;
    camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, state.player.y - VIEW.height / 2)) + shakeY;
  }

  function drawTree(tree, time) {
    const sway = Math.sin(time * 0.9 + tree.sway) * 3 + (tree.shake > 0 ? Math.sin(time * 40) * 4 : 0);
    const s = tree.size;
    context.fillStyle = PALETTE.trunk;
    context.fillRect(tree.x - 5 * s, tree.y - 6, 10 * s, 22);
    context.fillStyle = PALETTE.pineDark;
    context.beginPath();
    context.moveTo(tree.x + sway - 34 * s, tree.y - 6);
    context.lineTo(tree.x + sway, tree.y - 78 * s);
    context.lineTo(tree.x + sway + 34 * s, tree.y - 6);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.pine;
    context.beginPath();
    context.moveTo(tree.x + sway - 27 * s, tree.y - 26);
    context.lineTo(tree.x + sway, tree.y - 96 * s);
    context.lineTo(tree.x + sway + 27 * s, tree.y - 26);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.pineLight;
    context.beginPath();
    context.moveTo(tree.x + sway - 18 * s, tree.y - 48);
    context.lineTo(tree.x + sway, tree.y - 104 * s);
    context.lineTo(tree.x + sway + 18 * s, tree.y - 48);
    context.closePath();
    context.fill();
  }

  function drawRock(rock) {
    const wob = rock.shake > 0 ? Math.sin(rock.shake * 60) * 3 : 0;
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.ellipse(rock.x + wob, rock.y + 4, 26 * rock.size, 14 * rock.size, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.ellipse(rock.x + wob - 3, rock.y - 2, 22 * rock.size, 15 * rock.size, -0.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.25)';
    context.beginPath();
    context.ellipse(rock.x + wob - 8, rock.y - 8, 8 * rock.size, 4 * rock.size, -0.3, 0, Math.PI * 2);
    context.fill();
  }

  function drawBush(bush) {
    const wob = bush.shake > 0 ? Math.sin(bush.shake * 60) * 3 : 0;
    context.fillStyle = '#24512b';
    context.beginPath();
    context.arc(bush.x + wob - 10, bush.y, 16 * bush.size, 0, Math.PI * 2);
    context.arc(bush.x + wob + 10, bush.y, 16 * bush.size, 0, Math.PI * 2);
    context.arc(bush.x + wob, bush.y - 10, 17 * bush.size, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.bush;
    context.beginPath();
    context.arc(bush.x + wob, bush.y - 4, 15 * bush.size, 0, Math.PI * 2);
    context.fill();
    if (bush.alive) {
      context.fillStyle = PALETTE.berry;
      const dots = [[-8, -6], [6, -10], [10, 2], [-2, 4], [0, -12]];
      for (const [dx, dy] of dots) {
        context.beginPath();
        context.arc(bush.x + wob + dx * bush.size, bush.y + dy * bush.size, 3.4, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawFire(fire, time) {
    // Stone ring is on the ground; draw logs, then the flame.
    context.strokeStyle = '#3a2a1a';
    context.lineWidth = 7;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(fire.x - 16, fire.y + 6);
    context.lineTo(fire.x + 16, fire.y - 6);
    context.moveTo(fire.x + 16, fire.y + 6);
    context.lineTo(fire.x - 16, fire.y - 6);
    context.stroke();
    if (!fire.lit) {
      text('unlit', fire.x, fire.y - 26, 13, PALETTE.hudMuted, 'center');
      return;
    }
    const flick = Math.sin(time * 11 + fire.flicker) * 0.5 + Math.sin(time * 23 + fire.flicker * 2) * 0.3;
    const h = 34 + flick * 5;
    const flame = (scale, color) => {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(fire.x - 13 * scale, fire.y + 4);
      context.quadraticCurveTo(fire.x - 15 * scale, fire.y - h * scale, fire.x + flick * 2, fire.y - h * 1.25 * scale);
      context.quadraticCurveTo(fire.x + 15 * scale, fire.y - h * scale, fire.x + 13 * scale, fire.y + 4);
      context.closePath();
      context.fill();
    };
    flame(1, PALETTE.fireEdge);
    flame(0.72, PALETTE.fireMid);
    flame(0.45, PALETTE.fireCore);
    // Fuel pips under the fire: one pip per 25 fuel, up to four.
    const pips = Math.ceil(fire.fuel / 25);
    for (let i = 0; i < 4; i += 1) {
      context.fillStyle = i < pips ? PALETTE.fireMid : 'rgba(255,255,255,0.18)';
      context.fillRect(fire.x - 18 + i * 10, fire.y + 14, 8, 4);
    }
  }

  function drawTorch(torch, time) {
    const flick = Math.sin(time * 13 + torch.flicker) * 0.5;
    context.fillStyle = '#4a3220';
    context.fillRect(torch.x - 3, torch.y - 2, 6, 16);
    const h = 16 + flick * 2;
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(torch.x - 6, torch.y - 2);
    context.quadraticCurveTo(torch.x - 7, torch.y - h, torch.x, torch.y - h - 6);
    context.quadraticCurveTo(torch.x + 7, torch.y - h, torch.x + 6, torch.y - 2);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.arc(torch.x, torch.y - 7, 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawWall(wall) {
    context.fillStyle = '#5d4126';
    context.fillRect(wall.x - 26, wall.y - 18, 52, 30);
    context.fillStyle = '#7a5230';
    context.fillRect(wall.x - 26, wall.y - 18, 52, 8);
    context.strokeStyle = 'rgba(0,0,0,0.35)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(wall.x - 26, wall.y - 4);
    context.lineTo(wall.x + 26, wall.y - 4);
    context.moveTo(wall.x, wall.y - 18);
    context.lineTo(wall.x, wall.y + 12);
    context.stroke();
    if (wall.hp < wall.maxHp) {
      bar(wall.x - 22, wall.y - 28, 44, 6, wall.hp / wall.maxHp, '#e5534b');
    }
  }

  function drawSpikes(spike) {
    context.fillStyle = '#3a2a1a';
    context.beginPath();
    context.ellipse(spike.x, spike.y + 6, 24, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.axeHead;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(spike.x + i * 14 - 6, spike.y + 8);
      context.lineTo(spike.x + i * 14, spike.y - 12);
      context.lineTo(spike.x + i * 14 + 6, spike.y + 8);
      context.closePath();
      context.fill();
    }
  }

  function drawPlayer(player, time) {
    const bob = player.moving ? Math.sin(player.walkT * 12) * 2.5 : Math.sin(time * 2) * 1;
    const blink = player.invuln > 0 && Math.floor(time * 12) % 2 === 0;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(player.x, player.y + 14, 15, 5, 0, 0, Math.PI * 2);
    context.fill();
    // The swing arc: a fading swoosh in front of the player while the axe is mid-swing.
    if (player.swingAnim > 0) {
      const progress = 1 - player.swingAnim / 0.22;
      const alpha = 0.35 * (1 - progress);
      context.fillStyle = `rgba(255,240,200,${alpha})`;
      context.beginPath();
      context.moveTo(player.x, player.y);
      context.arc(player.x, player.y, PLAYER.swingRange, player.swingAim - 1.0, player.swingAim + 1.0);
      context.closePath();
      context.fill();
    }
    if (blink) context.globalAlpha = 0.45;
    // Cloak.
    context.fillStyle = PALETTE.playerCloakDark;
    context.beginPath();
    context.moveTo(player.x - 15, player.y + 13);
    context.quadraticCurveTo(player.x - 17, player.y - 8, player.x, player.y - 16 + bob);
    context.quadraticCurveTo(player.x + 17, player.y - 8, player.x + 15, player.y + 13);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(player.x - 12, player.y + 12);
    context.quadraticCurveTo(player.x - 13, player.y - 6, player.x, player.y - 13 + bob);
    context.quadraticCurveTo(player.x + 13, player.y - 6, player.x + 12, player.y + 12);
    context.closePath();
    context.fill();
    // Hood and face.
    context.fillStyle = PALETTE.playerCloakDark;
    context.beginPath();
    context.arc(player.x, player.y - 12 + bob, 10, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerSkin;
    context.beginPath();
    context.arc(player.x + player.facing * 3, player.y - 11 + bob, 6.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerHair;
    context.beginPath();
    context.arc(player.x + player.facing * 2, player.y - 14 + bob, 6.5, Math.PI, Math.PI * 2);
    context.fill();
    // The axe, raised while swinging.
    const aim = player.swingAim;
    const swing = player.swingAnim > 0 ? Math.sin((0.22 - player.swingAnim) / 0.22 * Math.PI) : 0;
    const ax = player.x + Math.cos(aim) * (26 + swing * 14);
    const ay = player.y - 4 + Math.sin(aim) * (26 + swing * 14) + bob;
    context.strokeStyle = PALETTE.axeWood;
    context.lineWidth = 4;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(player.x + player.facing * 6, player.y + bob);
    context.lineTo(ax, ay);
    context.stroke();
    context.fillStyle = PALETTE.axeHead;
    context.beginPath();
    context.arc(ax, ay, 7, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
  }

  function drawEnemy(enemy, time) {
    const wob = Math.sin(enemy.wobble) * 2;
    const flash = enemy.hitFlash > 0;
    const burn = enemy.burn > 0;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(enemy.x, enemy.y + enemy.radius * 0.7, enemy.radius, enemy.radius * 0.35, 0, 0, Math.PI * 2);
    context.fill();
    const body = flash ? '#5a4a7a' : burn ? '#4a2a1a' : PALETTE.shade;
    context.fillStyle = body;
    context.beginPath();
    context.moveTo(enemy.x - enemy.radius, enemy.y + enemy.radius * 0.6);
    context.quadraticCurveTo(enemy.x - enemy.radius - 3, enemy.y - enemy.radius * 0.4 + wob, enemy.x, enemy.y - enemy.radius - 4 + wob);
    context.quadraticCurveTo(enemy.x + enemy.radius + 3, enemy.y - enemy.radius * 0.4 + wob, enemy.x + enemy.radius, enemy.y + enemy.radius * 0.6);
    context.quadraticCurveTo(enemy.x, enemy.y + enemy.radius * 0.9, enemy.x - enemy.radius, enemy.y + enemy.radius * 0.6);
    context.closePath();
    context.fill();
    if (enemy.type === 'brute') {
      context.fillStyle = body;
      context.beginPath();
      context.moveTo(enemy.x - enemy.radius + 4, enemy.y - enemy.radius * 0.7);
      context.lineTo(enemy.x - enemy.radius - 6, enemy.y - enemy.radius * 1.4);
      context.lineTo(enemy.x - enemy.radius + 10, enemy.y - enemy.radius * 0.9);
      context.closePath();
      context.moveTo(enemy.x + enemy.radius - 4, enemy.y - enemy.radius * 0.7);
      context.lineTo(enemy.x + enemy.radius + 6, enemy.y - enemy.radius * 1.4);
      context.lineTo(enemy.x + enemy.radius - 10, enemy.y - enemy.radius * 0.9);
      context.closePath();
      context.fill();
    }
    // Glowing eyes: violet for shades, red for skitters, amber for brutes.
    const eyeColor = enemy.type === 'shade' ? PALETTE.shadeEye : enemy.type === 'skitter' ? PALETTE.skitterEye : PALETTE.bruteEye;
    const eyeY = enemy.y - enemy.radius * 0.25 + wob * 0.5;
    const eyeGap = enemy.radius * 0.42;
    context.fillStyle = eyeColor;
    context.beginPath();
    context.arc(enemy.x - eyeGap, eyeY, enemy.type === 'brute' ? 4 : 3, 0, Math.PI * 2);
    context.arc(enemy.x + eyeGap, eyeY, enemy.type === 'brute' ? 4 : 3, 0, Math.PI * 2);
    context.fill();
    if (burn) {
      context.fillStyle = `rgba(255,140,46,${0.35 + Math.sin(time * 20) * 0.15})`;
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius * 0.9, 0, Math.PI * 2);
      context.fill();
    }
    if (enemy.hp < enemy.maxHp) {
      bar(enemy.x - enemy.radius, enemy.y - enemy.radius - 12, enemy.radius * 2, 5, enemy.hp / enemy.maxHp, '#c9b8ff');
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'ember') {
        context.fillStyle = `rgba(255,179,71,${a})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'spark') {
        context.fillStyle = `rgba(255,220,120,${a})`;
        context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.kind === 'poof') {
        context.fillStyle = `rgba(180,160,220,${a * 0.7})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'chip') {
        context.fillStyle = `rgba(122,82,48,${a})`;
        context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
      } else if (p.kind === 'stone') {
        context.fillStyle = `rgba(160,165,172,${a})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = `rgba(229,72,77,${a})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.font = 'bold 15px system-ui, sans-serif';
    context.textAlign = 'center';
    for (const f of state.floaters) {
      context.globalAlpha = Math.min(1, f.life);
      context.fillStyle = f.color;
      context.fillText(f.text, f.x, f.y);
    }
    context.globalAlpha = 1;
  }

  function drawFog(state, time) {
    context.fillStyle = 'rgba(200,215,235,0.05)';
    for (let i = 0; i < 6; i += 1) {
      const x = ((i * 397 + time * 9) % (WORLD.width + 500)) - 250;
      const y = 200 + ((i * 263) % (WORLD.height - 400));
      context.beginPath();
      context.ellipse(x, y, 220, 46, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFireflies(state, time) {
    if (state.phase === 'day') return;
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const f of state.fireflies) {
      const glow = 0.35 + Math.sin(time * 2 + f.phase) * 0.3;
      if (glow <= 0.05) continue;
      const x = f.x + Math.sin(time * f.speed + f.phase) * 26;
      const y = f.y + Math.cos(time * f.speed * 0.8 + f.phase) * 18;
      const grad = context.createRadialGradient(x, y, 0, x, y, 12);
      grad.addColorStop(0, `rgba(190,255,140,${glow})`);
      grad.addColorStop(1, 'rgba(190,255,140,0)');
      context.fillStyle = grad;
      context.beginPath();
      context.arc(x, y, 12, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  /** Rain streaks over the view, slanted and falling, when the night rains. */
  function drawRain(state, time) {
    if (state.rain <= 0) return;
    const count = Math.floor(90 * state.rain);
    context.save();
    context.strokeStyle = PALETTE.rain;
    context.lineWidth = 1.5;
    context.globalAlpha = 0.35 * state.rain;
    context.beginPath();
    for (let i = 0; i < count; i += 1) {
      const x = view.x + (((hash01(i * 3 + 1) * (VIEW.width + 120) + time * 260) % (VIEW.width + 120)) - 60) * view.scale;
      const y = view.y + (((hash01(i * 3 + 2) * (VIEW.height + 60) + time * 520) % (VIEW.height + 60)) - 30) * view.scale;
      context.moveTo(x, y);
      context.lineTo(x - 5 * view.scale, y + 16 * view.scale);
    }
    context.stroke();
    context.restore();
  }

  function drawLighting(state) {
    const dark = darknessAt(state.timeOfDay);
    if (dark <= 0.01) return;
    lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.fillStyle = `rgba(4,7,24,${dark})`;
    lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, radius) => {
      const sx = x - camera.x;
      const sy = y - camera.y;
      if (sx < -radius || sx > VIEW.width + radius || sy < -radius || sy > VIEW.height + radius) return;
      const grad = lightCtx.createRadialGradient(sx, sy, radius * 0.15, sx, sy, radius);
      grad.addColorStop(0, 'rgba(255,255,255,0.98)');
      grad.addColorStop(0.6, 'rgba(255,255,255,0.75)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      lightCtx.fillStyle = grad;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, radius, 0, Math.PI * 2);
      lightCtx.fill();
    };
    for (const fire of state.fires) {
      if (fire.lit) hole(fire.x, fire.y, fire.radius * (0.95 + Math.sin(state.time * 9 + fire.flicker) * 0.05));
    }
    for (const torch of state.torches) hole(torch.x, torch.y - 6, torch.radius * 0.95);
    // A small pool of light around the player so they are never blind.
    hole(state.player.x, state.player.y, 95);
    context.drawImage(lightCanvas, view.x, view.y, VIEW.width * view.scale, VIEW.height * view.scale);
  }

  function drawGlow(state, time) {
    if (state.phase === 'day') return;
    context.save();
    context.globalCompositeOperation = 'lighter';
    const glow = (x, y, radius, color, alpha) => {
      const sx = view.x + (x - camera.x) * view.scale;
      const sy = view.y + (y - camera.y) * view.scale;
      const grad = context.createRadialGradient(sx, sy, 0, sx, sy, radius * view.scale);
      grad.addColorStop(0, color.replace('A', String(alpha)));
      grad.addColorStop(1, color.replace('A', '0'));
      context.fillStyle = grad;
      context.beginPath();
      context.arc(sx, sy, radius * view.scale, 0, Math.PI * 2);
      context.fill();
    };
    for (const fire of state.fires) {
      if (!fire.lit) continue;
      const pulse = 0.55 + Math.sin(time * 8 + fire.flicker) * 0.1;
      glow(fire.x, fire.y - 10, fire.radius * 0.8, 'rgba(255,140,46,A)', pulse * 0.5);
    }
    for (const torch of state.torches) {
      glow(torch.x, torch.y - 6, torch.radius * 0.7, 'rgba(255,160,60,A)', 0.4);
    }
    context.restore();
  }

  function drawGhost(state, ui) {
    if (!ui.selectedBuild || !ui.mouseWorld) return;
    const key = ui.selectedBuild;
    const b = BUILD[key];
    const { x, y } = ui.mouseWorld;
    const ok = ui.canPlaceHere;
    context.save();
    context.globalAlpha = 0.75;
    context.fillStyle = ok ? '#7ddc8a' : '#e5534b';
    if (key === 'wall') {
      context.fillRect(x - 26, y - 18, 52, 30);
    } else if (key === 'spikes') {
      context.beginPath();
      context.ellipse(x, y + 6, 24, 9, 0, 0, Math.PI * 2);
      context.fill();
    } else {
      context.beginPath();
      context.arc(x, y, key === 'campfire' ? 34 : 16, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.strokeStyle = ok ? '#7ddc8a' : '#e5534b';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, key === 'campfire' ? FIRE.radius : BUILD[key].radius ?? 60, 0, Math.PI * 2);
    context.stroke();
    text(`${b.name} — ${b.wood} wood${b.stone ? ` + ${b.stone} stone` : ''}`, x, y - 44, 14, ok ? '#d8ffd8' : '#ffb0b0', 'center');
    context.restore();
  }

  function drawHUD(state, ui, best) {
    const inv = state.inv;
    // Top-left: health and hunger.
    panel(16, 14, 250, 64);
    text('♥', 30, 40, 20, PALETTE.health, 'left');
    bar(56, 24, 190, 16, state.player.hp / PLAYER.hp, PALETTE.health);
    text(`${Math.ceil(state.player.hp)}`, 252, 38, 14, PALETTE.hudText, 'right');
    text('🍖', 30, 66, 16, PALETTE.hunger, 'left');
    bar(56, 54, 190, 12, state.player.hunger / PLAYER.hunger, PALETTE.hunger);
    text(`${Math.ceil(state.player.hunger)}`, 252, 65, 13, PALETTE.hudText, 'right');
    // Top-centre: the day dial — the day or night label on the left, the sun or moon on its arc
    // on the right, the cycle's progress beneath, and at night how many glooms are left.
    panel(490, 14, 300, 64);
    const cx = 712;
    const cy = 56;
    const arcR = 26;
    context.strokeStyle = 'rgba(244,232,208,0.4)';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(cx, cy, arcR, Math.PI, Math.PI * 2);
    context.stroke();
    const a = Math.PI + state.timeOfDay * Math.PI;
    const sunX = cx + Math.cos(a) * arcR;
    const sunY = cy + Math.sin(a) * arcR;
    if (state.phase === 'night') {
      context.fillStyle = '#e8ecff';
      context.beginPath();
      context.arc(sunX, sunY, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(10,15,36,0.9)';
      context.beginPath();
      context.arc(sunX + 4, sunY - 3, 7, 0, Math.PI * 2);
      context.fill();
      text(nightLabel(state.night), 508, 40, 19, PALETTE.hudText, 'left');
      text(gloomsLabel(gloomsLeft(state)), 508, 66, 14, '#c9b8ff', 'left');
    } else {
      context.fillStyle = '#ffd76a';
      context.beginPath();
      context.arc(sunX, sunY, 10, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(255,215,106,0.7)';
      context.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const ra = (i / 8) * Math.PI * 2;
        context.beginPath();
        context.moveTo(sunX + Math.cos(ra) * 13, sunY + Math.sin(ra) * 13);
        context.lineTo(sunX + Math.cos(ra) * 17, sunY + Math.sin(ra) * 17);
        context.stroke();
      }
      text(state.phase === 'dusk' ? 'Dusk' : dayLabel(state.day), 508, 48, 19, PALETTE.hudText, 'left');
    }
    bar(520, 66, 240, 5, state.timeOfDay, state.phase === 'night' ? '#7a86c8' : '#f2c94c');
    // Top-right: inventory and score.
    panel(1014, 14, 250, 64);
    text(`🪵 ${woodLabel(inv.wood)}`, 1030, 40, 17, PALETTE.hudText, 'left');
    text(`🪨 ${stoneLabel(inv.stone)}`, 1130, 40, 17, PALETTE.hudText, 'left');
    text(`🫐 ${berryLabel(inv.berry)}`, 1210, 40, 17, PALETTE.hudText, 'left');
    text(scoreLabel(state.score), 1030, 66, 15, PALETTE.hudMuted, 'left');
    text(bestLabel(best), 1248, 66, 13, PALETTE.hudMuted, 'right');
    // Bottom-centre: the build bar.
    const builds = [
      { key: 'campfire', label: '1 Campfire', cost: '5🪵 3🪨' },
      { key: 'torch', label: '2 Torch', cost: '2🪵' },
      { key: 'wall', label: '3 Wall', cost: '4🪵' },
      { key: 'spikes', label: '4 Spikes', cost: '3🪵 2🪨' },
    ];
    const bw = 118;
    const bx = 640 - (builds.length * (bw + 8)) / 2;
    for (let i = 0; i < builds.length; i += 1) {
      const b = builds[i];
      const x = bx + i * (bw + 8);
      const afford = ui.canAfford(b.key);
      const selected = ui.selectedBuild === b.key;
      context.fillStyle = selected ? 'rgba(217,160,91,0.35)' : PALETTE.hudPanel;
      roundRect(x, 648, bw, 56, 10);
      context.fill();
      context.strokeStyle = selected ? '#ffd76a' : afford ? PALETTE.hudBorder : 'rgba(201,180,143,0.4)';
      context.lineWidth = selected ? 3 : 2;
      context.stroke();
      text(b.label, x + bw / 2, 672, 15, afford || selected ? PALETTE.hudText : PALETTE.hudMuted, 'center');
      text(b.cost, x + bw / 2, 694, 13, PALETTE.hudMuted, 'center');
    }
    // Bottom-left: the contextual hint.
    const hint = ui.hint;
    if (hint) {
      context.font = '15px system-ui, -apple-system, "Segoe UI", sans-serif';
      const w = context.measureText(hint).width + 28;
      context.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(16, 664, w, 34, 8);
      context.fill();
      text(hint, 30, 687, 15, PALETTE.hudText, 'left');
    }
    // The banner: dusk and dawn announcements, centred.
    if (state.bannerT > 0 && state.banner) {
      context.globalAlpha = Math.min(1, state.bannerT);
      panel(340, 110, 600, 52);
      text(state.banner, 640, 144, 20, PALETTE.hudText, 'center');
      context.globalAlpha = 1;
    }
  }

  function drawTitle(state, best) {
    context.fillStyle = 'rgba(8,14,10,0.55)';
    context.fillRect(view.x, view.y, VIEW.width * view.scale, VIEW.height * view.scale);
    const cx = 640;
    text('EMBERWOOD', cx, 218, 84, '#ffd76a', 'center', TITLE_FONT);
    text('Survive the nights. Feed the fire.', cx, 258, 24, PALETTE.hudText, 'center', TITLE_FONT);
    panel(390, 300, 500, 216);
    text('WASD / Arrows — move        Mouse — aim', 640, 336, 18, PALETTE.hudText, 'center');
    text('Click / Space — swing the axe: chop, mine, pick, fight', 640, 368, 18, PALETTE.hudText, 'center');
    text('E — light the campfire / add wood      Q — eat a berry', 640, 400, 18, PALETTE.hudText, 'center');
    text('1–4 — choose a build, click to place it', 640, 432, 18, PALETTE.hudText, 'center');
    text('Gather by day. When night falls, the Glooms come.', 640, 472, 18, '#ffb0b0', 'center');
    text('The fire is the only safe place.', 640, 498, 18, '#ffb0b0', 'center');
    if (best > 0) text(bestLabel(best), 640, 560, 18, PALETTE.hudMuted, 'center');
    const pulse = 0.65 + Math.sin(state.time * 3) * 0.35;
    context.globalAlpha = pulse;
    text('— Press Space or click to begin —', 640, 606, 22, '#ffd76a', 'center');
    context.globalAlpha = 1;
  }

  function drawPaused() {
    context.fillStyle = 'rgba(8,10,16,0.6)';
    context.fillRect(view.x, view.y, VIEW.width * view.scale, VIEW.height * view.scale);
    panel(490, 290, 300, 120);
    text('Paused', 640, 340, 34, PALETTE.hudText, 'center');
    text('P / Esc — resume', 640, 378, 18, PALETTE.hudMuted, 'center');
  }

  function drawOver(state, best) {
    context.fillStyle = 'rgba(8,6,12,0.72)';
    context.fillRect(view.x, view.y, VIEW.width * view.scale, VIEW.height * view.scale);
    panel(390, 220, 500, 280);
    text('The forest claims you…', 640, 280, 36, '#ff9a9a', 'center', TITLE_FONT);
    text(`You survived ${state.night} night${state.night === 1 ? '' : 's'}`, 640, 330, 22, PALETTE.hudText, 'center');
    text(`Glooms slain: ${state.kills}      Gathered: ${state.gathered}`, 640, 364, 18, PALETTE.hudMuted, 'center');
    text(finalLabel(state.score), 640, 402, 24, PALETTE.hudText, 'center');
    if (state.score >= best && state.score > 0) text('New best!', 640, 436, 20, '#ffd76a', 'center');
    else text(bestLabel(best), 640, 436, 18, PALETTE.hudMuted, 'center');
    const pulse = 0.65 + Math.sin(state.time * 3) * 0.35;
    context.globalAlpha = pulse;
    text('— Press Space to try again —', 640, 478, 20, '#ffd76a', 'center');
    context.globalAlpha = 1;
  }

  function drawWorld(state, ui, time) {
    updateCamera(state);
    // World space: the ground, then everything sorted by depth.
    context.save();
    context.translate(view.x - camera.x * view.scale, view.y - camera.y * view.scale);
    context.scale(view.scale, view.scale);
    context.drawImage(ground, 0, 0);
    const drawables = [];
    for (const tree of state.trees) if (tree.alive) drawables.push({ y: tree.y, draw: () => drawTree(tree, time) });
    for (const rock of state.rocks) if (rock.alive) drawables.push({ y: rock.y, draw: () => drawRock(rock) });
    for (const bush of state.bushes) drawables.push({ y: bush.y, draw: () => drawBush(bush) });
    for (const wall of state.walls) drawables.push({ y: wall.y, draw: () => drawWall(wall) });
    for (const spike of state.spikes) drawables.push({ y: spike.y, draw: () => drawSpikes(spike) });
    for (const fire of state.fires) drawables.push({ y: fire.y, draw: () => drawFire(fire, time) });
    for (const torch of state.torches) drawables.push({ y: torch.y, draw: () => drawTorch(torch, time) });
    for (const enemy of state.enemies) drawables.push({ y: enemy.y, draw: () => drawEnemy(enemy, time) });
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state.player, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    drawParticles(state);
    drawFog(state, time);
    drawGhost(state, ui);
    context.restore();
    // Time-of-day tint, then night darkness with light holes, then glow, fireflies and rain.
    const [tint, tintAlpha] = tintAt(state.timeOfDay);
    if (tintAlpha > 0) {
      context.fillStyle = tint;
      context.globalAlpha = tintAlpha;
      context.fillRect(view.x, view.y, VIEW.width * view.scale, VIEW.height * view.scale);
      context.globalAlpha = 1;
    }
    drawLighting(state);
    drawGlow(state, time);
    drawFireflies(state, time);
    drawRain(state, time);
  }

  return {
    draw(state, screen, ui, best) {
      resize();
      const time = state.time;
      // The backdrop margin around the 1280x720 view.
      context.fillStyle = '#0b0e14';
      context.fillRect(0, 0, canvas.width, canvas.height);
      drawWorld(state, ui, time);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHUD(state, ui, best);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(state, best);
    },
    /** The camera's top-left in world coordinates, for mouse aim conversion. */
    camera() {
      return { x: camera.x, y: camera.y, scale: view.scale, ox: view.x, oy: view.y };
    },
    /** Convert CSS pixels on the canvas to world coordinates. */
    toWorld(cssX, cssY) {
      const ratio = window.devicePixelRatio || 1;
      const dx = cssX * ratio;
      const dy = cssY * ratio;
      return { x: camera.x + (dx - view.x) / view.scale, y: camera.y + (dy - view.y) / view.scale };
    },
  };
}

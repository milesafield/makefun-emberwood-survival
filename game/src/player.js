// Emberwood — Ash, the woodcutter: moving, swinging, eating, building.
//
// Ash is the only thing the player directly controls, so this file is the
// contract between the keys and the world: it moves, it gets hungry, it gets
// hurt, it gathers what it swings at and it spends what it gathered on things
// that keep it alive through the night. Nothing here touches the canvas.

import { PLAYER, BUILD, DAY, GATHER, WORLD, FIRE } from './config.js';
import { nearestNode, harvest, NODE_RADIUS } from './world.js';

export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    // Where Ash is looking: the mouse, or the last direction walked.
    aim: -Math.PI / 2,
    hp: PLAYER.maxHp,
    hunger: PLAYER.maxHunger,
    wood: 0,
    stone: 0,
    berries: 0,
    axeTimer: 0,
    hurtTimer: 0,
    swingTimer: 0,
    selected: 'torch',
    hasTorch: false,
    // How far Ash's own little light reaches (a torch stretches it).
    lightRadius: 130,
    dead: false,
  };
}

// Keys held down, as a set of names like 'up', 'left', 'axe'.
export function updatePlayer(player, keys, dt, world, isDay, raining) {
  if (player.dead) return;

  // --- movement: walk where the keys point, pushed out of trunks and boulders.
  let mx = 0;
  let my = 0;
  if (keys.has('left')) mx -= 1;
  if (keys.has('right')) mx += 1;
  if (keys.has('up')) my -= 1;
  if (keys.has('down')) my += 1;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    player.aim = Math.atan2(my, mx);
  }
  player.x += mx * PLAYER.speed * dt;
  player.y += my * PLAYER.speed * dt;
  player.x = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, player.x));
  player.y = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, player.y));
  for (const node of world.nodes) {
    if (node.hitsLeft <= 0) continue;
    const dx = player.x - node.x;
    const dy = player.y - node.y;
    const min = NODE_RADIUS[node.kind] + PLAYER.radius - 4;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < min) {
      player.x = node.x + (dx / d) * min;
      player.y = node.y + (dy / d) * min;
    }
  }

  // --- hunger and health: the belly empties on a clock; the body follows.
  player.hunger = Math.max(0, player.hunger - (PLAYER.maxHunger / DAY.hungerSpan) * dt);
  if (player.hunger <= 0) {
    player.hp = Math.max(0, player.hp - PLAYER.starveDrain * dt);
  } else if (isDay && player.hunger > 50) {
    player.hp = Math.min(PLAYER.maxHp, player.hp + PLAYER.dayRegen * dt);
  }
  if (player.hp <= 0) player.dead = true;

  // --- timers tick down.
  player.axeTimer = Math.max(0, player.axeTimer - dt);
  player.hurtTimer = Math.max(0, player.hurtTimer - dt);
  player.swingTimer = Math.max(0, player.swingTimer - dt);

  // --- the fire pit drinks while it burns; rain makes it thirstier.
  const pit = world.pit;
  if (pit.lit) {
    const drain = FIRE.burnPerSecond * (raining ? FIRE.rainMultiplier : 1) * dt;
    pit.fuel = Math.max(0, pit.fuel - drain);
    if (pit.fuel <= 0) pit.lit = false;
  }
}

// One swing of the axe. Returns a small report of what happened, for the
// sound effects and the floating messages to read.
export function swingAxe(player, world) {
  if (player.dead || player.axeTimer > 0) return { swung: false };
  player.axeTimer = PLAYER.axeCooldown;
  player.swingTimer = 0.22;
  const ax = player.x + Math.cos(player.aim) * GATHER.reach * 0.6;
  const ay = player.y + Math.sin(player.aim) * GATHER.reach * 0.6;
  const node = nearestNode(world, ax, ay, GATHER.reach);
  if (!node) return { swung: true, hit: false };
  const got = harvest(node);
  if (got) {
    player[got.resource] += got.amount;
    return { swung: true, hit: true, node, got };
  }
  return { swung: true, hit: true, node, got: null };
}

export function eatBerry(player) {
  if (player.dead || player.berries <= 0) return false;
  player.berries -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + PLAYER.berryHunger);
  return true;
}

export function hurtPlayer(player, damage) {
  if (player.dead || player.hurtTimer > 0) return false;
  player.hp = Math.max(0, player.hp - damage);
  player.hurtTimer = PLAYER.hurtCooldown;
  if (player.hp <= 0) player.dead = true;
  return true;
}

// What a build costs, and whether Ash can afford it right now.
export function buildCost(kind) {
  return BUILD[kind];
}

export function canAfford(player, kind) {
  const cost = BUILD[kind];
  return player.wood >= cost.wood && player.stone >= cost.stone;
}

// Spend the cost and raise the building. The campfire only goes on the pit;
// everything else goes where Ash is aiming, a short step ahead.
export function placeBuilding(player, world, buildings, kind) {
  if (player.dead || !canAfford(player, kind)) return null;
  const cost = BUILD[kind];
  if (kind === 'fire') {
    const pit = world.pit;
    const d = Math.hypot(player.x - pit.x, player.y - pit.y);
    if (pit.lit || d > 150) return null;
    player.wood -= cost.wood;
    pit.lit = true;
    pit.fuel = 30;
    return { kind: 'fire', x: pit.x, y: pit.y };
  }
  const bx = player.x + Math.cos(player.aim) * 70;
  const by = player.y + Math.sin(player.aim) * 70;
  if (bx < 40 || bx > WORLD.width - 40 || by < 40 || by > WORLD.height - 40) return null;
  for (const b of buildings) {
    if (Math.hypot(b.x - bx, b.y - by) < 46) return null;
  }
  player.wood -= cost.wood;
  player.stone -= cost.stone;
  const made = { kind, x: bx, y: by, hp: kind === 'wall' ? 60 : kind === 'spikes' ? 40 : 30 };
  if (kind === 'torch') {
    player.hasTorch = true;
    player.lightRadius = 230;
  }
  buildings.push(made);
  return made;
}

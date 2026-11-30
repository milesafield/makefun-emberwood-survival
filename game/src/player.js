// The player: moving, swinging the axe, gathering from trees, rocks and bushes, eating
// berries, and taking hits. Gathering and fighting share one swing: the axe hits whatever is
// in its arc in front of the player — a resource node or a gloom.

import { BERRY, PLAYER, WORLD } from './config.js';

/** Wrap an angle difference into [-PI, PI]. */
function angleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** The nearest resource node inside the axe's arc, or null. */
function nodeInArc(state, ax, ay) {
  const player = state.player;
  const range = PLAYER.swingRange + 14;
  const aim = Math.atan2(ay - player.y, ax - player.x);
  let best = null;
  let bestDist = Infinity;
  const consider = (node, kind) => {
    if (!node.alive) return;
    const dx = node.x - player.x;
    const dy = node.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range) return;
    if (Math.abs(angleDiff(Math.atan2(dy, dx), aim)) > PLAYER.swingArc) return;
    if (dist < bestDist) {
      bestDist = dist;
      best = { node, kind };
    }
  };
  for (const tree of state.trees) consider(tree, 'tree');
  for (const rock of state.rocks) consider(rock, 'rock');
  for (const bush of state.bushes) consider(bush, 'bush');
  return best;
}

/** The nearest gloom inside the axe's arc, or null. */
function enemyInArc(state, ax, ay) {
  const player = state.player;
  const range = PLAYER.swingRange + 10;
  const aim = Math.atan2(ay - player.y, ax - player.x);
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range + enemy.radius) continue;
    if (Math.abs(angleDiff(Math.atan2(dy, dx), aim)) > PLAYER.swingArc) continue;
    if (dist < bestDist) {
      bestDist = dist;
      best = enemy;
    }
  }
  return best;
}

/** Move the player, clamped to the world and pushed out of solid things. */
export function movePlayer(state, mx, my, dt) {
  const player = state.player;
  player.x = Math.max(24, Math.min(WORLD.width - 24, player.x + mx * PLAYER.speed * dt));
  player.y = Math.max(24, Math.min(WORLD.height - 24, player.y + my * PLAYER.speed * dt));
  player.moving = mx !== 0 || my !== 0;
  if (mx !== 0) player.facing = mx > 0 ? 1 : -1;

  // Solid circles: walls, campfires, trees, rocks. The player slides around them.
  const solids = [];
  for (const wall of state.walls) solids.push([wall.x, wall.y, 30]);
  for (const fire of state.fires) solids.push([fire.x, fire.y, 34]);
  for (const tree of state.trees) if (tree.alive) solids.push([tree.x, tree.y, 20]);
  for (const rock of state.rocks) if (rock.alive) solids.push([rock.x, rock.y, 22]);
  for (const [ox, oy, r] of solids) {
    const dx = player.x - ox;
    const dy = player.y - oy;
    const dist = Math.hypot(dx, dy);
    const min = r + PLAYER.radius - 2;
    if (dist > 0 && dist < min) {
      player.x = ox + (dx / dist) * min;
      player.y = oy + (dy / dist) * min;
    }
  }
}

/** Swing the axe at the aim point. Returns what the swing hit, for particles and sound. */
export function swingAxe(state, ax, ay) {
  const player = state.player;
  if (player.swingT > 0) return null;
  player.swingT = PLAYER.swingCooldown;
  player.swingAim = Math.atan2(ay - player.y, ax - player.x);
  player.swingAnim = 0.22;

  const foe = enemyInArc(state, ax, ay);
  if (foe !== null) {
    const kx = Math.cos(player.swingAim) * PLAYER.knockback * 0.06;
    const ky = Math.sin(player.swingAim) * PLAYER.knockback * 0.06;
    return { type: 'enemy', enemy: foe, kx, ky, x: foe.x, y: foe.y };
  }
  const hit = nodeInArc(state, ax, ay);
  if (hit !== null) {
    hit.node.hits -= 1;
    hit.node.shake = 0.18;
    return { type: hit.kind, node: hit.node, x: hit.node.x, y: hit.node.y };
  }
  return { type: 'air', x: player.x + Math.cos(player.swingAim) * 50, y: player.y + Math.sin(player.swingAim) * 50 };
}

/** Eat a berry: restore hunger and a little health. Returns false when there is none. */
export function eatBerry(state) {
  if (state.inv.berry < 1) return false;
  state.inv.berry -= 1;
  state.player.hunger = Math.min(PLAYER.hunger, state.player.hunger + BERRY.hunger);
  state.player.hp = Math.min(PLAYER.hp, state.player.hp + BERRY.health);
  return true;
}

/** Hurt the player: lose health, brief invulnerability, knockback away from the blow. */
export function hurtPlayer(state, amount, fromX, fromY) {
  const player = state.player;
  if (player.invuln > 0) return false;
  player.hp -= amount;
  player.invuln = PLAYER.invulnerable;
  const dx = player.x - fromX;
  const dy = player.y - fromY;
  const dist = Math.hypot(dx, dy) || 1;
  player.x = Math.max(24, Math.min(WORLD.width - 24, player.x + (dx / dist) * 26));
  player.y = Math.max(24, Math.min(WORLD.height - 24, player.y + (dy / dist) * 26));
  return true;
}

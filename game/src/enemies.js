// The glooms: what spawns each night, how they hunt, and how they fight the player, the
// walls and the firelight. A gloom chases the player, but it will not cross into a lit fire's
// radius: it paces at the edge instead, waiting for the fire to die or the player to step out.
// A wall in its way gets attacked. At dawn they burn and dissolve.

import { ENEMY, WORLD } from './config.js';

export const TYPES = ['shade', 'skitter', 'brute'];

/** The enemy types that may appear on a given night. */
export function typesForNight(night) {
  const out = ['shade'];
  if (night >= ENEMY.skitter.firstNight) out.push('skitter');
  if (night >= ENEMY.brute.firstNight) out.push('brute');
  return out;
}

/** How many glooms a night brings. */
export function countForNight(night) {
  return ENEMY.baseCount + ENEMY.perNight * night;
}

/** How many glooms are still coming or still alive tonight. */
export function gloomsLeft(state) {
  return state.toSpawn + state.enemies.length;
}

/** Pick the next type to spawn: mostly shades, some skitters, a brute now and then. */
function pickType(night, random) {
  const roll = random();
  if (night >= ENEMY.brute.firstNight && roll < 0.12) return 'brute';
  if (night >= ENEMY.skitter.firstNight && roll < 0.42) return 'skitter';
  return 'shade';
}

/** A spawn point on the treeline: just inside a random world edge. */
function spawnPoint(random) {
  const edge = Math.floor(random() * 4);
  const margin = 40;
  if (edge === 0) return { x: margin + random() * (WORLD.width - margin * 2), y: margin };
  if (edge === 1) return { x: margin + random() * (WORLD.width - margin * 2), y: WORLD.height - margin };
  if (edge === 2) return { x: margin, y: margin + random() * (WORLD.height - margin * 2) };
  return { x: WORLD.width - margin, y: margin + random() * (WORLD.height - margin * 2) };
}

export function spawnEnemy(state, random) {
  const type = pickType(state.night, random);
  const def = ENEMY[type];
  const at = spawnPoint(random);
  const enemy = {
    type,
    x: at.x,
    y: at.y,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed * (0.9 + random() * 0.2),
    radius: def.radius,
    attackT: 0,
    wallT: 0,
    wobble: random() * Math.PI * 2,
    burn: 0,
    dead: false,
    hitFlash: 0,
  };
  state.enemies.push(enemy);
  return enemy;
}

/** The keep-out radius of the lit fire or torch covering (x, y), or 0 when none does. */
function lightRadiusAt(state, x, y) {
  for (const fire of state.fires) {
    if (!fire.lit) continue;
    if (Math.hypot(x - fire.x, y - fire.y) < fire.radius) return fire.radius;
  }
  for (const torch of state.torches) {
    if (Math.hypot(x - torch.x, y - torch.y) < torch.radius) return torch.radius;
  }
  return 0;
}

/** A wall in the way of a step from (x, y) toward (tx, ty), or null. */
function blockingWall(state, x, y, tx, ty) {
  const dx = tx - x;
  const dy = ty - y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return null;
  const nx = dx / dist;
  const ny = dy / dist;
  for (const wall of state.walls) {
    const wx = wall.x - x;
    const wy = wall.y - y;
    const along = wx * nx + wy * ny;
    if (along < 0 || along > dist) continue;
    const perp = Math.abs(wx * ny - wy * nx);
    if (perp < 30) return wall;
  }
  return null;
}

/**
 * Move one gloom for a step. Returns 'hit-player' when it lands a blow, and fills `events`
 * with what the caller should announce or play.
 */
export function updateEnemy(state, enemy, dt, events) {
  const player = state.player;
  enemy.wobble += dt * 3;
  enemy.attackT = Math.max(0, enemy.attackT - dt);
  enemy.wallT = Math.max(0, enemy.wallT - dt);
  enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);

  // Dawn burns them: they dissolve instead of hunting.
  if (state.phase === 'day' && state.timeOfDay < 0.08) {
    enemy.burn += ENEMY.dawnBurnPerSecond * dt;
    enemy.hp -= ENEMY.dawnBurnPerSecond * dt;
    if (enemy.hp <= 0) {
      enemy.dead = true;
      events.dissolved += 1;
    }
    return null;
  }

  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  // A lit fire sheltering the player: pace at the edge of the light instead of crossing it.
  const playerLit = lightRadiusAt(state, player.x, player.y);
  if (playerLit > 0 && dist - playerLit < 26) {
    const px = -ny;
    const py = nx;
    const dir = Math.sin(enemy.wobble * 0.7) > 0 ? 1 : -1;
    enemy.x += px * dir * enemy.speed * 0.35 * dt;
    enemy.y += py * dir * enemy.speed * 0.35 * dt;
    return null;
  }

  // A wall in the way: stop and chew on it.
  const wall = blockingWall(state, enemy.x, enemy.y, player.x, player.y);
  if (wall !== null && dist > 60) {
    if (enemy.wallT <= 0) {
      enemy.wallT = ENEMY.wallAttackInterval;
      wall.hp -= ENEMY.wallAttackDamage;
      events.wallHit = true;
      if (wall.hp <= 0) {
        state.walls.splice(state.walls.indexOf(wall), 1);
        events.wallBroken = true;
      }
    }
    return null;
  }

  // Chase, with a wobble so they do not march in a straight line.
  const wob = Math.sin(enemy.wobble) * 0.25;
  const mx = nx + -ny * wob;
  const my = ny + nx * wob;
  const ml = Math.hypot(mx, my) || 1;
  enemy.x += (mx / ml) * enemy.speed * dt;
  enemy.y += (my / ml) * enemy.speed * dt;
  enemy.x = Math.max(20, Math.min(WORLD.width - 20, enemy.x));
  enemy.y = Math.max(20, Math.min(WORLD.height - 20, enemy.y));

  // Contact: a blow, and a short cooldown before the next.
  if (dist < enemy.radius + 16 && enemy.attackT <= 0) {
    enemy.attackT = ENEMY.attackCooldown;
    return 'hit-player';
  }
  return null;
}

/** Damage a gloom; returns true when the blow kills it. */
export function damageEnemy(enemy, amount, kx, ky) {
  enemy.hp -= amount;
  enemy.hitFlash = 0.12;
  enemy.x += kx;
  enemy.y += ky;
  if (enemy.hp <= 0) {
    enemy.dead = true;
    return true;
  }
  return false;
}

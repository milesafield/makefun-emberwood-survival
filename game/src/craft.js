// Crafting and buildings: the four blueprints, whether a spot can hold one, and what the
// buildings do over time. Campfires burn fuel, torches burn down, walls stand, spikes bite.
// The world owns the building lists; this module reads and mutates them through the state.

import { BUILD, FIRE, WORLD } from './config.js';

export const BUILD_KEYS = ['campfire', 'torch', 'wall', 'spikes'];

/** The four blueprints in menu order, with their costs for the HUD. */
export function blueprints() {
  return BUILD_KEYS.map((key) => ({ key, ...BUILD[key] }));
}

/** Whether the inventory can afford a blueprint. */
export function canAfford(inv, key) {
  const b = BUILD[key];
  return inv.wood >= b.wood && inv.stone >= b.stone;
}

/** Pay a blueprint's cost from the inventory. */
export function pay(inv, key) {
  const b = BUILD[key];
  inv.wood -= b.wood;
  inv.stone -= b.stone;
}

/** The room a building needs around its centre. */
function footprint(key) {
  if (key === 'campfire') return 46;
  if (key === 'wall') return 30;
  return 26;
}

/**
 * Whether a building of `key` may be placed at (x, y): inside the world, clear of the player,
 * the campfire, other buildings and resource nodes. A campfire needs more room than the rest.
 */
export function canPlace(state, key, x, y) {
  const radius = footprint(key);
  if (x < radius + 20 || x > WORLD.width - radius - 20) return false;
  if (y < radius + 20 || y > WORLD.height - radius - 20) return false;
  const clearOf = (ox, oy, r) => Math.hypot(x - ox, y - oy) > r + radius;
  if (!clearOf(state.player.x, state.player.y, 26)) return false;
  for (const fire of state.fires) if (!clearOf(fire.x, fire.y, 52)) return false;
  for (const torch of state.torches) if (!clearOf(torch.x, torch.y, 30)) return false;
  for (const wall of state.walls) if (!clearOf(wall.x, wall.y, 34)) return false;
  for (const spike of state.spikes) if (!clearOf(spike.x, spike.y, 30)) return false;
  for (const tree of state.trees) if (tree.alive && !clearOf(tree.x, tree.y, 30)) return false;
  for (const rock of state.rocks) if (rock.alive && !clearOf(rock.x, rock.y, 28)) return false;
  for (const bush of state.bushes) if (!clearOf(bush.x, bush.y, 28)) return false;
  return true;
}

/** Place a building the player already paid for. Returns the building, or null. */
export function place(state, key, x, y) {
  if (!canPlace(state, key, x, y)) return null;
  if (key === 'campfire') {
    const fire = { x, y, fuel: 60, lit: true, radius: BUILD.campfire.radius, flicker: Math.random() * 10 };
    state.fires.push(fire);
    return fire;
  }
  if (key === 'torch') {
    const torch = { x, y, life: BUILD.torch.lifeSeconds, radius: BUILD.torch.radius, flicker: Math.random() * 10 };
    state.torches.push(torch);
    return torch;
  }
  if (key === 'wall') {
    const wall = { x, y, hp: BUILD.wall.hp, maxHp: BUILD.wall.hp };
    state.walls.push(wall);
    return wall;
  }
  const spikes = { x, y, charges: BUILD.spikes.charges, damage: BUILD.spikes.damage };
  state.spikes.push(spikes);
  return spikes;
}

/** Burn fuel and age torches. Returns whether any campfire is lit (for the crackle loop). */
export function updateBuildings(state, dt) {
  let anyLit = false;
  for (const fire of state.fires) {
    if (!fire.lit) continue;
    fire.fuel -= FIRE.burnPerSecond * dt;
    if (fire.fuel <= 0) {
      fire.fuel = 0;
      fire.lit = false;
    } else {
      anyLit = true;
    }
    fire.flicker += dt;
  }
  for (let i = state.torches.length - 1; i >= 0; i -= 1) {
    const torch = state.torches[i];
    torch.life -= dt;
    torch.flicker += dt;
    if (torch.life <= 0) state.torches.splice(i, 1);
  }
  return anyLit;
}

/**
 * Light an unlit campfire near the player, or feed a lit one one wood.
 * Returns 'lit', 'fed', 'need-wood', or null when no campfire is near.
 */
export function tendFire(state) {
  const player = state.player;
  for (const fire of state.fires) {
    if (Math.hypot(player.x - fire.x, player.y - fire.y) > 90) continue;
    if (!fire.lit) {
      if (state.inv.wood < FIRE.lightCost) return 'need-wood';
      state.inv.wood -= FIRE.lightCost;
      fire.lit = true;
      fire.fuel = 60;
      return 'lit';
    }
    if (state.inv.wood < 1) return 'need-wood';
    state.inv.wood -= 1;
    fire.fuel = Math.min(120, fire.fuel + 25);
    return 'fed';
  }
  return null;
}

/** The campfire nearest the player, if one is within interaction range. */
export function nearFire(state) {
  const player = state.player;
  for (const fire of state.fires) {
    if (Math.hypot(player.x - fire.x, player.y - fire.y) <= 90) return fire;
  }
  return null;
}

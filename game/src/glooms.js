// Emberwood — the Glooms: what comes out of the dark, and how it hunts.
//
// Three kinds, one for each stage of the night: the shade shuffles in slowly,
// the skitter runs you down, the brute lumbers in and hits like a falling tree.
// They spawn at the forest edge when night falls, they walk at whatever is
// closest — Ash, or something Ash built — and they burn away at dawn.
// All of this is pure logic; the canvas never appears in this file.

import { GLOOMS, nightRoster, FIRE, WORLD } from './config.js';
import { ringPoint } from './rng.js';

export function createGloom(kind, x, y) {
  const spec = GLOOMS[kind];
  return {
    kind,
    x,
    y,
    hp: spec.hp,
    maxHp: spec.hp,
    speed: spec.speed,
    damage: spec.damage,
    radius: spec.radius,
    attackTimer: 0,
    // Glooms smoulder in firelight and burn up at dawn.
    burnTimer: 0,
    // A phase offset for the sideways wobble, derived from where it spawned.
    wobble: ((x * 0.37 + y * 0.73) % (Math.PI * 2)),
  };
}

// The night's roster, spawned in a ring just outside the clearing.
export function spawnNight(night, rng) {
  const roster = nightRoster(night);
  const edge = Math.max(WORLD.width, WORLD.height) / 2 + 80;
  return roster.map((kind) => {
    const p = ringPoint(rng, WORLD.clearingX, WORLD.clearingY, edge);
    return createGloom(kind, p.x, p.y);
  });
}

// The closest thing worth attacking: Ash, unless a wall or a fire is nearer.
export function pickTarget(gloom, player, buildings) {
  let target = { kind: 'player', x: player.x, y: player.y, radius: 20 };
  let best = Math.hypot(player.x - gloom.x, player.y - gloom.y);
  for (const b of buildings) {
    if (b.kind === 'torch') continue;
    const d = Math.hypot(b.x - gloom.x, b.y - gloom.y);
    if (d < best) {
      best = d;
      target = { kind: 'building', ref: b, x: b.x, y: b.y, radius: 24 };
    }
  }
  return target;
}

function pushOut(gloom, others) {
  for (const other of others) {
    if (other === gloom) continue;
    const dx = gloom.x - other.x;
    const dy = gloom.y - other.y;
    const min = gloom.radius + other.radius - 2;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < min) {
      gloom.x = other.x + (dx / d) * min;
      gloom.y = other.y + (dy / d) * min;
    }
  }
}

// One step of the hunt. Returns a report of what happened this tick:
// who got hit, what broke, and whether anything died.
export function updateGlooms(glooms, player, buildings, world, dt, fireLit) {
  const report = { hits: [], broke: [], died: [] };
  const pit = world.pit;
  for (let i = glooms.length - 1; i >= 0; i--) {
    const g = glooms[i];
    g.attackTimer = Math.max(0, g.attackTimer - dt);

    // Firelight hurts: a gloom standing in the campfire's glow smoulders.
    if (fireLit && pit.lit) {
      const d = Math.hypot(g.x - pit.x, g.y - pit.y);
      if (d < FIRE.lightRadius) {
        g.hp -= FIRE.lightDamage * dt;
        g.burnTimer = 0.3;
      }
    }
    // Spikes hurt anything standing on them.
    for (const b of buildings) {
      if (b.kind !== 'spikes') continue;
      if (Math.hypot(g.x - b.x, g.y - b.y) < 34) {
        g.hp -= 14 * dt;
        g.burnTimer = 0.2;
      }
    }
    if (g.hp <= 0) {
      report.died.push(g);
      glooms.splice(i, 1);
      continue;
    }

    const target = pickTarget(g, player, buildings);
    const dx = target.x - g.x;
    const dy = target.y - g.y;
    const dist = Math.hypot(dx, dy);
    const reach = target.radius + g.radius;
    if (dist > reach) {
      // Walk at the target, with a little sideways wobble so the pack
      // does not march in a single file.
      g.wobble += dt * 2;
      const wob = Math.sin(g.wobble) * 0.35;
      const nx = dx / dist;
      const ny = dy / dist;
      const px = -ny * wob;
      const py = nx * wob;
      g.x += (nx + px) * g.speed * dt;
      g.y += (ny + py) * g.speed * dt;
    } else if (g.attackTimer <= 0) {
      g.attackTimer = 0.9;
      if (target.kind === 'player') {
        report.hits.push({ target: 'player', damage: g.damage });
      } else {
        target.ref.hp -= g.damage;
        report.hits.push({ target: 'building', ref: target.ref, damage: g.damage });
        if (target.ref.hp <= 0) {
          const at = buildings.indexOf(target.ref);
          if (at >= 0) buildings.splice(at, 1);
          report.broke.push(target.ref);
        }
      }
    }
    g.burnTimer = Math.max(0, g.burnTimer - dt);
  }
  // Glooms shove each other apart so they cannot stack on one tile.
  for (const g of glooms) pushOut(g, glooms);
  return report;
}

// Dawn: the sun burns every gloom where it stands.
export function dawnBurn(glooms) {
  const dead = glooms.splice(0, glooms.length);
  return dead;
}

export function gloomsLeft(glooms) {
  return glooms.length;
}

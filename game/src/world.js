// The world's rules and state, with no drawing and no browser in it: the terrain, the day
// and night cycle, resources, the campfire, spawning, particles, score and the lose condition.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns, except the short-lived particle and floater lists it reuses.

import { BUSH, DAY_END, DAY_LENGTH, DUSK_END, ENEMY, FIRE, PLAYER, RAIN, ROCK, SCORE, TREE, WORLD } from './config.js';
import { createRandom } from './random.js';
import { canAfford, canPlace, pay, place, tendFire, updateBuildings } from './craft.js';
import { damageEnemy, spawnEnemy, updateEnemy } from './enemies.js';
import { eatBerry, hurtPlayer, movePlayer, swingAxe } from './player.js';

export const EVENT_HIT = 1; // the player was hurt
export const EVENT_GATHER = 2; // a resource was gathered
export const EVENT_OVER = 4; // the player died
export const EVENT_DAWN = 8; // a new day began
export const EVENT_NIGHT = 16; // night fell
export const EVENT_EAT = 32; // a berry was eaten
export const EVENT_BUILD = 64; // something was built
export const EVENT_KILL = 128; // a gloom was slain
export const EVENT_FIRE = 256; // the campfire was lit or fed
export const EVENT_WALL = 512; // a wall was hit or broken

const CENTRE = { x: WORLD.width / 2, y: WORLD.height / 2 };

/** Scatter a point in the world, clear of the central clearing. */
function scatter(random, minR, maxR) {
  const angle = random() * Math.PI * 2;
  const radius = minR + random() * (maxR - minR);
  const x = CENTRE.x + Math.cos(angle) * radius;
  const y = CENTRE.y + Math.sin(angle) * radius;
  return {
    x: Math.max(70, Math.min(WORLD.width - 70, x)),
    y: Math.max(70, Math.min(WORLD.height - 70, y)),
  };
}

export function createWorld(random) {
  const state = {
    day: 1,
    night: 0,
    time: 0,
    timeOfDay: 0,
    phase: 'day',
    rain: 0,
    player: {
      x: CENTRE.x, y: CENTRE.y + 90, hp: PLAYER.hp, hunger: PLAYER.hunger,
      swingT: 0, swingAnim: 0, swingAim: 0, invuln: 0, moving: false, facing: 1, walkT: 0,
    },
    inv: { wood: 0, stone: 0, berry: 0 },
    trees: [],
    rocks: [],
    bushes: [],
    fires: [],
    torches: [],
    walls: [],
    spikes: [],
    enemies: [],
    particles: [],
    floaters: [],
    fireflies: [],
    leaves: [],
    score: 0,
    kills: 0,
    gathered: 0,
    over: false,
    spawnTimer: 0,
    toSpawn: 0,
    banner: '',
    bannerT: 0,
    shake: 0,
  };

  function scatterNodes() {
    state.trees = [];
    state.rocks = [];
    state.bushes = [];
    for (let i = 0; i < TREE.count; i += 1) {
      const at = scatter(random, 220, 860);
      state.trees.push({ x: at.x, y: at.y, hp: TREE.hits, hits: TREE.hits, alive: true, shake: 0, sway: random() * Math.PI * 2, size: 0.85 + random() * 0.4 });
    }
    for (let i = 0; i < ROCK.count; i += 1) {
      const at = scatter(random, 200, 820);
      state.rocks.push({ x: at.x, y: at.y, hp: ROCK.hits, hits: ROCK.hits, alive: true, shake: 0, size: 0.8 + random() * 0.5 });
    }
    for (let i = 0; i < BUSH.count; i += 1) {
      const at = scatter(random, 180, 800);
      state.bushes.push({ x: at.x, y: at.y, hp: BUSH.hits, hits: BUSH.hits, berries: BUSH.berries, regrowT: 0, alive: true, shake: 0, size: 0.85 + random() * 0.3 });
    }
    // Fireflies near the trees at night, leaves drifting by day.
    state.fireflies = [];
    for (let i = 0; i < 26; i += 1) {
      const at = scatter(random, 150, 900);
      state.fireflies.push({ x: at.x, y: at.y, phase: random() * Math.PI * 2, speed: 0.4 + random() * 0.8 });
    }
    state.leaves = [];
    for (let i = 0; i < 18; i += 1) {
      state.leaves.push({ x: random() * WORLD.width, y: random() * WORLD.height, phase: random() * Math.PI * 2, speed: 12 + random() * 18 });
    }
  }

  function reset() {
    state.day = 1;
    state.night = 0;
    state.time = 0;
    state.timeOfDay = 0;
    state.phase = 'day';
    state.rain = 0;
    state.player.x = CENTRE.x;
    state.player.y = CENTRE.y + 90;
    state.player.hp = PLAYER.hp;
    state.player.hunger = PLAYER.hunger;
    state.player.swingT = 0;
    state.player.swingAnim = 0;
    state.player.invuln = 0;
    state.inv.wood = 0;
    state.inv.stone = 0;
    state.inv.berry = 0;
    state.fires = [{ x: CENTRE.x, y: CENTRE.y, fuel: 0, lit: false, radius: FIRE.radius, flicker: 0 }];
    state.torches = [];
    state.walls = [];
    state.spikes = [];
    state.enemies = [];
    state.particles = [];
    state.floaters = [];
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.over = false;
    state.spawnTimer = 0;
    state.toSpawn = 0;
    state.banner = '';
    state.bannerT = 0;
    state.shake = 0;
    scatterNodes();
  }

  /** Grant resources through the same path gathering uses (for staging screenshots). */
  function grant(wood, stone, berry) {
    state.inv.wood += wood;
    state.inv.stone += stone;
    state.inv.berry += berry;
  }

  function addParticles(x, y, kind, count) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 220) return;
      const angle = random() * Math.PI * 2;
      const speed = 30 + random() * 90;
      state.particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30,
        life: 0.4 + random() * 0.5, maxLife: 0.9, kind,
        size: 2 + random() * 3,
      });
    }
  }

  function addFloater(x, y, text, color) {
    if (state.floaters.length > 24) state.floaters.shift();
    state.floaters.push({ x, y, text, color, life: 1.1 });
  }

  function burstEmbers(fire, dt) {
    if (!fire.lit) return;
    if (random() < dt * 14) {
      state.particles.push({
        x: fire.x + (random() - 0.5) * 16, y: fire.y - 6,
        vx: (random() - 0.5) * 12, vy: -26 - random() * 30,
        life: 0.7 + random() * 0.6, maxLife: 1.3, kind: 'ember', size: 2 + random() * 2,
      });
    }
  }

  function phaseAt(t) {
    if (t < DAY_END) return 'day';
    if (t < DUSK_END) return 'dusk';
    return 'night';
  }

  /** Roll the weather for the coming night: some nights rain, which the renderer draws. */
  function rollNightRain() {
    state.rain = random() < RAIN.chance
      ? RAIN.minIntensity + random() * (RAIN.maxIntensity - RAIN.minIntensity)
      : 0;
  }

  function step(dt, input, ambient) {
    let events = 0;
    const player = state.player;
    if (state.over) return events;

    // The clock: one cycle is a day. Dusk and night change the phase and the spawns.
    const prevPhase = state.phase;
    state.time += dt;
    state.timeOfDay = (state.time % DAY_LENGTH) / DAY_LENGTH;
    state.phase = phaseAt(state.timeOfDay);
    if (state.phase !== prevPhase) {
      if (state.phase === 'dusk') {
        state.banner = 'Dusk falls — the Glooms are coming. Feed the fire!';
        state.bannerT = 3.5;
        events |= EVENT_NIGHT;
      } else if (state.phase === 'night') {
        state.night += 1;
        state.toSpawn = ENEMY.baseCount + ENEMY.perNight * state.night;
        state.spawnTimer = 0.5;
        rollNightRain();
      } else if (state.phase === 'day') {
        state.day += 1;
        state.score += SCORE.night;
        state.rain = 0;
        state.banner = `Dawn of Day ${state.day} — you survived the night!`;
        state.bannerT = 3.5;
        events |= EVENT_DAWN;
        // The forest regrows a little each morning.
        for (const tree of state.trees) {
          if (!tree.alive && random() < 0.5) {
            tree.alive = true;
            tree.hits = TREE.hits;
          }
        }
        for (const rock of state.rocks) {
          if (!rock.alive && random() < 0.4) {
            rock.alive = true;
            rock.hits = ROCK.hits;
          }
        }
      }
    }

    // Ambient mode (the title screen): the world idles — leaves drift, fireflies wander — but
    // nothing hunts and the clock holds at morning.
    if (ambient) {
      state.timeOfDay = 0.06;
      state.phase = 'day';
      for (const leaf of state.leaves) {
        leaf.x += Math.sin(state.time * 0.5 + leaf.phase) * 8 * dt + leaf.speed * dt * 0.3;
        leaf.y += leaf.speed * dt * 0.5;
        if (leaf.y > WORLD.height) leaf.y = -10;
        if (leaf.x > WORLD.width) leaf.x = -10;
      }
      return events;
    }

    // Player timers.
    player.swingT = Math.max(0, player.swingT - dt);
    player.swingAnim = Math.max(0, player.swingAnim - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    if (player.moving) player.walkT += dt;
    state.bannerT = Math.max(0, state.bannerT - dt);
    state.shake = Math.max(0, state.shake - dt * 3);

    // Hunger: drains always; starving drains health, a full belly regrows it.
    player.hunger = Math.max(0, player.hunger - (PLAYER.hunger / PLAYER.hungerSeconds) * dt);
    if (player.hunger <= 0) {
      player.hp -= PLAYER.starvePerSecond * dt;
    } else if (player.hunger > PLAYER.regenHungerAbove && player.hp < PLAYER.hp) {
      player.hp = Math.min(PLAYER.hp, player.hp + PLAYER.regenPerSecond * dt);
    }

    // Movement and aim.
    movePlayer(state, input.moveX, input.moveY, dt);

    // The axe: one swing gathers or fights.
    if (input.swing) {
      const hit = swingAxe(state, input.aimX, input.aimY);
      if (hit !== null) {
        if (hit.type === 'enemy') {
          const killed = damageEnemy(hit.enemy, PLAYER.axeDamage, hit.kx, hit.ky);
          addParticles(hit.x, hit.y, 'spark', 8);
          if (killed) {
            state.kills += 1;
            state.score += SCORE.kill;
            addParticles(hit.x, hit.y, 'poof', 14);
            addFloater(hit.x, hit.y - 20, 'Slain!', '#c9b8ff');
            events |= EVENT_KILL;
          }
        } else if (hit.type === 'tree' || hit.type === 'rock' || hit.type === 'bush') {
          const node = hit.node;
          addParticles(hit.x, hit.y, hit.type === 'tree' ? 'chip' : hit.type === 'rock' ? 'stone' : 'berry', 6);
          if (node.hits <= 0) {
            node.alive = false;
            if (hit.type === 'tree') {
              state.inv.wood += TREE.wood;
              state.gathered += TREE.wood;
              state.score += SCORE.gathered * TREE.wood;
              addFloater(node.x, node.y - 24, `+${TREE.wood} wood`, '#f2c94c');
            } else if (hit.type === 'rock') {
              state.inv.stone += ROCK.stone;
              state.gathered += ROCK.stone;
              state.score += SCORE.gathered * ROCK.stone;
              addFloater(node.x, node.y - 24, `+${ROCK.stone} stone`, '#c8ccd2');
            } else {
              state.inv.berry += BUSH.berries;
              state.gathered += BUSH.berries;
              state.score += SCORE.gathered * BUSH.berries;
              addFloater(node.x, node.y - 24, `+${BUSH.berries} berries`, '#ff8a8a');
              node.regrowT = BUSH.regrowSeconds;
            }
            events |= EVENT_GATHER;
          }
        }
      }
    }

    // Bushes regrow their berries.
    for (const bush of state.bushes) {
      if (!bush.alive && bush.regrowT > 0) {
        bush.regrowT -= dt;
        if (bush.regrowT <= 0) {
          bush.alive = true;
          bush.hits = BUSH.hits;
          bush.berries = BUSH.berries;
        }
      }
      bush.shake = Math.max(0, bush.shake - dt);
    }
    for (const tree of state.trees) tree.shake = Math.max(0, tree.shake - dt);
    for (const rock of state.rocks) rock.shake = Math.max(0, rock.shake - dt);

    // Eat, tend the fire, and place a selected building.
    if (input.eat && eatBerry(state)) events |= EVENT_EAT;
    if (input.interact) {
      const tended = tendFire(state);
      if (tended === 'lit' || tended === 'fed') events |= EVENT_FIRE;
    }
    if (input.place && input.selectedBuild) {
      const key = input.selectedBuild;
      if (canAfford(state.inv, key) && canPlace(state, key, input.placeX, input.placeY)) {
        pay(state.inv, key);
        const built = place(state, key, input.placeX, input.placeY);
        if (built !== null) {
          addParticles(input.placeX, input.placeY, 'spark', 10);
          addFloater(input.placeX, input.placeY - 24, 'Built!', '#f2c94c');
          events |= EVENT_BUILD;
        }
      }
    }

    // Buildings burn and age.
    updateBuildings(state, dt);

    // Night spawns, staggered so the wave arrives in groups.
    if (state.phase === 'night' && state.toSpawn > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.enemies.length < 16) {
        const group = Math.min(state.toSpawn, 1 + Math.floor(random() * 2));
        for (let i = 0; i < group; i += 1) spawnEnemy(state, random);
        state.toSpawn -= group;
        state.spawnTimer = ENEMY.spawnInterval;
      }
    }

    // Glooms hunt. Spikes bite anything that steps on them.
    const enemyEvents = { dissolved: 0, wallHit: false, wallBroken: false };
    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = state.enemies[i];
      const result = updateEnemy(state, enemy, dt, enemyEvents);
      if (result === 'hit-player') {
        if (hurtPlayer(state, ENEMY[enemy.type].damage, enemy.x, enemy.y)) {
          state.shake = 0.5;
          events |= EVENT_HIT;
        }
      }
      if (enemy.dead) {
        if (enemy.burn <= 0) {
          state.kills += 1;
          state.score += SCORE.kill;
          addParticles(enemy.x, enemy.y, 'poof', 12);
        } else {
          addParticles(enemy.x, enemy.y, 'ember', 8);
        }
        state.enemies.splice(i, 1);
        continue;
      }
      // Spikes underfoot.
      for (let s = state.spikes.length - 1; s >= 0; s -= 1) {
        const spike = state.spikes[s];
        if (Math.hypot(enemy.x - spike.x, enemy.y - spike.y) < enemy.radius + 24) {
          spike.charges -= 1;
          damageEnemy(enemy, spike.damage, 0, 0);
          addParticles(enemy.x, enemy.y, 'spark', 6);
          if (enemy.dead) {
            state.kills += 1;
            state.score += SCORE.kill;
            addParticles(enemy.x, enemy.y, 'poof', 12);
            state.enemies.splice(i, 1);
          }
          if (spike.charges <= 0) state.spikes.splice(s, 1);
          break;
        }
      }
    }
    if (enemyEvents.wallHit || enemyEvents.wallBroken) events |= EVENT_WALL;

    // Fire embers and drifting leaves.
    for (const fire of state.fires) burstEmbers(fire, dt);
    for (const leaf of state.leaves) {
      leaf.x += Math.sin(state.time * 0.5 + leaf.phase) * 8 * dt + leaf.speed * dt * 0.5;
      leaf.y += leaf.speed * dt * 0.5;
      if (leaf.y > WORLD.height) leaf.y = -10;
      if (leaf.x > WORLD.width) leaf.x = -10;
    }

    // Particles and floaters age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'ember' ? -14 : 60) * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }

    // Death.
    if (player.hp <= 0 && !state.over) {
      player.hp = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  return { state, reset, step, grant };
}

export { CENTRE };

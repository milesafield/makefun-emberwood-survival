// The screenshot scenes behind ?shot=start|gather|night|dawn. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (walk
// to the nearest tree or rock, swing when in range, light the fire, build), so the frame is
// what a real game looks like and the same seed always gives the same frame. The dawn scene
// stages a built base with the same build calls the player uses, then lets the rules run.

import { DAY_LENGTH, STEP } from './config.js';
import { CENTRE } from './world.js';
import { canAfford, canPlace, pay, place } from './craft.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** A blank input frame; the autopilot fills in what it wants each step. */
function blankInput() {
  return {
    moveX: 0, moveY: 0, aimX: 0, aimY: 0,
    swing: false, interact: false, eat: false,
    place: false, placeX: 0, placeY: 0, selectedBuild: null,
  };
}

/** A move vector toward (tx, ty) from the player, normalised. */
function moveToward(state, tx, ty) {
  const dx = tx - state.player.x;
  const dy = ty - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { x: 0, y: 0 };
  return { x: dx / dist, y: dy / dist };
}

/** The nearest alive tree or rock, or null. */
function nearestNode(state) {
  let best = null;
  let bestDist = Infinity;
  for (const tree of state.trees) {
    if (!tree.alive) continue;
    const d = Math.hypot(tree.x - state.player.x, tree.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = tree;
    }
  }
  for (const rock of state.rocks) {
    if (!rock.alive) continue;
    const d = Math.hypot(rock.x - state.player.x, rock.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = rock;
    }
  }
  return best;
}

/** One autopilot step: walk to the nearest tree or rock and swing when in range. */
function gatherStep(world) {
  const state = world.state;
  const input = blankInput();
  const node = nearestNode(state);
  if (node === null) return input;
  const dist = Math.hypot(node.x - state.player.x, node.y - state.player.y);
  const move = moveToward(state, node.x, node.y);
  input.moveX = move.x;
  input.moveY = move.y;
  input.aimX = node.x;
  input.aimY = node.y;
  if (dist < 68) input.swing = true;
  return input;
}

/** Walk to a point; returns the input and whether the player has arrived. */
function walkStep(world, tx, ty, range) {
  const state = world.state;
  const input = blankInput();
  const dist = Math.hypot(tx - state.player.x, ty - state.player.y);
  if (dist > range) {
    const move = moveToward(state, tx, ty);
    input.moveX = move.x;
    input.moveY = move.y;
    input.aimX = tx;
    input.aimY = ty;
    return { input, arrived: false };
  }
  input.aimX = tx;
  input.aimY = ty;
  return { input, arrived: true };
}

/** Build at (x, y) through the real rules: pay, then place. Returns true when built. */
function buildHere(world, key, x, y) {
  const state = world.state;
  if (!canAfford(state.inv, key) || !canPlace(state, key, x, y)) return false;
  pay(state.inv, key);
  return place(state, key, x, y) !== null;
}

/** Step the world for `seconds` with the autopilot's input each step. */
function runFor(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, pilot(world), false);
    if (world.state.over) break;
  }
}

/** The nearest alive tree within `range` of the centre, or undefined. */
function treeNearCentre(state, range) {
  return state.trees
    .filter((t) => t.alive && Math.hypot(t.x - CENTRE.x, t.y - CENTRE.y) < range)
    .sort((a, b) => Math.hypot(a.x - CENTRE.x, a.y - CENTRE.y) - Math.hypot(b.x - CENTRE.x, b.y - CENTRE.y))[0];
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score to
 * show. start: a morning title screen. gather: mid-day, chopping a tree. night: the first
 * night, the campfire lit, glooms at the edge of its light. dawn: day three's dawn over a
 * built base.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name !== 'gather' && name !== 'night' && name !== 'dawn') {
    runFor(world, 5, () => blankInput());
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'gather') {
    // Gather until the first tree falls, then walk to a tree near the campfire and stop
    // mid-swing at it, so the frame shows the chopping, the player and the clearing together.
    let seconds = 0;
    while (seconds < 25 && state.inv.wood < 3) {
      world.step(STEP, gatherStep(world), false);
      seconds += STEP;
      if (state.over) break;
    }
    const near = treeNearCentre(state, 520);
    if (near !== undefined) {
      for (let i = 0; i < 600; i += 1) {
        const input = blankInput();
        const dist = Math.hypot(near.x - state.player.x, near.y - state.player.y);
        const move = moveToward(state, near.x, near.y);
        input.moveX = move.x;
        input.moveY = move.y;
        input.aimX = near.x;
        input.aimY = near.y;
        if (dist < 68) input.swing = true;
        world.step(STEP, input, false);
        if (state.player.swingAnim > 0 && dist < 68) break;
        if (state.over) break;
      }
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'night') {
    // Gather through the day: wood for the fire, torches, a wall and spikes, stone for the spikes.
    let seconds = 0;
    while (seconds < 55 && (state.inv.wood < 15 || state.inv.stone < 2)) {
      world.step(STEP, gatherStep(world), false);
      seconds += STEP;
      if (state.over) break;
    }
    // Light the campfire.
    let arrived = false;
    for (let i = 0; i < 600 && !arrived; i += 1) {
      const step = walkStep(world, CENTRE.x, CENTRE.y, 80);
      arrived = step.arrived;
      if (arrived) step.input.interact = true;
      world.step(STEP, step.input, false);
    }
    // Build: two torches flanking the fire, a wall on the approach, spikes before it.
    buildHere(world, 'torch', CENTRE.x - 150, CENTRE.y + 60);
    buildHere(world, 'torch', CENTRE.x + 150, CENTRE.y - 60);
    buildHere(world, 'wall', CENTRE.x + 40, CENTRE.y + 190);
    buildHere(world, 'spikes', CENTRE.x - 60, CENTRE.y + 190);
    // Fast-forward to night, then let the wave arrive at the firelight's edge.
    state.time = DAY_LENGTH * 0.68 + 1;
    state.timeOfDay = 0.68 + 1 / DAY_LENGTH;
    state.phase = 'night';
    state.night = 1;
    state.toSpawn = 8;
    state.spawnTimer = 0.2;
    runFor(world, 13, (w) => {
      const input = blankInput();
      // Stand by the fire and swing at anything that comes close.
      const foe = w.state.enemies.find((e) => !e.dead && Math.hypot(e.x - w.state.player.x, e.y - w.state.player.y) < 90);
      if (foe !== undefined) {
        input.aimX = foe.x;
        input.aimY = foe.y;
        input.swing = true;
      } else {
        const move = moveToward(w.state, CENTRE.x + 40, CENTRE.y + 40);
        input.moveX = move.x;
        input.moveY = move.y;
        input.aimX = CENTRE.x + 200;
        input.aimY = CENTRE.y;
      }
      return input;
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // dawn: day three, a built base, the last glooms burning off in the sunrise.
  world.grant(30, 20, 6);
  state.day = 3;
  state.night = 2;
  state.time = DAY_LENGTH * 2 + 2;
  state.timeOfDay = 2 / DAY_LENGTH;
  state.phase = 'day';
  state.score = 240;
  state.kills = 9;
  state.gathered = 21;
  const fire = state.fires[0];
  fire.lit = true;
  fire.fuel = 80;
  buildHere(world, 'torch', CENTRE.x - 170, CENTRE.y + 70);
  buildHere(world, 'torch', CENTRE.x + 170, CENTRE.y - 70);
  buildHere(world, 'torch', CENTRE.x - 40, CENTRE.y - 190);
  buildHere(world, 'wall', CENTRE.x - 120, CENTRE.y + 200);
  buildHere(world, 'wall', CENTRE.x + 60, CENTRE.y + 200);
  buildHere(world, 'wall', CENTRE.x + 190, CENTRE.y + 60);
  buildHere(world, 'spikes', CENTRE.x - 30, CENTRE.y + 200);
  buildHere(world, 'spikes', CENTRE.x + 190, CENTRE.y - 60);
  // A few glooms caught by the sunrise, burning as they dissolve.
  const spots = [
    [CENTRE.x - 260, CENTRE.y - 120],
    [CENTRE.x + 280, CENTRE.y + 90],
    [CENTRE.x + 120, CENTRE.y - 280],
    [CENTRE.x - 300, CENTRE.y + 160],
  ];
  for (const [x, y] of spots) {
    state.enemies.push({
      type: 'shade', x, y, hp: 45, maxHp: 45, speed: 64, radius: 15,
      attackT: 0, wallT: 0, wobble: 1, burn: 1, dead: false, hitFlash: 0,
    });
  }
  state.player.x = CENTRE.x + 60;
  state.player.y = CENTRE.y + 110;
  state.inv.wood = 11;
  state.inv.stone = 6;
  state.inv.berry = 4;
  runFor(world, 1.5, () => blankInput());
  return { screen: SCREEN_PLAY, best: 240 };
}

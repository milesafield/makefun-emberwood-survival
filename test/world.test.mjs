// Headless logic tests for Emberwood's world: gathering, fire, building, night spawns, the
// firelight keep-out, eating, death, rainy nights and the glooms-left count. Run from the repo
// root: `node test/world.test.mjs`.
import { createWorld, EVENT_GATHER, EVENT_OVER } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { canAfford, canPlace, pay, place, tendFire } from '../game/src/craft.js';
import { countForNight, gloomsLeft, typesForNight } from '../game/src/enemies.js';
import { STEP } from '../game/src/config.js';

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}`);
  }
}

function blank() {
  return { moveX: 0, moveY: 0, aimX: 0, aimY: 0, swing: false, interact: false, eat: false, place: false, placeX: 0, placeY: 0, selectedBuild: null };
}

function freshWorld(seed = 1) {
  const world = createWorld(createRandom(seed));
  world.reset();
  return world;
}

function stepFor(world, seconds, inputFn) {
  const steps = Math.round(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    events |= world.step(STEP, inputFn(world.state, i), false);
  }
  return events;
}

function chopAt(world, node, seconds) {
  const state = world.state;
  state.player.x = node.x - 50;
  state.player.y = node.y;
  stepFor(world, seconds, (s) => {
    const input = blank();
    input.aimX = node.x;
    input.aimY = node.y;
    input.swing = s.player.swingT <= 0;
    return input;
  });
}

// 1. Chopping a tree yields wood.
{
  const world = freshWorld();
  const tree = world.state.trees.find((t) => t.alive);
  chopAt(world, tree, 2);
  check('chopping a tree gives 3 wood', world.state.inv.wood === 3);
  check('the felled tree is gone', tree.alive === false);
}

// 2. Mining a rock yields stone; picking a bush yields berries.
{
  const world = freshWorld();
  const rock = world.state.rocks.find((r) => r.alive);
  chopAt(world, rock, 2);
  check('mining a rock gives 2 stone', world.state.inv.stone === 2);
  const bush = world.state.bushes.find((b) => b.alive);
  chopAt(world, bush, 1);
  check('picking a bush gives 2 berries', world.state.inv.berry === 2);
}

// 3. Lighting the campfire and feeding it.
{
  const world = freshWorld();
  world.grant(5, 0, 0);
  world.state.player.x = 1024;
  world.state.player.y = 720 + 60;
  const lit = tendFire(world.state);
  check('campfire lights with 3 wood', lit === 'lit' && world.state.fires[0].lit === true);
  check('lighting costs 3 wood', world.state.inv.wood === 2);
  const fed = tendFire(world.state);
  check('feeding the fire costs 1 wood', fed === 'fed' && world.state.inv.wood === 1);
}

// 4. Building: pay and place a wall, a torch and spikes.
{
  const world = freshWorld();
  world.grant(20, 20, 0);
  const state = world.state;
  check('can afford a wall', canAfford(state.inv, 'wall'));
  check('can place a wall in the open', canPlace(state, 'wall', 700, 500));
  pay(state.inv, 'wall');
  const wall = place(state, 'wall', 700, 500);
  check('wall placed and paid for', wall !== null && state.walls.length === 1 && state.inv.wood === 16);
  check('cannot place on top of the wall', !canPlace(state, 'wall', 700, 500));
  pay(state.inv, 'torch');
  const torch = place(state, 'torch', 900, 900);
  check('torch placed', torch !== null && state.torches.length === 1);
}

// 5. Night falls, glooms spawn, and they will not cross lit firelight.
{
  const world = freshWorld();
  const state = world.state;
  world.grant(10, 0, 0);
  state.player.x = 1024;
  state.player.y = 720 + 60;
  tendFire(state);
  state.time = 80 * 0.68;
  state.timeOfDay = 0.68;
  state.phase = 'night';
  state.night = 1;
  state.toSpawn = 6;
  state.spawnTimer = 0.1;
  stepFor(world, 12, () => blank());
  check('night spawns glooms', state.enemies.length > 0);
  const fire = state.fires[0];
  const inside = state.enemies.filter((e) => Math.hypot(e.x - fire.x, e.y - fire.y) < fire.radius - 20);
  check('no gloom crossed into the firelight', inside.length === 0);
  check('the player is unhurt inside the light', state.player.hp === 100);
}

// 6. Without a lit fire, a gloom reaches and hurts the player.
{
  const world = freshWorld();
  const state = world.state;
  state.time = 80 * 0.68;
  state.timeOfDay = 0.68;
  state.phase = 'night';
  state.night = 1;
  state.enemies.push({
    type: 'shade', x: state.player.x + 100, y: state.player.y, hp: 22, maxHp: 22,
    speed: 64, radius: 15, attackT: 0, wallT: 0, wobble: 0, burn: 0, dead: false, hitFlash: 0,
  });
  stepFor(world, 4, () => blank());
  check('a gloom hurts an unprotected player', state.player.hp < 100);
}

// 7. Eating a berry restores hunger and health.
{
  const world = freshWorld();
  const state = world.state;
  world.grant(0, 0, 2);
  state.player.hunger = 40;
  state.player.hp = 80;
  let first = true;
  stepFor(world, 0.1, () => {
    const input = blank();
    input.eat = first;
    first = false;
    return input;
  });
  check('eating a berry restores hunger', state.player.hunger > 69 && state.player.hunger <= 70);
  check('eating a berry restores health', state.player.hp > 85 && state.player.hp <= 87);
}

// 8. Dawn burns the glooms away.
{
  const world = freshWorld();
  const state = world.state;
  state.time = 80 * 0.68;
  state.timeOfDay = 0.68;
  state.phase = 'night';
  state.night = 1;
  state.enemies.push({
    type: 'shade', x: 500, y: 500, hp: 22, maxHp: 22,
    speed: 64, radius: 15, attackT: 0, wallT: 0, wobble: 0, burn: 0, dead: false, hitFlash: 0,
  });
  state.time = 80 * 0.999;
  state.timeOfDay = 0.999;
  stepFor(world, 3, () => blank());
  check('dawn burns glooms away', state.enemies.length === 0);
  check('dawn scores a night survived', state.score >= 100);
}

// 9. Death ends the game.
{
  const world = freshWorld();
  const state = world.state;
  state.player.hp = 5;
  // Night, so the brute hunts instead of burning in the dawn light.
  state.time = 80 * 0.8;
  state.timeOfDay = 0.8;
  state.phase = 'night';
  state.enemies.push({
    type: 'brute', x: state.player.x + 20, y: state.player.y, hp: 65, maxHp: 65,
    speed: 44, radius: 22, attackT: 0, wallT: 0, wobble: 0, burn: 0, dead: false, hitFlash: 0,
  });
  const events = stepFor(world, 2, () => blank());
  check('death sets the over flag', state.over === true);
  check('death fires EVENT_OVER', (events & EVENT_OVER) !== 0);
}

// 10. A full day of autopilot gathering: no errors, resources collected.
{
  const world = freshWorld(7);
  const state = world.state;
  stepFor(world, 40, (s) => {
    const input = blank();
    let best = null;
    let bestDist = Infinity;
    for (const tree of s.trees) {
      if (!tree.alive) continue;
      const d = Math.hypot(tree.x - s.player.x, tree.y - s.player.y);
      if (d < bestDist) {
        bestDist = d;
        best = tree;
      }
    }
    if (best === null) return input;
    const dx = best.x - s.player.x;
    const dy = best.y - s.player.y;
    const dist = Math.hypot(dx, dy) || 1;
    input.moveX = dx / dist;
    input.moveY = dy / dist;
    input.aimX = best.x;
    input.aimY = best.y;
    if (bestDist < 68) input.swing = s.player.swingT <= 0;
    return input;
  });
  check('autopilot gathers wood over a day', state.inv.wood > 0 && state.gathered > 0);
  check('the player is alive after a day', !state.over && state.player.hp > 0);
}

// 11. Night waves grow: more glooms on night 3 than night 1, and new types join.
{
  check('night 1 brings 7 glooms', countForNight(1) === 7);
  check('night 3 brings 13 glooms', countForNight(3) === 13);
  check('night 1 has shades only', typesForNight(1).join(',') === 'shade');
  check('night 3 adds skitters and brutes', typesForNight(3).join(',') === 'shade,skitter,brute');
}

// 12. Rain: a night may rain (seeded), dawn dries it, and the count of glooms left is exact.
{
  let rainy = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const world = freshWorld(seed);
    const state = world.state;
    // Jump the clock to just before night so the phase change rolls the weather.
    state.time = 80 * 0.679;
    state.timeOfDay = 0.679;
    state.phase = 'dusk';
    stepFor(world, 1, () => blank());
    if (state.phase === 'night' && state.rain > 0) rainy += 1;
    check(`seed ${seed}: rain, when it falls, is within range`, state.rain === 0 || (state.rain >= 0.35 && state.rain <= 0.9));
  }
  check('some nights rain across seeds', rainy > 0 && rainy < 12);
  const world = freshWorld(3);
  const state = world.state;
  state.phase = 'night';
  state.night = 2;
  state.toSpawn = 5;
  state.enemies.push({ type: 'shade', x: 500, y: 500, hp: 22, maxHp: 22, speed: 64, radius: 15, attackT: 0, wallT: 0, wobble: 0, burn: 0, dead: false, hitFlash: 0 });
  check('glooms left counts spawned and unspawned', gloomsLeft(state) === 6);
}

// 13. Bushes regrow their berries after the regrow time.
{
  const world = freshWorld();
  const bush = world.state.bushes.find((b) => b.alive);
  chopAt(world, bush, 1);
  check('bush is empty after picking', world.state.inv.berry === 2 && bush.alive === false);
  stepFor(world, 31, () => blank());
  check('bush regrows berries', bush.alive === true && bush.berries === 2);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

// Emberwood — unit tests for the pure game logic.
//
// Run with: node --test test/test.mjs
// These tests import only the modules that never touch the DOM or the canvas
// (config, rng, world, player, glooms), so they run in plain Node.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, DAY, PLAYER, BUILD, FIRE, GLOOMS, nightRoster, nightIsRainy, SCORE } from '../game/src/config.js';
import { mulberry32, hashSeed, range, rangeInt, pick } from '../game/src/rng.js';
import { generateWorld, nearestNode, harvest, countNodes } from '../game/src/world.js';
import { createPlayer, updatePlayer, swingAxe, eatBerry, hurtPlayer, canAfford, placeBuilding } from '../game/src/player.js';
import { createGloom, spawnNight, pickTarget, updateGlooms, dawnBurn, gloomsLeft } from '../game/src/glooms.js';

function testWorld(seed = 'test-1') {
  return generateWorld(seed);
}

function testPlayer(world) {
  return createPlayer(world.spawn);
}

describe('rng', () => {
  it('the same seed always deals the same numbers', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) assert.equal(a(), b());
  });

  it('different seeds deal different numbers', () => {
    const a = mulberry32(1)();
    const b = mulberry32(2)();
    assert.notEqual(a, b);
  });

  it('hashSeed is stable for the same text', () => {
    assert.equal(hashSeed('emberwood'), hashSeed('emberwood'));
    assert.notEqual(hashSeed('emberwood'), hashSeed('emberwoo'));
  });

  it('range stays inside its bounds', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      const v = range(rng, 5, 9);
      assert.ok(v >= 5 && v < 9);
    }
  });

  it('rangeInt stays inside its bounds, inclusive', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      const v = rangeInt(rng, 1, 3);
      assert.ok(v >= 1 && v <= 3);
    }
  });

  it('pick only returns members of the list', () => {
    const rng = mulberry32(9);
    for (let i = 0; i < 50; i++) assert.ok(['a', 'b'].includes(pick(rng, ['a', 'b'])));
  });
});

describe('world generation', () => {
  it('the same seed grows the same forest', () => {
    const a = testWorld('seed-5');
    const b = testWorld('seed-5');
    assert.deepEqual(a.nodes, b.nodes);
    assert.deepEqual(a.pit, b.pit);
  });

  it('a different seed grows a different forest', () => {
    const a = testWorld('seed-5');
    const b = testWorld('seed-6');
    assert.notDeepEqual(a.nodes, b.nodes);
  });

  it('the clearing holds trees, rocks and bushes', () => {
    const world = testWorld();
    assert.ok(countNodes(world, 'tree') >= 30);
    assert.ok(countNodes(world, 'rock') >= 10);
    assert.ok(countNodes(world, 'bush') >= 10);
  });

  it('no node grows inside the clearing', () => {
    const world = testWorld();
    for (const node of world.nodes) {
      const d = Math.hypot(node.x - WORLD.clearingX, node.y - WORLD.clearingY);
      assert.ok(d > WORLD.clearingRadius);
    }
  });

  it('the pit sits at the middle of the clearing, unlit', () => {
    const world = testWorld();
    assert.equal(world.pit.x, WORLD.clearingX);
    assert.equal(world.pit.y, WORLD.clearingY);
    assert.equal(world.pit.lit, false);
  });

  it('a tree pays wood and is spent after three hits', () => {
    const world = testWorld();
    const tree = world.nodes.find((n) => n.kind === 'tree');
    const first = harvest(tree);
    assert.equal(first.resource, 'wood');
    assert.equal(first.amount, 2);
    harvest(tree);
    const last = harvest(tree);
    assert.equal(last.spent, true);
    assert.equal(harvest(tree), null);
  });

  it('a rock pays stone, a bush pays berries', () => {
    const world = testWorld();
    const rock = world.nodes.find((n) => n.kind === 'rock');
    assert.equal(harvest(rock).resource, 'stone');
    const bush = world.nodes.find((n) => n.kind === 'bush');
    assert.equal(harvest(bush).resource, 'berries');
  });

  it('nearestNode finds the closest living node in reach', () => {
    const world = testWorld();
    const node = world.nodes[0];
    const found = nearestNode(world, node.x, node.y, 50);
    assert.equal(found, node);
    assert.equal(nearestNode(world, 0, 0, 10), null);
  });
});

describe('player', () => {
  it('Ash starts at the spawn with full health and hunger', () => {
    const world = testWorld();
    const p = testPlayer(world);
    assert.equal(p.hp, PLAYER.maxHp);
    assert.equal(p.hunger, PLAYER.maxHunger);
    assert.equal(p.wood, 0);
    assert.equal(p.dead, false);
  });

  it('walking moves Ash and never leaves the world', () => {
    const world = testWorld();
    const p = testPlayer(world);
    const x0 = p.x;
    updatePlayer(p, new Set(['right']), 1, world, true, false);
    assert.ok(p.x > x0);
    p.x = WORLD.width - 1;
    updatePlayer(p, new Set(['right']), 1, world, true, false);
    assert.ok(p.x <= WORLD.width - PLAYER.radius);
  });

  it('hunger drains on a clock and starving drains health', () => {
    const world = testWorld();
    const p = testPlayer(world);
    updatePlayer(p, new Set(), DAY.hungerSpan / 2, world, true, false);
    assert.ok(p.hunger < 55 && p.hunger > 45);
    p.hunger = 0;
    const hp0 = p.hp;
    updatePlayer(p, new Set(), 1, world, true, false);
    assert.ok(p.hp < hp0);
  });

  it('health creeps back in daylight on a full belly', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.hp = 50;
    p.hunger = 90;
    updatePlayer(p, new Set(), 10, world, true, false);
    assert.ok(p.hp > 50);
  });

  it('a berry fills the belly and is spent', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.hunger = 40;
    p.berries = 1;
    assert.equal(eatBerry(p), true);
    assert.equal(p.berries, 0);
    assert.equal(p.hunger, 65);
    assert.equal(eatBerry(p), false);
  });

  it('a hit hurts once, then the hurt cooldown protects Ash', () => {
    const world = testWorld();
    const p = testPlayer(world);
    assert.equal(hurtPlayer(p, 10), true);
    assert.equal(p.hp, 90);
    assert.equal(hurtPlayer(p, 10), false);
    assert.equal(p.hp, 90);
  });

  it('enough damage kills Ash', () => {
    const world = testWorld();
    const p = testPlayer(world);
    hurtPlayer(p, 200);
    assert.equal(p.dead, true);
  });

  it('the axe gathers what it reaches', () => {
    const world = testWorld();
    const p = testPlayer(world);
    const tree = world.nodes.find((n) => n.kind === 'tree');
    p.x = tree.x - 60;
    p.y = tree.y;
    p.aim = 0;
    const report = swingAxe(p, world);
    assert.equal(report.swung, true);
    assert.equal(report.hit, true);
    assert.equal(p.wood, 2);
  });

  it('the axe cannot swing twice inside its cooldown', () => {
    const world = testWorld();
    const p = testPlayer(world);
    swingAxe(p, world);
    assert.equal(swingAxe(p, world).swung, false);
  });

  it('a torch costs wood and stretches the light', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.wood = 2;
    assert.equal(canAfford(p, 'torch'), true);
    const made = placeBuilding(p, world, [], 'torch');
    assert.ok(made);
    assert.equal(p.wood, 0);
    assert.equal(p.hasTorch, true);
    assert.ok(p.lightRadius > 130);
  });

  it('a build the pack cannot pay for is refused', () => {
    const world = testWorld();
    const p = testPlayer(world);
    assert.equal(canAfford(p, 'wall'), false);
    assert.equal(placeBuilding(p, world, [], 'wall'), null);
  });

  it('spikes cost wood and stone together', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.wood = 2;
    p.stone = 1;
    const buildings = [];
    assert.ok(placeBuilding(p, world, buildings, 'spikes'));
    assert.equal(buildings.length, 1);
    assert.equal(p.stone, 0);
  });

  it('the campfire only lights on the pit, once, from close by', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.wood = 5;
    p.x = world.pit.x + 500;
    assert.equal(placeBuilding(p, world, [], 'fire'), null);
    p.x = world.pit.x + 50;
    p.y = world.pit.y;
    assert.ok(placeBuilding(p, world, [], 'fire'));
    assert.equal(world.pit.lit, true);
    p.wood = 5;
    assert.equal(placeBuilding(p, world, [], 'fire'), null);
  });

  it('a lit fire drinks its fuel and goes out', () => {
    const world = testWorld();
    const p = testPlayer(world);
    world.pit.lit = true;
    world.pit.fuel = 0.05;
    updatePlayer(p, new Set(), 2, world, false, false);
    assert.equal(world.pit.lit, false);
  });
});

describe('glooms', () => {
  it('night one brings seven glooms, all shades', () => {
    const roster = nightRoster(1);
    assert.equal(roster.length, 7);
    assert.ok(roster.every((k) => k === 'shade'));
  });

  it('later nights bring more glooms and faster kinds', () => {
    assert.equal(nightRoster(2).length, 10);
    assert.ok(nightRoster(2).includes('skitter'));
    assert.ok(nightRoster(3).includes('brute'));
    assert.equal(nightRoster(5).length, 19);
  });

  it('a skitter is faster than a shade, a brute hits harder', () => {
    assert.ok(GLOOMS.skitter.speed > GLOOMS.shade.speed);
    assert.ok(GLOOMS.brute.damage > GLOOMS.shade.damage);
    assert.ok(GLOOMS.brute.hp > GLOOMS.shade.hp);
  });

  it('spawnNight puts the whole roster at the forest edge', () => {
    const rng = mulberry32(3);
    const pack = spawnNight(1, rng);
    assert.equal(pack.length, 7);
    for (const g of pack) {
      const d = Math.hypot(g.x - WORLD.clearingX, g.y - WORLD.clearingY);
      assert.ok(d > 700);
    }
  });

  it('a gloom walks toward Ash', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.x = 1000;
    p.y = 700;
    const g = createGloom('shade', 800, 700);
    const d0 = Math.hypot(g.x - p.x, g.y - p.y);
    updateGlooms([g], p, [], world, 1, false);
    const d1 = Math.hypot(g.x - p.x, g.y - p.y);
    assert.ok(d1 < d0);
  });

  it('a gloom that reaches Ash hurts him', () => {
    const world = testWorld();
    const p = testPlayer(world);
    const g = createGloom('shade', p.x + 30, p.y);
    const report = updateGlooms([g], p, [], world, 1, false);
    assert.equal(report.hits.length, 1);
    assert.equal(report.hits[0].target, 'player');
  });

  it('a nearer wall draws the gloom off Ash', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.x = 1000;
    p.y = 700;
    const wall = { kind: 'wall', x: 850, y: 700, hp: 60 };
    const g = createGloom('shade', 800, 700);
    const target = pickTarget(g, p, [wall]);
    assert.equal(target.kind, 'building');
  });

  it('a gloom chews a wall until it breaks', () => {
    const world = testWorld();
    const p = testPlayer(world);
    p.x = 1000;
    p.y = 700;
    const buildings = [{ kind: 'wall', x: 830, y: 700, hp: 10 }];
    const g = createGloom('brute', 800, 700);
    const report = updateGlooms([g], p, buildings, world, 1, false);
    assert.equal(report.broke.length, 1);
    assert.equal(buildings.length, 0);
  });

  it('firelight smoulders a gloom standing in it', () => {
    const world = testWorld();
    const p = testPlayer(world);
    world.pit.lit = true;
    world.pit.fuel = 30;
    const g = createGloom('shade', world.pit.x + 50, world.pit.y);
    const hp0 = g.hp;
    updateGlooms([g], p, [], world, 1, true);
    assert.ok(g.hp < hp0);
  });

  it('spikes cut a gloom standing on them', () => {
    const world = testWorld();
    const p = testPlayer(world);
    const buildings = [{ kind: 'spikes', x: 800, y: 700, hp: 40 }];
    const g = createGloom('shade', 800, 700);
    const hp0 = g.hp;
    updateGlooms([g], p, buildings, world, 1, false);
    assert.ok(g.hp < hp0);
  });

  it('dawn burns every gloom where it stands', () => {
    const pack = [createGloom('shade', 100, 100), createGloom('brute', 200, 200)];
    const dead = dawnBurn(pack);
    assert.equal(dead.length, 2);
    assert.equal(pack.length, 0);
    assert.equal(gloomsLeft(pack), 0);
  });

  it('a rainy night only comes from night two, about half the time', () => {
    assert.equal(nightIsRainy(1, 0), false);
    assert.equal(nightIsRainy(2, 0.1), true);
    assert.equal(nightIsRainy(2, 0.9), false);
  });

  it('the score adds nights, kills and gatherings', () => {
    const total = 2 * SCORE.perNight + 5 * SCORE.perKill + 10 * SCORE.perGather;
    assert.equal(total, 200 + 50 + 20);
  });

  it('the fire drinks faster in the rain', () => {
    assert.ok(FIRE.burnPerSecond * FIRE.rainMultiplier > FIRE.burnPerSecond);
  });
});

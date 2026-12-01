// Emberwood — the forest clearing: what grows where, and what an axe gets out of it.
//
// The world is one clearing in a big forest. Trees give wood, boulders give
// stone, berry bushes give food. Each node takes a few hits before it is spent,
// so gathering is a rhythm — walk up, swing, move on — not a single click.
// Generation is seeded, so the same seed always grows the same clearing.

import { WORLD, GATHER } from './config.js';
import { mulberry32, hashSeed, range, rangeInt } from './rng.js';

export const NODE_RADIUS = { tree: 26, rock: 24, bush: 22 };

// How many of each thing the forest holds.
const COUNTS = { tree: 46, rock: 20, bush: 16 };

function farFromClearing(x, y) {
  const dx = x - WORLD.clearingX;
  const dy = y - WORLD.clearingY;
  return Math.hypot(dx, dy) > WORLD.clearingRadius + 60;
}

function farFromOthers(nodes, x, y, gap) {
  for (const n of nodes) {
    if (Math.hypot(n.x - x, n.y - y) < gap) return false;
  }
  return true;
}

function scatter(rng, nodes, kind, count, gap) {
  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 40) {
    tries++;
    const x = range(rng, 70, WORLD.width - 70);
    const y = range(rng, 70, WORLD.height - 70);
    if (!farFromClearing(x, y)) continue;
    if (!farFromOthers(nodes, x, y, gap)) continue;
    nodes.push({
      id: `${kind}-${placed}`,
      kind,
      x,
      y,
      hitsLeft: GATHER.hitsPerNode[kind],
      maxHits: GATHER.hitsPerNode[kind],
      // A little variety so no two trees lean quite the same way.
      lean: range(rng, -0.08, 0.08),
      size: range(rng, 0.85, 1.2),
      shade: rangeInt(rng, 0, 2),
    });
    placed++;
  }
  return placed;
}

export function generateWorld(seedText) {
  const seed = typeof seedText === 'number' ? seedText : hashSeed(String(seedText));
  const rng = mulberry32(seed);
  const nodes = [];
  scatter(rng, nodes, 'tree', COUNTS.tree, 110);
  scatter(rng, nodes, 'rock', COUNTS.rock, 120);
  scatter(rng, nodes, 'bush', COUNTS.bush, 130);
  return {
    seed,
    width: WORLD.width,
    height: WORLD.height,
    nodes,
    // The fire pit sits at the middle of the clearing; Ash starts beside it.
    pit: { x: WORLD.clearingX, y: WORLD.clearingY, lit: false, fuel: 0 },
    spawn: { x: WORLD.clearingX - 90, y: WORLD.clearingY + 40 },
  };
}

// The closest living node of any kind within reach of a point, if there is one.
export function nearestNode(world, x, y, reach) {
  let best = null;
  let bestDist = reach;
  for (const node of world.nodes) {
    if (node.hitsLeft <= 0) continue;
    const d = Math.hypot(node.x - x, node.y - y) - NODE_RADIUS[node.kind];
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

// One axe hit on a node. Returns what came off it, or null when nothing was hit.
export function harvest(node) {
  if (!node || node.hitsLeft <= 0) return null;
  node.hitsLeft -= 1;
  const resource = node.kind === 'tree' ? 'wood' : node.kind === 'rock' ? 'stone' : 'berries';
  return { resource, amount: GATHER.yieldPerHit[node.kind], spent: node.hitsLeft <= 0 };
}

export function countNodes(world, kind) {
  return world.nodes.filter((n) => n.kind === kind && n.hitsLeft > 0).length;
}

export function livingNodes(world) {
  return world.nodes.filter((n) => n.hitsLeft > 0);
}

// Emberwood — tuning constants. One place for every number the game balances on,
// so the rest of the code reads like a design document instead of a pile of magic
// numbers. All times are seconds, all distances pixels, all sizes in world units.

export const WORLD = {
  width: 2048,
  height: 1440,
  // The clearing in the middle of the forest, where the fire pit waits.
  clearingX: 1024,
  clearingY: 720,
  clearingRadius: 260,
};

export const DAY = {
  // One full day-night cycle, in seconds.
  length: 80,
  // The first part of the cycle is daylight; the rest is night.
  daylight: 50,
  // Hunger drains from full to empty over this many seconds.
  hungerSpan: 300,
};

// What a swing of the axe costs, and what each node pays out.
export const GATHER = {
  reach: 92, // how far the axe reaches
  arc: 1.15, // half-angle of the swing cone, in radians
  hitsPerNode: { tree: 3, rock: 4, bush: 2 },
  yieldPerHit: { tree: 2, rock: 2, bush: 2 },
};

export const PLAYER = {
  radius: 20,
  speed: 235,
  maxHp: 100,
  maxHunger: 100,
  axeCooldown: 0.34,
  // Health creeps back while the sun is up and the belly is more than half full.
  dayRegen: 1.6,
  // Starving drains health instead of hunger.
  starveDrain: 2.0,
  berryHunger: 25,
  hurtCooldown: 0.9,
};

// What each build costs, and what it does. Costs are paid in gathered resources.
export const BUILD = {
  torch: { wood: 2, stone: 0, label: 'Torch', hint: 'light that follows you' },
  wall: { wood: 3, stone: 0, label: 'Wall', hint: 'blocks the glooms' },
  spikes: { wood: 2, stone: 1, label: 'Spikes', hint: 'hurts what steps on them' },
  fire: { wood: 5, stone: 0, label: 'Campfire', hint: 'light the pit, hold the night' },
};

// The fire pit drinks wood while it burns; rain makes it thirstier.
export const FIRE = {
  lightRadius: 300,
  burnPerSecond: 1 / 25,
  rainMultiplier: 1.6,
  // Glooms caught in the firelight take this much damage a second.
  lightDamage: 6,
};

// One kind of gloom for each stage of the night. Later nights mix them.
export const GLOOMS = {
  shade: { hp: 30, speed: 52, damage: 10, radius: 18, score: 1 },
  skitter: { hp: 18, speed: 118, damage: 7, radius: 13, score: 1 },
  brute: { hp: 95, speed: 38, damage: 18, radius: 27, score: 2 },
};

// How many glooms each night brings, and which kinds show up when.
export function nightRoster(night) {
  const count = 4 + 3 * night;
  const roster = [];
  for (let i = 0; i < count; i++) {
    if (night >= 3 && i % 5 === 4) roster.push('brute');
    else if (night >= 2 && i % 3 === 2) roster.push('skitter');
    else roster.push('shade');
  }
  return roster;
}

// A rainy night happens about half the time from night two on.
export function nightIsRainy(night, roll) {
  return night >= 2 && roll < 0.5;
}

export const SCORE = {
  perNight: 100,
  perKill: 10,
  perGather: 2,
};

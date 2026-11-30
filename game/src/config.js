// Emberwood, rebuilt — every tuning number and colour in one place.
//
// The game is a top-down survival game on a 2048x1440 forest clearing. The camera shows a
// 1280x720 window of it and follows the player. One day cycle lasts 80 seconds: a long day for
// gathering, a short dusk as the warning, then a night of glooms.

export const WORLD = { width: 2048, height: 1440 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day cycle, in seconds. */
export const DAY_LENGTH = 80;
/** Fraction of the cycle where day ends and dusk begins. */
export const DAY_END = 0.55;
/** Fraction of the cycle where dusk ends and night begins. */
export const DUSK_END = 0.68;

export const PLAYER = {
  radius: 16,
  speed: 215,
  hp: 100,
  hunger: 100,
  /** Seconds for hunger to drain from full to empty. */
  hungerSeconds: 300,
  /** Health regained per second while hunger stays above the regen line. */
  regenPerSecond: 1.5,
  regenHungerAbove: 60,
  /** Health lost per second while starving. */
  starvePerSecond: 2,
  /** Seconds of invulnerability after taking a hit. */
  invulnerable: 0.8,
  /** Axe swing cooldown, in seconds. */
  swingCooldown: 0.38,
  /** Axe reach in pixels, and the arc it covers in radians. */
  swingRange: 76,
  swingArc: 1.9,
  /** Axe damage: a shade takes two swings, a skitter one, a brute five. */
  axeDamage: 15,
  knockback: 170,
};

export const TREE = { hits: 3, wood: 3, count: 15 };
export const ROCK = { hits: 3, stone: 2, count: 8 };
export const BUSH = { hits: 1, berries: 2, regrowSeconds: 30, count: 9 };

/** Eating one berry: hunger and health restored. */
export const BERRY = { hunger: 30, health: 6 };

export const FIRE = {
  /** Wood it costs to light the campfire. */
  lightCost: 3,
  /** Wood per second a lit campfire burns. One wood lasts 25 seconds. */
  burnPerSecond: 1 / 25,
  /** Light radius in pixels; glooms will not cross into it. */
  radius: 285,
};

export const BUILD = {
  campfire: { name: 'Campfire', key: '1', wood: 5, stone: 3, radius: 285 },
  torch: { name: 'Torch', key: '2', wood: 2, stone: 0, radius: 135, lifeSeconds: 45 },
  wall: { name: 'Wall', key: '3', wood: 4, stone: 0, hp: 60 },
  spikes: { name: 'Spikes', key: '4', wood: 3, stone: 2, damage: 45, charges: 5 },
};

export const ENEMY = {
  shade: { name: 'Shade', hp: 22, speed: 64, damage: 10, radius: 15, firstNight: 1 },
  skitter: { name: 'Skitter', hp: 12, speed: 122, damage: 7, radius: 11, firstNight: 2 },
  brute: { name: 'Brute', hp: 65, speed: 44, damage: 18, radius: 22, firstNight: 3 },
  /** Glooms per night: base + perNight * night, arriving in small groups. */
  baseCount: 4,
  perNight: 3,
  spawnInterval: 1.1,
  /** Health per second a gloom loses in the dawn light. */
  dawnBurnPerSecond: 25,
  /** How often a gloom chews a wall, and for how much. */
  wallAttackInterval: 0.9,
  wallAttackDamage: 8,
  /** Contact attack cooldown per gloom. */
  attackCooldown: 1.0,
};

/** Some nights bring rain: the chance a night is rainy, and how hard it can fall. */
export const RAIN = { chance: 0.45, minIntensity: 0.35, maxIntensity: 0.9 };

export const SCORE = { night: 100, kill: 10, gathered: 2 };

export const PALETTE = {
  grassDay: '#4a7a3f',
  grassDusk: '#5d6b38',
  grassNight: '#16241c',
  dirt: '#6b543a',
  dirtDark: '#54402c',
  trunk: '#4a3220',
  pine: '#2c5a34',
  pineDark: '#22452a',
  pineLight: '#3a7046',
  rock: '#8d9299',
  rockDark: '#6e737a',
  bush: '#2e5d33',
  berry: '#e5484d',
  playerCloak: '#2f6b4f',
  playerCloakDark: '#245540',
  playerSkin: '#e8b98a',
  playerHair: '#3a2a1a',
  axeWood: '#7a5230',
  axeHead: '#c8ccd2',
  shade: '#1a1426',
  shadeEye: '#c9b8ff',
  skitterEye: '#ff6b6b',
  bruteEye: '#ffb347',
  fireCore: '#ffd76a',
  fireMid: '#ff8c2e',
  fireEdge: '#e5532e',
  ember: '#ffb347',
  rain: '#a8c8e8',
  hudPanel: 'rgba(32, 22, 14, 0.82)',
  hudBorder: '#d9a05b',
  hudText: '#f4e8d0',
  hudMuted: '#c9b48f',
  health: '#e5484d',
  hunger: '#f2a93b',
  night: '#0a0f24',
  star: '#dfe8ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const TITLE_FONT = 'Georgia, "Times New Roman", serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.best';

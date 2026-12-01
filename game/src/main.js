// Emberwood — the heart of the game: the loop, the keys, the clock.
//
// This file wires everything together. It owns the canvas, listens for keys
// and the mouse, steps the world forward on a fixed clock, and decides when
// night falls, when the glooms come, and when dawn burns them away. The rules
// themselves live in the other files; this one only calls them in order.

import { DAY, SCORE, nightIsRainy } from './config.js';
import { mulberry32, hashSeed } from './rng.js';
import { generateWorld } from './world.js';
import { createPlayer, updatePlayer, swingAxe, eatBerry, hurtPlayer, placeBuilding } from './player.js';
import { spawnNight, updateGlooms, dawnBurn } from './glooms.js';
import { render, isDay } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seedText = params.get('seed') || 'emberwood-1';
const shotName = params.get('shot') || null;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();

function freshState() {
  const world = generateWorld(seedText);
  const player = createPlayer(world.spawn);
  return {
    world,
    player,
    buildings: [],
    glooms: [],
    clock: { day: 1, t: 0 },
    weather: { raining: false },
    score: { nights: 0, kills: 0, gathered: 0, total: 0 },
    status: 'title',
    hint: '',
    elapsed: 0,
    nightSpawned: false,
  };
}

const state = freshState();
const rng = mulberry32(hashSeed(`${seedText}-play`));

if (shotName) {
  stageShot(state, shotName);
} else {
  state.status = 'title';
}

function recountScore() {
  state.score.total =
    state.score.nights * SCORE.perNight +
    state.score.kills * SCORE.perKill +
    state.score.gathered * SCORE.perGather;
}

// --- input ---------------------------------------------------------------

const keys = new Set();
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'axe',
};

let mouseX = 640;
let mouseY = 360;
let mouseDown = false;

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.code === 'Space') e.preventDefault();
  const mapped = KEYMAP[e.code];
  if (mapped) keys.add(mapped);
  if (e.code === 'KeyE') tryGatherOrLight();
  if (e.code === 'KeyQ') {
    if (eatBerry(state.player)) audio.eat();
  }
  if (e.code === 'KeyB') tryBuild();
  if (e.code === 'Digit1') state.player.selected = 'torch';
  if (e.code === 'Digit2') state.player.selected = 'wall';
  if (e.code === 'Digit3') state.player.selected = 'spikes';
  if (e.code === 'Digit4') state.player.selected = 'fire';
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.status === 'playing') state.status = 'paused';
    else if (state.status === 'paused') state.status = 'playing';
  }
  if (e.code === 'KeyR' && state.status === 'over') restart();
  if (e.code === 'KeyM') audio.muted = !audio.muted;
});

window.addEventListener('keyup', (e) => {
  const mapped = KEYMAP[e.code];
  if (mapped) keys.delete(mapped);
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseX = e.clientX - rect.left;
  mouseY = e.clientY - rect.top;
});

canvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  if (e.button !== 0) return;
  if (state.status === 'title') {
    state.status = 'playing';
    audio.startPad();
    return;
  }
  if (state.status === 'over') return;
  mouseDown = true;
  keys.add('axe');
});

window.addEventListener('mouseup', () => {
  mouseDown = false;
  keys.delete('axe');
});

function aimFromMouse() {
  // The mouse aims on screen; the player stands at the screen's center-ish,
  // so aim from the player's screen position toward the cursor.
  const px = 640;
  const py = 360;
  state.player.aim = Math.atan2(mouseY - py, mouseX - px);
}

function tryGatherOrLight() {
  if (state.status !== 'playing') return;
  const pit = state.world.pit;
  const d = Math.hypot(state.player.x - pit.x, state.player.y - pit.y);
  if (!pit.lit && d < 150 && state.player.wood >= 5) {
    state.player.wood -= 5;
    pit.lit = true;
    pit.fuel = 30;
    audio.startFire();
    state.hint = 'The fire is lit — its light holds the dark';
    return;
  }
  doSwing();
}

function doSwing() {
  if (state.status !== 'playing') return;
  const report = swingAxe(state.player, state.world);
  if (!report.swung) return;
  if (report.hit) {
    audio.chop();
    if (report.got) {
      audio.pickup();
      state.score.gathered += 1;
      recountScore();
      state.hint = report.got.spent
        ? `That ${report.node.kind} is spent — move on`
        : `+${report.got.amount} ${report.got.resource}`;
    }
  }
}

function tryBuild() {
  if (state.status !== 'playing') return;
  const made = placeBuilding(state.player, state.world, state.buildings, state.player.selected);
  if (made) {
    audio.build();
    if (made.kind === 'fire') audio.startFire();
    state.hint = `Raised a ${made.kind}`;
  } else {
    state.hint = 'Not enough wood and stone — or no room here';
  }
}

function restart() {
  const next = freshState();
  Object.assign(state, next);
  state.status = 'playing';
  audio.startPad();
}

// --- the clock: day into night, night into dawn ---------------------------

function stepClock(dt) {
  const before = state.clock.t;
  state.clock.t += dt;
  if (state.clock.t >= DAY.length) {
    state.clock.t -= DAY.length;
    state.clock.day += 1;
    state.nightSpawned = false;
    state.weather.raining = false;
  }
  // Nightfall: the glooms come out of the treeline.
  if (!state.nightSpawned && before < DAY.daylight && state.clock.t >= DAY.daylight) {
    state.nightSpawned = true;
    const night = state.clock.day;
    state.weather.raining = nightIsRainy(night, rng());
    if (state.weather.raining) audio.startRain();
    else audio.stopRain();
    const pack = spawnNight(night, rng);
    for (const g of pack) state.glooms.push(g);
    state.hint = `Night ${night} — ${pack.length} glooms in the dark`;
    audio.growl();
  }
  // Dawn: the sun burns every gloom where it stands, and the night counts
  // as survived whether any were left standing or the fire finished them.
  if (before >= DAY.daylight && state.clock.t < DAY.daylight) {
    const dead = dawnBurn(state.glooms);
    state.score.kills += dead.length;
    state.score.nights += 1;
    recountScore();
    audio.dawn();
    audio.stopRain();
    state.weather.raining = false;
    state.hint =
      dead.length > 0
        ? `Dawn — ${dead.length} glooms burned away. Night ${state.score.nights} survived.`
        : `Dawn — night ${state.score.nights} survived. Gather while the sun is up.`;
  }
}

// --- one step of the world -------------------------------------------------

function step(dt) {
  if (state.status !== 'playing') return;
  state.elapsed += dt;
  aimFromMouse();
  if (keys.has('axe')) doSwing();
  updatePlayer(state.player, keys, dt, state.world, isDay(state.clock.t), state.weather.raining);
  const report = updateGlooms(state.glooms, state.player, state.buildings, state.world, dt, state.world.pit.lit);
  for (const dead of report.died) {
    state.score.kills += 1;
    recountScore();
  }
  for (const hit of report.hits) {
    if (hit.target === 'player') {
      if (hurtPlayer(state.player, hit.damage)) {
        audio.hurt();
        audio.growl();
      }
    }
  }
  for (const broken of report.broke) {
    state.hint = `A ${broken.kind} broke!`;
  }
  if (state.player.dead) {
    state.status = 'over';
    audio.stopFire();
    audio.stopRain();
    return;
  }
  stepClock(dt);
  if (state.world.pit.lit) audio.startFire();
  else audio.stopFire();
}

// --- the loop ---------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  render(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for tests and screenshots: read the state, or jump the
// clock forward. It changes nothing about how the game plays.
window.__emberwood = {
  state,
  advance(seconds) {
    for (let i = 0; i < Math.ceil(seconds * 60); i++) step(1 / 60);
  },
  restart,
};

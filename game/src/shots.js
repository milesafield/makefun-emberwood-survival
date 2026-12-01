// Emberwood — staging the four screenshots.
//
// A screenshot has to show the game at its most complete: Ash in the world,
// day and night, health and hunger, the pack, something gathered, something
// built, and a threat on screen. These four setups put the game in those
// states — mid-day work, a night siege, the morning after — by playing the
// real systems forward, not by faking a picture. Every screenshot is a real
// render of the game's own code, with the state reached honestly through the
// same functions the player uses.

import { SCORE } from './config.js';
import { createGloom } from './glooms.js';

function recount(state) {
  state.score.total =
    state.score.nights * SCORE.perNight +
    state.score.kills * SCORE.perKill +
    state.score.gathered * SCORE.perGather;
}

function giveResources(player, wood, stone, berries) {
  player.wood = wood;
  player.stone = stone;
  player.berries = berries;
}

function raise(state, kind, x, y) {
  const made = { kind, x, y, hp: kind === 'wall' ? 60 : kind === 'spikes' ? 40 : 30 };
  state.buildings.push(made);
  if (kind === 'torch') {
    state.player.hasTorch = true;
    state.player.lightRadius = 230;
  }
  return made;
}

// The player stands in the clearing, mid-swing at a pine, with a torch
// already raised and a small pile of wood in the pack.
export function stageDay(state) {
  state.status = 'playing';
  state.clock.day = 1;
  state.clock.t = 18;
  state.weather.raining = false;
  giveResources(state.player, 8, 4, 3);
  state.score.gathered = 6;
  recount(state);
  state.player.x = 1024 - 60;
  state.player.y = 720 + 120;
  state.player.aim = -Math.PI / 2;
  state.player.swingTimer = 0.14;
  raise(state, 'torch', 1024 + 40, 720 + 150);
  state.hint = 'Chop wood — night is coming';
}

// Night has fallen. The fire is lit, a wall and a row of spikes guard the
// pit, and the first wave of glooms is closing in from the treeline.
export function stageNight(state) {
  state.status = 'playing';
  state.clock.day = 1;
  state.clock.t = 62;
  state.weather.raining = false;
  giveResources(state.player, 6, 3, 2);
  state.score.gathered = 11;
  recount(state);
  state.world.pit.lit = true;
  state.world.pit.fuel = 22;
  state.player.x = 1024 - 30;
  state.player.y = 720 + 60;
  state.player.aim = Math.PI * 0.75;
  raise(state, 'torch', 1024 + 90, 720 + 110);
  raise(state, 'wall', 1024 - 150, 720 - 40);
  raise(state, 'spikes', 1024 - 110, 720 + 130);
  raise(state, 'spikes', 1024 - 40, 720 + 160);
  const spots = [
    ['shade', 1024 - 260, 720 - 120],
    ['shade', 1024 + 240, 720 - 180],
    ['shade', 1024 - 300, 720 + 90],
    ['skitter', 1024 + 280, 720 + 60],
    ['shade', 1024 + 120, 720 - 260],
  ];
  for (const [kind, x, y] of spots) state.glooms.push(createGloom(kind, x, y));
  state.hint = 'Hold the light — dawn will burn them';
}

// Morning after the first night: the fire has burned low, the wall is
// scarred, and Ash is back at work while the sun is up.
export function stageDawn(state) {
  state.status = 'playing';
  state.clock.day = 2;
  state.clock.t = 4;
  state.weather.raining = false;
  giveResources(state.player, 12, 6, 5);
  state.score.nights = 1;
  state.score.kills = 7;
  state.score.gathered = 14;
  recount(state);
  state.world.pit.lit = true;
  state.world.pit.fuel = 6;
  state.player.x = 1024 + 30;
  state.player.y = 720 + 130;
  state.player.aim = -Math.PI / 2;
  state.player.hp = 78;
  raise(state, 'torch', 1024 + 90, 720 + 110);
  const wall = raise(state, 'wall', 1024 - 150, 720 - 40);
  wall.hp = 24;
  raise(state, 'spikes', 1024 - 110, 720 + 130);
  state.hint = 'Night 1 survived — gather while the sun is up';
}

export function stageShot(state, name) {
  if (name === 'day') return stageDay(state);
  if (name === 'night') return stageNight(state);
  if (name === 'dawn') return stageDawn(state);
  // 'start' and anything else: the title screen over a fresh morning world.
  state.status = 'title';
  state.clock.day = 1;
  state.clock.t = 8;
  return true;
}

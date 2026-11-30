// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over. Build selection (keys
// 1-4) and the ghost preview live here; the world only sees the resulting place command.
//
// ?seed=N fixes the world. ?shot=start|gather|night|dawn (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_DAWN, EVENT_EAT, EVENT_FIRE, EVENT_GATHER, EVENT_HIT, EVENT_KILL, EVENT_NIGHT, EVENT_OVER, EVENT_WALL } from './world.js';
import { canAfford, canPlace, nearFire } from './craft.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { selectedBuild: null, mouseWorld: null, canAfford: () => true, canPlaceHere: true, hint: '' }, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toWorld(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selectedBuild = null;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    selectedBuild = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone, light the campfire before nightfall.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.over();
    audio.crackleStop();
    audio.rainStop();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`The forest claims you. You survived ${world.state.night} nights. Score ${world.state.score}. Best ${best}.`);
  }

  function hintFor() {
    const state = world.state;
    const fire = nearFire(state);
    if (fire !== null && !fire.lit && state.inv.wood >= 3) return 'E — Light the campfire (3 wood)';
    if (fire !== null && !fire.lit) return 'Gather 3 wood, then light the campfire (E)';
    if (fire !== null && fire.lit) return 'E — Add wood to the fire';
    if (selectedBuild !== null) return 'Click to place — Esc to cancel';
    if (state.inv.berry > 0 && state.player.hunger < 55) return 'Q — Eat a berry';
    if (state.phase === 'night') return 'Stay in the firelight — the Glooms will not cross it';
    if (state.phase === 'dusk') return 'Night is coming — get to the fire!';
    return 'Chop trees, mine stone, pick berries — 1-4 to build';
  }

  function handleEvents(events) {
    if (events & EVENT_HIT) {
      audio.hurt();
      announce('Hit! Get to the firelight.');
    }
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_KILL) audio.die();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_BUILD) audio.craft();
    if (events & EVENT_FIRE) audio.ignite();
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_NIGHT) audio.dusk();
    if (events & EVENT_WALL) audio.hit();
    if (events & EVENT_OVER) endGame();
  }

  function step(actions) {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { moveX: 0, moveY: 0, aimX: 0, aimY: 0, swing: false, interact: false, eat: false, place: false, placeX: 0, placeY: 0, selectedBuild: null }, true);
      return;
    }
    const frame = input.takeFrame();
    const move = input.move();
    const aim = input.aim(state.player);
    // Blueprint keys toggle the selection; Escape (pause) also clears it.
    if (frame.build !== null) {
      selectedBuild = selectedBuild === frame.build ? null : frame.build;
    }
    // A click with a blueprint selected places it; otherwise it swings the axe. Space (the
    // confirm action) swings during play and starts or restarts on the other screens.
    let swing = frame.swing;
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_PLAY) swing = true;
    }
    const worldInput = {
      moveX: move.x,
      moveY: move.y,
      aimX: aim.x,
      aimY: aim.y,
      swing: false,
      interact: frame.interact,
      eat: frame.eat,
      place: false,
      placeX: aim.x,
      placeY: aim.y,
      selectedBuild,
    };
    if (selectedBuild !== null && swing) {
      worldInput.place = true;
    } else if (swing) {
      worldInput.swing = true;
      audio.chop();
    }
    const events = world.step(STEP, worldInput, false);
    handleEvents(events);
    // The fire crackles while any campfire burns; rain patters while a night rains.
    const anyLit = state.fires.some((f) => f.lit);
    if (anyLit) audio.crackleStart();
    else audio.crackleStop();
    if (state.rain > 0) audio.rainStart();
    else audio.rainStop();
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      // Escape first clears a selected blueprint; a second press pauses.
      if (selectedBuild !== null) {
        selectedBuild = null;
        return;
      }
      screen = SCREEN_PAUSED;
      audio.crackleStop();
      audio.rainStop();
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const state = world.state;
    const mouse = selectedBuild !== null ? input.aim(state.player) : null;
    renderer.draw(state, screen, {
      selectedBuild,
      mouseWorld: mouse,
      canAfford: (key) => canAfford(state.inv, key),
      canPlaceHere: mouse !== null && selectedBuild !== null ? canPlace(state, selectedBuild, mouse.x, mouse.y) : false,
      hint: screen === SCREEN_PLAY ? hintFor() : '',
    }, best);
  }

  // Leaving the tab pauses a running game rather than letting glooms hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.crackleStop();
      audio.rainStop();
      announce('Paused.');
    }
  });

  announce('Emberwood. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

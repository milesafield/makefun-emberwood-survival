// Keyboard and pointer input. Held keys give a movement vector and an aim point; one-shot
// presses (swing, interact, eat, place, blueprint keys) are queued as flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice. The mouse aim
// is converted to world coordinates through the toWorld function the boot passes in.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const INTERACT = new Set(['KeyE']);
const EAT = new Set(['KeyQ']);
const PAUSE = new Set(['KeyP']);
const BUILD_KEYS = { Digit1: 'campfire', Digit2: 'torch', Digit3: 'wall', Digit4: 'spikes' };

export function createInput(canvas, toWorld) {
  const held = new Set();
  let actions = 0;
  let swingPressed = false;
  let interactPressed = false;
  let eatPressed = false;
  let placePressed = false;
  let buildPressed = null;
  let mouseX = 0;
  let mouseY = 0;
  let mouseIn = false;

  function trackMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseIn = true;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
      return;
    }
    if (INTERACT.has(event.code)) {
      if (!event.repeat) interactPressed = true;
      return;
    }
    if (EAT.has(event.code)) {
      if (!event.repeat) eatPressed = true;
      return;
    }
    if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
      return;
    }
    if (BUILD_KEYS[event.code] !== undefined) {
      if (!event.repeat) buildPressed = BUILD_KEYS[event.code];
      return;
    }
    if (event.code === 'Escape' && !event.repeat) actions |= ACTION_PAUSE;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('pointermove', trackMouse);
  canvas.addEventListener('pointerdown', (event) => {
    trackMouse(event);
    if (event.button === 0) swingPressed = true;
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    /** The movement vector for this frame, normalised, from the held keys. */
    move() {
      let x = 0;
      let y = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) x -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) x += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) y -= 1;
      if (held.has('ArrowDown') || held.has('KeyS')) y += 1;
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.hypot(x, y);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    /** The mouse aim in world coordinates (just ahead of the player when the mouse never moved). */
    aim(player) {
      if (!mouseIn) return { x: player.x + 40, y: player.y };
      return toWorld(mouseX, mouseY);
    },
    /** The one-shot presses since the last call, cleared as they are taken. */
    takeFrame() {
      const frame = {
        swing: swingPressed,
        interact: interactPressed,
        eat: eatPressed,
        place: placePressed,
        build: buildPressed,
      };
      swingPressed = false;
      interactPressed = false;
      eatPressed = false;
      placePressed = false;
      buildPressed = null;
      return frame;
    },
    /** The one-shot actions (start, restart, pause) since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

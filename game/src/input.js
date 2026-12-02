// APEX RUSH — keyboard and mouse input. Arrows or WASD drive, R restarts,
// P pauses, M mutes. The page also listens for a click or Enter to leave
// the title screen, so the game is playable with keyboard and mouse.

export function makeInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    enter: false,
    restart: false,
    pause: false,
    mute: false,
    clicked: false,
    clickX: 0,
    clickY: 0,
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Enter: 'enter',
  NumpadEnter: 'enter',
  KeyR: 'restart',
  KeyP: 'pause',
  KeyM: 'mute',
};

/** Attach listeners; returns a detach function for tests. */
export function attachInput(input, target) {
  const down = (event) => {
    const field = KEYMAP[event.code];
    if (!field) return;
    event.preventDefault();
    if (field === 'enter' || field === 'restart' || field === 'pause' || field === 'mute') {
      if (!event.repeat) input[field] = true;
    } else {
      input[field] = true;
    }
  };
  const up = (event) => {
    const field = KEYMAP[event.code];
    if (!field) return;
    if (field !== 'enter' && field !== 'restart' && field !== 'pause' && field !== 'mute') {
      input[field] = false;
    }
  };
  const click = (event) => {
    input.clicked = true;
    input.clickX = event.clientX;
    input.clickY = event.clientY;
  };
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('mousedown', click);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('mousedown', click);
  };
}

/** Steering + pedals from the held keys, as { throttle, brake, steer }. */
export function playerDrive(input) {
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer,
  };
}

/** True once when a one-shot key was pressed; clears the flag. */
export function consume(input, field) {
  if (!input[field]) return false;
  input[field] = false;
  return true;
}

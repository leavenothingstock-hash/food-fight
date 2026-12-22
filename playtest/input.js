/* Combine keyboard, touch and standard gamepads for the arcade prototype. */
function createFightInput({ onStart, onPause, onBlur, onReset, onUnplug }) {
  const keyboard = [
    ['KeyA', 'KeyD', 'KeyW', 'KeyF', 'KeyG', 'KeyH', 'KeyR', 'KeyS', 'KeyT'],
    ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'ArrowDown', 'KeyI'],
  ];
  const boundKeys = new Set(keyboard.flat());
  const gamepadButtons = [14, 15, 0, 2, 3, 1, 4, 13, 5];
  const keys = new Set();
  const touches = new Map();
  // A fast jump or attack can begin and end between two simulation steps.
  // Latch just that press. Motion and block always follow the live hold.
  const taps = [new Set(), new Set()];
  function padDown(pad) {
    return !!pad?.buttons[13]?.pressed || pad?.axes[1] > .5;
  }
  const tapActions = [2, 3, 4, 5, 8];
  function tap(player, action, down = false) {
    if (!tapActions.includes(action)) return;
    taps[player].add(action);
    // A thumb or key may release Down and its attack in the same frame.
    // Retain Down for a low strike or signature move, never by itself.
    if (action >= 3 && action <= 5 && (down || keys.has(keyboard[player][7]) ||
        (player === 0 && [...touches.values()].some(({ button }) => button?.dataset.action === '7')))) {
      taps[player].add(7);
    }
  }
  function clearTaps() { taps.forEach((set) => set.clear()); }
  const slots = [null, null];
  const padPresses = [0, 0];
  // Controllers that have done something this match.
  const used = [false, false];
  let menuDown = false, resetDown = false;

  const directions = new Set(['0', '1', '7']);
  const touchButtons = document.querySelectorAll('.touch-pad [data-action]');
  function showHeld() {
    for (const button of touchButtons) {
      const held = [...touches.values()].some((touch) => touch.button === button ||
        (touch.jumping && button.dataset.action === '2'));
      button.classList[held ? 'add' : 'remove']('held');
    }
  }
  function releaseTouch(pointerId) {
    if (touches.delete(pointerId)) showHeld();
  }

  // Slide between the arrows and Crouch, or up onto Jump to leap that way.
  // Hit-test only the movement pad so the other thumb can keep attacking.
  function slide(event) {
    const touch = touches.get(event.pointerId);
    if (!touch) return;
    const next = document.elementFromPoint(event.clientX, event.clientY);
    const action = next?.dataset?.action;
    if (action !== '2') touch.jumping = false;
    if (action === '2' && !touch.jumping) {
      // Wait for a deliberate reach, not a thumb drifting over the edge.
      const { left, right, top, bottom } = next.getBoundingClientRect();
      if (Math.min(event.clientX - left, right - event.clientX, event.clientY - top, bottom - event.clientY) < 8) return;
      // A thumb clips the next button on its way up. Keep the arrow it held.
      if (event.timeStamp - touch.since < 100) touch.button = touch.settled;
      if (touch.button?.dataset.action === '7') touch.button = null;
      touch.jumping = true;
      tap(0, 2);
    } else if (directions.has(action) && next !== touch.button) {
      if (event.timeStamp - touch.since >= 100) touch.settled = touch.button;
      touch.since = event.timeStamp;
      touch.button = next;
    }
    showHeld();
  }

  for (const button of touchButtons) {
    const jump = button.dataset.action === '2';
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || button.getAttribute('aria-disabled') === 'true') return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      tap(0, Number(button.dataset.action));
      const held = jump ? null : button;
      touches.set(event.pointerId, { button: held, settled: held, since: event.timeStamp, jumping: jump });
      showHeld();
    });
    // Pointer capture keeps the release reliable.
    if (jump || directions.has(button.dataset.action)) button.addEventListener('pointermove', slide);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => releaseTouch(event.pointerId));
    }
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  function clearHeld() {
    keys.clear();
    clearTaps();
    touches.clear();
    showHeld();
  }
  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target?.tagName === 'SELECT') return;
    if (event.code === 'Enter' && !['BUTTON', 'A', 'SUMMARY'].includes(event.target?.tagName)) {
      event.preventDefault();
      if (!event.repeat) onStart();
      return;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) onPause();
      return;
    }
    if (!boundKeys.has(event.code)) return;
    event.preventDefault();
    if (!event.repeat) keyboard.forEach((codes, slot) => tap(slot, codes.indexOf(event.code)));
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  function suspend() {
    clearHeld();
    onBlur();
  }
  window.addEventListener('blur', suspend);
  window.addEventListener('orientationchange', clearHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
  });

  function poll(singlePlayer) {
    let connected = [];
    try {
      connected = Array.from(navigator.getGamepads?.() ?? [])
        .filter((pad) => pad?.connected && pad.mapping === 'standard');
    } catch {
      // The Gamepad API is unavailable in some embedded browsers.
    }
    let unplugged = false;
    for (let i = 0; i < slots.length; i++) {
      const pad = connected.find((next) => next.index === slots[i]?.index) ?? null;
      // An idle controller can go to sleep without stopping a keyboard player.
      if (slots[i] && !pad && used[i]) {
        unplugged = true;
        used[i] = false;
      }
      slots[i] = pad;
    }
    for (const pad of connected) {
      const next = slots.indexOf(null);
      if (next < 0) break;
      if (!slots.some((assigned) => assigned?.index === pad.index)) slots[next] = pad;
    }
    // A fast display can sample a gamepad more than once per combat step.
    // Remember newly pressed jump and attack buttons just like keyboard taps.
    for (let slot = 0; slot < slots.length; slot++) {
      let down = 0;
      for (const action of tapActions) {
        if (!slots[slot]?.buttons[gamepadButtons[action]]?.pressed) continue;
        const bit = 1 << action;
        down |= bit;
        used[slot] = true;
        if (!(padPresses[slot] & bit)) tap(singlePlayer ? 0 : slot, action, padDown(slots[slot]));
      }
      padPresses[slot] = down;
    }
    if (unplugged) onUnplug?.();
    const reset = slots.some((pad) => pad?.buttons[8]?.pressed);
    if (reset && !resetDown) onReset?.();
    resetDown = reset;
    const pressed = slots.some((pad) => pad?.buttons[9]?.pressed);
    const newPress = pressed && !menuDown;
    menuDown = pressed;
    return newPress;
  }

  function read(player, singlePlayer) {
    const actions = keyboard[player].map((code) => Number(keys.has(code)));
    // The Ultimate spends power only on a fresh press. A button held
    // through a reset, pause or round break must never spend it again.
    const ultimate = Number(taps[player].has(8));
    for (const index of taps[player]) actions[index] = 1;
    taps[player].clear();
    if (player === 0) {
      for (const { button, jumping } of touches.values()) {
        if (button) actions[Number(button.dataset.action)] = 1;
        if (jumping) actions[2] = 1;
      }
    }
    const pads = singlePlayer ? slots : [slots[player]];
    for (const pad of pads) {
      if (!pad) continue;
      if (padDown(pad)) actions[7] = 1;
      const axis = pad.axes[0] || 0;
      const stick = Math.sign(axis) * Math.max(0, (Math.abs(axis) - 0.24) / 0.76);
      if (stick || pad.buttons.some((button) => button.pressed)) used[slots.indexOf(pad)] = true;
      actions[0] = Math.max(actions[0], -stick);
      actions[1] = Math.max(actions[1], stick);
      gamepadButtons.forEach((button, i) => {
        if (pad.buttons[button]?.pressed) actions[i] = 1;
      });
    }
    actions[8] = ultimate;
    return actions;
  }

  return {
    poll, read, clearHeld, clearTaps,
    // Has anybody pressed Jump or an attack since the last time of asking?
    pressed() {
      const any = taps.some((set) => set.size > 0);
      clearTaps();
      return any;
    },
    // A controller matters to the next match only once somebody uses it.
    newMatch() {
      clearHeld();
      used.fill(false);
    },
    controllers: () => slots.filter(Boolean).length,
  };
}

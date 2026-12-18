/* Combine keyboard, touch and standard gamepads for the arcade prototype. */
function createFightInput() {
  const keyboard = [
    ['KeyA', 'KeyD', 'KeyW', 'KeyF', 'KeyG', 'KeyH', 'KeyR'],
    ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyJ', 'KeyK', 'KeyL', 'KeyU'],
  ];
  const boundKeys = new Set(keyboard.flat());
  const gamepadButtons = [14, 15, 0, 2, 3, 1, 4];
  const keys = new Set();
  const touches = new Map();
  const slots = [null, null];
  let menuDown = false;

  function releaseTouch(pointerId) {
    const button = touches.get(pointerId);
    if (!button) return;
    touches.delete(pointerId);
    if (![...touches.values()].includes(button)) button.classList.remove('held');
  }

  for (const button of document.querySelectorAll('.touch-pad [data-action]')) {
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touches.set(event.pointerId, button);
      button.classList.add('held');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => releaseTouch(event.pointerId));
    }
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  function clearHeld() {
    keys.clear();
    for (const id of touches.keys()) releaseTouch(id);
  }
  window.addEventListener('keydown', (event) => {
    if (!boundKeys.has(event.code) || event.target?.tagName === 'SELECT') return;
    event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', clearHeld);
  window.addEventListener('orientationchange', clearHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeld();
  });

  function poll() {
    let connected = [];
    try {
      connected = Array.from(navigator.getGamepads?.() ?? [])
        .filter((pad) => pad?.connected && pad.mapping === 'standard');
    } catch {
      // The Gamepad API is unavailable in some embedded browsers.
    }
    for (let i = 0; i < slots.length; i++) {
      slots[i] = connected.find((pad) => pad.index === slots[i]?.index) ?? null;
    }
    for (const pad of connected) {
      const next = slots.indexOf(null);
      if (next < 0) break;
      if (!slots.some((assigned) => assigned?.index === pad.index)) slots[next] = pad;
    }
    const pressed = slots.some((pad) => pad?.buttons[9]?.pressed);
    const newPress = pressed && !menuDown;
    menuDown = pressed;
    return newPress;
  }

  function read(player, singlePlayer) {
    const actions = keyboard[player].map((code) => Number(keys.has(code)));
    if (player === 0) {
      for (const button of touches.values()) actions[Number(button.dataset.action)] = 1;
    }
    const pads = singlePlayer ? slots : [slots[player]];
    for (const pad of pads) {
      if (!pad) continue;
      const axis = pad.axes[0] || 0;
      const stick = Math.sign(axis) * Math.max(0, (Math.abs(axis) - 0.24) / 0.76);
      actions[0] = Math.max(actions[0], -stick);
      actions[1] = Math.max(actions[1], stick);
      gamepadButtons.forEach((button, i) => {
        if (pad.buttons[button]?.pressed) actions[i] = 1;
      });
    }
    return actions;
  }

  return { poll, read };
}

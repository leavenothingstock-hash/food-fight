/* Default and user-configurable control bindings.
   Keyboard bindings use KeyboardEvent.code (layout independent). Gamepad bindings use the
   W3C "standard" mapping, which Xbox, PlayStation (DualShock/DualSense) and most USB or
   Bluetooth pads report: 0=A/Cross 1=B/Circle 2=X/Square 3=Y/Triangle 4=LB/L1 5=RB/R1
   6=LT/L2 7=RT/R2 8=Back 9=Start 12-15=D-pad. */
export const ACTIONS = ['up', 'down', 'left', 'right', 'light', 'heavy', 'special', 'block', 'super', 'throw'];
export const ACTION_LABELS = {
  up: 'Jump', down: 'Crouch', left: 'Left', right: 'Right', light: 'Light attack', heavy: 'Heavy attack',
  special: 'Special', block: 'Block', super: 'Super / Finisher', throw: 'Throw',
};

export const DEFAULT_BINDINGS = {
  kbA: {
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    light: ['KeyJ'], heavy: ['KeyK'], special: ['KeyL'], block: ['KeyU'], super: ['KeyI'], throw: ['KeyO'],
  },
  kbB: {
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    light: ['Comma'], heavy: ['Period'], special: ['Slash'], block: ['ShiftRight'], super: ['Enter'], throw: ['Quote'],
  },
  pad: {
    up: [12], down: [13], left: [14], right: [15],
    light: [2], heavy: [3], special: [1], block: [0, 6], super: [5, 7], throw: [4],
  },
};

const KEY = 'ff.bindings.v1';
export function loadBindings() {
  const b = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved) for (const dev of Object.keys(b)) if (saved[dev]) for (const a of ACTIONS) if (Array.isArray(saved[dev][a]) && saved[dev][a].length) b[dev][a] = saved[dev][a];
  } catch (e) { /* storage unavailable: defaults */ }
  return b;
}
export function saveBindings(b) { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) { /* ignore */ } }

const KEY_NAMES = { ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192', Comma: ',', Period: '.', Slash: '/',
  Quote: "'", ShiftRight: 'R-Shift', ShiftLeft: 'L-Shift', Space: 'Space', Enter: 'Enter', Escape: 'Esc', Semicolon: ';', Backslash: '\\' };
export function keyLabel(code) {
  if (!code) return '-';
  return KEY_NAMES[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}
const PAD_NAMES = { 0: 'A / Cross', 1: 'B / Circle', 2: 'X / Square', 3: 'Y / Triangle', 4: 'LB / L1', 5: 'RB / R1', 6: 'LT / L2', 7: 'RT / R2', 8: 'Back', 9: 'Start', 12: 'D-Up', 13: 'D-Down', 14: 'D-Left', 15: 'D-Right' };
export function padLabel(i) { return PAD_NAMES[i] ?? 'Button ' + i; }

/* Input manager: keyboard, Gamepad API and optional touch controls, all reduced to the
   simulation's button bitmask (see sim/constants.js BTN). The simulation never sees devices.
   - read(slot): bitmask for player slot 0 or 1 this frame.
   - menu(): edge-triggered menu intents for any device.
   Controller assignment: connected pads are assigned in connection order. Slot 0 gets pad 0
   (or the keyboard), slot 1 gets pad 1 (or keyboard scheme B). In single player the first
   pad and BOTH keyboard schemes drive slot 0.                                              */
import { BTN } from '../sim/constants.js';
import { ACTIONS, DEFAULT_BINDINGS, loadBindings, saveBindings } from './bindings.js';

const ACTION_BIT = {
  up: BTN.UP, down: BTN.DOWN, left: BTN.LEFT, right: BTN.RIGHT, light: BTN.LIGHT, heavy: BTN.HEAVY,
  special: BTN.SPECIAL, block: BTN.BLOCK, super: BTN.SUPER, throw: BTN.THROW,
};
const DEAD = 0.5;

export class InputManager {
  constructor(win = window) {
    this.win = win;
    this.keys = new Set();
    this.bindings = loadBindings();
    this.singlePlayer = false;
    this.touchMask = 0;
    this.touchActive = false;
    this.prevMenu = new Set();
    this.menuKeysPressed = new Set(); this.taps = new Set();
    this.capture = null;
    this.onPad = null;          // callback(text) for connect/disconnect toasts
    this.padOrder = [];         // gamepad indices in connection order
    this._lastPadBtn = new Map();
    this._bind();
  }

  _bind() {
    const w = this.win;
    w.addEventListener('keydown', (e) => {
      if (this.capture && this.capture.type === 'key') {
        e.preventDefault();
        const cb = this.capture; this.capture = null; cb.fn(e.code); return;
      }
      this.keys.add(e.code);
      if (!e.repeat) this.menuKeysPressed.add(e.code);
      if (this._isGameKey(e.code)) e.preventDefault();
    });
    w.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    w.addEventListener('blur', () => { this.keys.clear(); this.touchMask = 0; });
    w.addEventListener('gamepadconnected', (e) => {
      if (!this.padOrder.includes(e.gamepad.index)) this.padOrder.push(e.gamepad.index);
      if (this.onPad) this.onPad(`Controller connected: ${e.gamepad.id.split('(')[0].trim().slice(0, 40)}`);
    });
    w.addEventListener('gamepaddisconnected', (e) => {
      this.padOrder = this.padOrder.filter(i => i !== e.gamepad.index);
      if (this.onPad) this.onPad('Controller disconnected');
    });
  }
  _isGameKey(code) {
    if (/^(Arrow|Space|Tab)/.test(code)) return true;
    for (const dev of ['kbA', 'kbB']) for (const a of ACTIONS) if (this.bindings[dev][a].includes(code)) return true;
    return false;
  }

  pads() {
    const list = (navigator.getGamepads ? navigator.getGamepads() : []) || [];
    for (const g of list) if (g && g.connected && !this.padOrder.includes(g.index)) this.padOrder.push(g.index);
    this.padOrder = this.padOrder.filter(i => list[i] && list[i].connected);
    return this.padOrder.map(i => list[i]);
  }

  padMask(g) {
    if (!g) return 0;
    const b = this.bindings.pad;
    const btn = (i) => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.6));
    let mask = 0;
    for (const a of ACTIONS) if (b[a].some(btn)) mask |= ACTION_BIT[a];
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
    if (ax < -DEAD) mask |= BTN.LEFT; if (ax > DEAD) mask |= BTN.RIGHT;
    if (ay < -DEAD) mask |= BTN.UP; if (ay > DEAD) mask |= BTN.DOWN;
    return mask;
  }
  keyMask(scheme) {
    let mask = 0;
    const b = this.bindings[scheme];
    for (const a of ACTIONS) if (b[a].some(c => this.keys.has(c))) mask |= ACTION_BIT[a];
    return mask;
  }

  // Which devices feed a slot right now.
  read(slot) {
    const pads = this.pads();
    let mask = 0;
    if (this.singlePlayer) {
      if (slot !== 0) return 0;
      mask = this.keyMask('kbA') | this.keyMask('kbB') | this.touchMask;
      for (const g of pads) mask |= this.padMask(g);
      return this.clean(mask);
    }
    if (slot === 0) {
      mask = this.keyMask('kbA') | this.touchMask;
      if (pads[0]) mask |= this.padMask(pads[0]);
      if (!pads[0]) mask |= 0;
    } else {
      mask = this.keyMask('kbB');
      if (pads[1]) mask |= this.padMask(pads[1]);
      else if (pads[0] && pads.length === 1) mask |= 0; // one pad: P1 only
    }
    return this.clean(mask);
  }
  clean(mask) {
    if ((mask & BTN.LEFT) && (mask & BTN.RIGHT)) mask &= ~(BTN.LEFT | BTN.RIGHT);
    if ((mask & BTN.UP) && (mask & BTN.DOWN)) mask &= ~BTN.UP;
    return mask;
  }
  padCount() { return this.pads().length; }

  // Menu navigation (any keyboard layout, any pad). Returns a Set of intents pressed this frame.
  menu() {
    const now = new Set();
    const k = this.keys;
    const any = (...codes) => codes.some(c => k.has(c));
    if (any('ArrowUp', 'KeyW')) now.add('up');
    if (any('ArrowDown', 'KeyS')) now.add('down');
    if (any('ArrowLeft', 'KeyA')) now.add('left');
    if (any('ArrowRight', 'KeyD')) now.add('right');
    if (any('Enter', 'Space', 'KeyJ')) now.add('confirm');
    if (any('Escape', 'Backspace', 'KeyK')) now.add('back');
    if (any('KeyP')) now.add('pause');
    for (const g of this.pads()) {
      const b = (i) => g.buttons[i] && g.buttons[i].pressed;
      if (b(12) || g.axes[1] < -DEAD) now.add('up');
      if (b(13) || g.axes[1] > DEAD) now.add('down');
      if (b(14) || g.axes[0] < -DEAD) now.add('left');
      if (b(15) || g.axes[0] > DEAD) now.add('right');
      if (b(0)) now.add('confirm');
      if (b(1)) now.add('back');
      if (b(9)) { now.add('pause'); now.add('confirm'); }
      if (b(8)) now.add('back');
    }
    const edges = new Set();
    for (const i of now) if (!this.prevMenu.has(i)) edges.add(i);
    // taps shorter than one frame never show up in `keys`; menuKeysPressed records them
    const MAP = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], confirm: ['Enter', 'Space', 'KeyJ'], back: ['Escape', 'Backspace', 'KeyK'], pause: ['KeyP'] };
    for (const [intent, codes] of Object.entries(MAP)) if (codes.some(c => this.menuKeysPressed.has(c))) edges.add(intent);
    this.taps = new Set(this.menuKeysPressed); this.menuKeysPressed.clear();
    this.prevMenu = now;
    return edges;
  }
  // Menu intents tied to one pad or the keyboard, for two-cursor screens.
  menuForSlot(slot) {
    const pads = this.pads();
    const out = new Set();
    const g = pads[slot];
    const k = this.keys;
    const kb = slot === 0 ? { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', confirm: 'KeyJ', back: 'KeyK' }
      : { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', confirm: 'Comma', back: 'Period' };
    for (const [i, c] of Object.entries(kb)) if (k.has(c)) out.add(i);
    if (g) {
      const b = (n) => g.buttons[n] && g.buttons[n].pressed;
      if (b(12) || g.axes[1] < -DEAD) out.add('up'); if (b(13) || g.axes[1] > DEAD) out.add('down');
      if (b(14) || g.axes[0] < -DEAD) out.add('left'); if (b(15) || g.axes[0] > DEAD) out.add('right');
      if (b(0)) out.add('confirm'); if (b(1)) out.add('back');
    }
    const prev = this._prevSlot?.[slot] || new Set();
    this._prevSlot = this._prevSlot || {};
    this._prevSlot[slot] = out;
    const edges = new Set(); for (const i of out) if (!prev.has(i)) edges.add(i);
    for (const [i, c] of Object.entries(kb)) if (this.taps && this.taps.has(c)) edges.add(i);
    return edges;
  }

  // ---- rebinding
  captureKey(fn) { this.capture = { type: 'key', fn }; }
  captureButton(fn) { this.capture = { type: 'pad', fn, base: this._snapshotPadButtons() }; }
  cancelCapture() { this.capture = null; }
  _snapshotPadButtons() {
    const s = new Set();
    this.pads().forEach((g, pi) => g.buttons.forEach((b, i) => { if (b.pressed) s.add(pi + ':' + i); }));
    return s;
  }
  // call every frame while a pad capture is active
  pollCapture() {
    const c = this.capture;
    if (!c || c.type !== 'pad') return;
    this.pads().forEach((g, pi) => g.buttons.forEach((b, i) => {
      if (b.pressed && !c.base.has(pi + ':' + i)) { this.capture = null; c.fn(i); }
    }));
    const now = this._snapshotPadButtons(); // buttons released become capturable again
    for (const x of [...c.base]) if (!now.has(x)) c.base.delete(x);
  }
  rebind(device, action, code) {
    const list = this.bindings[device][action];
    list[0] = code;
    saveBindings(this.bindings);
  }
  resetBindings() { this.bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS)); saveBindings(this.bindings); }
  save() { saveBindings(this.bindings); }

  // ---- touch overlay
  setTouch(bit, down) { if (down) this.touchMask |= bit; else this.touchMask &= ~bit; }
}
export { ACTION_BIT };

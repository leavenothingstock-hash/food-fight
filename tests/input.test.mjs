import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN } from '../web/src/sim/constants.js';

// minimal fake window + gamepad API so the real InputManager runs under Node
const listeners = {};
const fakeWin = { addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); } };
let pads = [];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
const { InputManager } = await import('../web/src/input/input.js');
const fire = (t, e) => (listeners[t] || []).forEach(fn => fn({ preventDefault() {}, repeat: false, ...e }));
const key = (code, down) => fire(down ? 'keydown' : 'keyup', { code });
const pad = (index, pressed = [], axes = [0, 0]) => ({ index, id: 'Test Pad (Vendor: 0)', connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });

const im = new InputManager(fakeWin);

test('player 1 keyboard maps to the button bitmask', () => {
  key('KeyD', true); key('KeyJ', true);
  assert.equal(im.read(0), BTN.RIGHT | BTN.LIGHT);
  key('KeyD', false); key('KeyJ', false);
  assert.equal(im.read(0), 0);
});
test('player 2 keyboard is independent of player 1', () => {
  key('ArrowLeft', true);
  assert.equal(im.read(1), BTN.LEFT); assert.equal(im.read(0), 0);
  key('ArrowLeft', false);
});
test('opposite directions cancel', () => {
  key('KeyA', true); key('KeyD', true);
  assert.equal(im.read(0) & (BTN.LEFT | BTN.RIGHT), 0);
  key('KeyA', false); key('KeyD', false);
});
test('single player merges both keyboard layouts', () => {
  im.singlePlayer = true; key('ArrowRight', true); key('KeyJ', true);
  assert.equal(im.read(0), BTN.RIGHT | BTN.LIGHT); assert.equal(im.read(1), 0);
  key('ArrowRight', false); key('KeyJ', false); im.singlePlayer = false;
});
test('two gamepads drive two players, stick and d-pad both work', () => {
  pads = [pad(0, [2], [0, 0]), pad(1, [14], [0, 0])];
  im.padOrder = [];
  assert.ok(im.read(0) & BTN.LIGHT, 'pad 0 button 2 = light');
  assert.ok(im.read(1) & BTN.LEFT, 'pad 1 dpad left');
  pads = [pad(0, [], [0.9, 0]), null];
  im.padOrder = [];
  assert.ok(im.read(0) & BTN.RIGHT, 'stick right');
  pads = []; im.padOrder = [];
});
test('rebinding a key changes the mapping and persists', () => {
  im.rebind('kbA', 'light', 'KeyG');
  key('KeyG', true); assert.ok(im.read(0) & BTN.LIGHT); key('KeyG', false);
  key('KeyJ', true); assert.equal(im.read(0) & BTN.LIGHT, 0); key('KeyJ', false);
  assert.ok(JSON.parse(localStorage.getItem('ff.bindings.v1')).kbA.light.includes('KeyG'));
  im.resetBindings();
  key('KeyJ', true); assert.ok(im.read(0) & BTN.LIGHT); key('KeyJ', false);
});
test('menu intents are edge triggered and catch sub-frame taps', () => {
  im.menu();
  key('Enter', true); key('Enter', false); // tap shorter than a frame
  assert.ok(im.menu().has('confirm'));
  assert.equal(im.menu().has('confirm'), false);
  key('ArrowDown', true);
  assert.ok(im.menu().has('down')); assert.equal(im.menu().has('down'), false);
  key('ArrowDown', false); im.menu();
});
test('gamepad button capture reports the pressed button once', () => {
  let got = null; pads = [pad(0, [])]; im.padOrder = [];
  im.captureButton((b) => { got = b; });
  pads = [pad(0, [5])]; im.pollCapture();
  assert.equal(got, 5);
  pads = []; im.padOrder = [];
});

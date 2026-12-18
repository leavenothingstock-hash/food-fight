import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

function startPrototype() {
  const elements = new Map();
  const keys = {};
  let frame;
  let lastDraw;
  let time = 0;
  const pads = [];
  const context = createContext({
    document: {
      querySelector(selector) {
        if (!elements.has(selector)) {
          elements.set(selector, { getContext() {}, focus() {} });
        }
        return elements.get(selector);
      },
      querySelectorAll: () => [],
      addEventListener() {},
    },
    window: { addEventListener: (type, handler) => { keys[type] = handler; } },
    navigator: { getGamepads: () => pads },
    requestAnimationFrame: (callback) => { frame = callback; },
    paintFoodFight: (_context, state) => { lastDraw = state; },
  });
  for (const filename of ['input.js', 'game.js']) {
    runInContext(readFileSync(new URL('../playtest/' + filename, import.meta.url), 'utf8'), context);
  }

  function tick(count) {
    for (let i = 0; i < count; i++) {
      time += 1000 / 60;
      frame(time);
    }
  }
  return { elements, keys, pads, tick, state: () => lastDraw };
}

test('prototype starts combat after the intro and advances after a KO', () => {
  const { elements, keys, tick, state } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(150);
  assert.equal(state().round, 1);
  assert.equal(state().timer, 98);

  keys.keydown({ code: 'KeyD', preventDefault() {} });
  tick(125);
  keys.keyup({ code: 'KeyD' });
  assert.ok(state().fighters[0].x > 630);
  keys.keydown({ code: 'KeyH', preventDefault() {} });
  for (let i = 0; i < 600 && state().fighters[0].score === 0; i++) tick(1);
  keys.keyup({ code: 'KeyH' });
  assert.equal(state().fighters[0].score, 1);
  tick(160);
  assert.equal(state().round, 2);
  assert.equal(state().fighters[1].hp, 100);
});

test('prototype supports two gamepads, analog movement, and a single jump per press', () => {
  const { elements, pads, tick, state } = startPrototype();
  const makePad = (index) => ({
    index, connected: true, mapping: 'standard', axes: [0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
  });
  const first = makePad(0);
  const second = makePad(2);
  pads.push(first, null, second);

  first.buttons[9].pressed = true;
  tick(92);
  assert.ok(state().run);
  assert.equal(state().pause, false);
  first.buttons[9].pressed = false;
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(90);

  first.axes[0] = 0.15;
  tick(5);
  const [dill, pepper] = state().fighters;
  assert.equal(dill.x, 220);
  first.axes[0] = 0.55;
  second.buttons[14].pressed = true;
  tick(5);
  assert.ok(dill.vx > 0 && dill.vx < 4.5);
  assert.ok(pepper.x < 740);
  assert.ok(dill.walking && dill.walkDistance > 0);
  assert.ok(pepper.walking && pepper.walkDistance > 0);

  first.axes[0] = 0;
  first.buttons[0].pressed = true;
  tick(5);
  assert.ok(dill.y < 426);
  assert.equal(dill.walking, false);
  tick(60);
  assert.equal(dill.y, 426);
  assert.equal(dill.vx, 0);

  first.buttons[9].pressed = true;
  tick(5);
  assert.equal(state().pause, true);
  first.buttons[9].pressed = false;
  tick(1);
  first.buttons[9].pressed = true;
  tick(5);
  assert.equal(state().pause, false);
});

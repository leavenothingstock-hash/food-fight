import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

function startPrototype() {
  const elements = new Map();
  const keys = {};
  const documentEvents = {};
  const buttons = Array.from({ length: 7 }, (_, action) => {
    const classes = new Set();
    return {
      dataset: { action: String(action) },
      classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
      held: () => classes.has('held'),
      setPointerCapture() {},
      addEventListener(type, handler) { this[type] = handler; },
    };
  });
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
      querySelectorAll: () => buttons,
      elementFromPoint: (index) => buttons[index],
      addEventListener(type, handler) { documentEvents[type] = handler; },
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
  const press = (code, extra) => {
    keys.keydown({ code, preventDefault() {}, ...extra });
    keys.keyup({ code });
  };
  const hide = () => {
    context.document.hidden = true;
    documentEvents.visibilitychange();
  };
  return { elements, keys, pads, tick, press, hide, buttons, state: () => lastDraw };
}

test('the cabinet enables both start controls and mode only after wiring input', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const { elements } = startPrototype();
  for (const id of ['play', 'start', 'mode']) {
    assert.match(html, new RegExp('id="' + id + '"[^>]* disabled'));
    const control = elements.get('#' + id);
    assert.equal(control.disabled, false);
    assert.equal(typeof control[id === 'mode' ? 'onchange' : 'onclick'], 'function');
  }
  const play = elements.get('#play');
  assert.equal(play.textContent, 'Start fight');
  play.onclick();
  assert.equal(elements.get('#starting').hidden, true);
  assert.equal(elements.get('#pause').disabled, false);
});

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

test('keyboard starts, pauses and resumes without accidentally restarting the round', () => {
  const { tick, state, keys, press, hide, elements } = startPrototype();
  press('Enter');
  tick(150);
  assert.equal(state().timer, 98);
  press('Enter');
  press('KeyP', { repeat: true });
  tick(10);
  assert.equal(state().pause, false);
  assert.equal(state().timer, 98);
  keys.keydown({ code: 'KeyD', preventDefault() {} });
  keys.blur();
  tick(100);
  assert.equal(state().pause, true);
  assert.equal(elements.get('#pause').textContent, 'Resume');
  assert.equal(state().timer, 98);
  press('Escape');
  tick(5);
  assert.equal(state().pause, false);
  assert.equal(state().fighters[0].x, 220);
  press('KeyP');
  hide(); // A second loss of focus must not resume the game.
  tick(1);
  assert.equal(state().pause, true);
  press('KeyP');
  hide();
  tick(1);
  assert.equal(state().pause, true);
});

test('short attack taps survive between ticks but do not leak through the intro or pause', () => {
  const { elements, tick, press, state } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  press('KeyF');
  tick(95);
  assert.equal(state().fighters[0].attack, '');
  press('KeyP');
  press('KeyG');
  press('KeyP');
  tick(2);
  assert.equal(state().fighters[0].attack, '');
  press('KeyG');
  press('KeyL');
  tick(2);
  const [a, b] = state().fighters;
  assert.equal(a.attack, 'heavy');
  assert.equal(b.attack, 'special');
  tick(80);
  assert.equal(a.attack, '');
  assert.equal(b.attack, '');
});

test('one thumb can slide from left to right while another taps jump or holds block', () => {
  const { elements, tick, state, buttons } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(96);
  const player = state().fighters[0];
  const finger = (pointerId) => ({ pointerId, button: 0, preventDefault() {} });
  const [left, right, jump, , , , block] = buttons;
  left.pointerdown(finger(1));
  tick(5);
  assert.ok(player.vx < 0);
  left.pointermove({ pointerId: 1, clientX: 1 });
  assert.ok(!left.held() && right.held());
  jump.pointerdown(finger(2));
  jump.pointerup(finger(2));
  tick(15);
  assert.ok(player.y < 426 && player.vx > 0);
  left.pointercancel(finger(1));
  tick(40);
  assert.ok(!right.held() && !jump.held());
  block.pointerdown(finger(2));
  tick(3);
  assert.ok(player.block);
  block.lostpointercapture(finger(2));
  tick(3);
  assert.ok(!player.block);
});

test('the last hit locks the round score and Enter starts a fresh match after two wins', () => {
  const { elements, tick, state, press } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(95);
  for (let i = 0; i < 2; i++) {
    const [a, b] = state().fighters;
    a.hp = b.hp = 1;
    // Two shots arrive on the same tick. The first KO must end combat.
    state().projectiles.push(
      { id: 1, x: a.x + 8, vx: -8, y: 326, life: 1 },
      { id: 0, x: b.x - 8, vx: 8, y: 326, life: 1 },
    );
    tick(2);
    assert.equal(b.hp, 0);
    assert.equal(a.hp, 1);
    assert.equal(a.score, i + 1);
    if (i === 0) tick(250);
  }
  assert.equal(state().ended, true);
  assert.equal(elements.get('#start').textContent, 'Rematch');
  assert.match(elements.get('#status').textContent, /Dillin wins!/);
  press('Enter');
  tick(2);
  assert.equal(state().round, 1);
  assert.equal(state().fighters[0].score, 0);
  assert.equal(state().ended, false);
});

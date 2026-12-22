import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

function makePad(index) {
  return {
    index, connected: true, mapping: 'standard', axes: [0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
  };
}

function startPrototype({ loading = false, touchOnly = false, reduced = false, storage, audio } = {}) {
  const elements = new Map();
  const keys = {};
  const documentEvents = {};
  const buttons = Array.from({ length: 9 }, (_, action) => {
    const classes = new Set();
    return {
      dataset: { action: String(action) },
      getAttribute(key) { return this[key]; },
      setAttribute(key, value) { this[key] = value; },
      classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
      held: () => classes.has('held'),
      setPointerCapture() {},
      // Every button here is 80 by 80. Slides aim at the middle by default.
      getBoundingClientRect: () => ({ left: action - 40, right: action + 40, top: -40, bottom: 40 }),
      addEventListener(type, handler) { this[type] = handler; },
    };
  });
  let frame;
  let lastDraw;
  let paints = 0;
  let art;
  let resize;
  let time = 0;
  const pads = [];
  const context = createContext({
    document: {
      querySelector(selector) {
        if (selector === '#ultimate') elements.set(selector, buttons[8]);
        if (!elements.has(selector)) {
          elements.set(selector, {
            disabled: true, dataset: {}, focused: 0,
            getContext: () => ({ setTransform() {} }),
            focus() { this.focused++; },
            getAttribute(key) { return this[key]; },
            setAttribute(key, value) { this[key] = value; },
            addEventListener(type, handler) { this[type] = handler; },
          });
        }
        return elements.get(selector);
      },
      querySelectorAll: () => buttons,
      elementFromPoint: (index) => buttons[index],
      addEventListener(type, handler) { documentEvents[type] = handler; },
    },
    window: {
      addEventListener(type, handler) {
        const earlier = keys[type];
        keys[type] = (event) => { earlier?.(event); handler(event); };
      },
    },
    ResizeObserver: class {
      constructor(callback) { resize = (width) => callback([{ contentRect: { width } }]); }
      observe() {}
    },
    devicePixelRatio: 2,
    ...(storage && { localStorage: storage }),
    ...(audio && { AudioContext: audio }),
    matchMedia: (query) => ({ matches: query.includes('reduced') ? reduced : query.includes('coarse') === touchOnly }),
    navigator: { getGamepads: () => pads },
    requestAnimationFrame: (callback) => { frame = callback; },
    createFightRenderer(events) {
      art = events;
      if (!loading) art.onReady();
      return (_context, state) => {
        paints++;
        lastDraw = state;
      };
    },
  });
  for (const filename of ['combat.js', 'audio.js', 'input.js', 'game.js']) {
    runInContext(readFileSync(new URL('../playtest/' + filename, import.meta.url), 'utf8'), context);
  }

  // Offset feeds the uneven timestamps of a real screen to the same clock.
  function tick(count, hz = 60, offset = () => 0) {
    const before = paints;
    for (let i = 0; i < count; i++) {
      time += 1000 / hz;
      frame(time + offset(i));
    }
    return paints - before;
  }
  const press = (code, extra) => {
    keys.keydown({ code, preventDefault() {}, ...extra });
    keys.keyup({ code });
  };
  const hide = () => {
    context.document.hidden = true;
    documentEvents.visibilitychange();
  };
  return { elements, keys, pads, tick, press, hide, buttons, art, resize, state: () => lastDraw };
}

test('the cabinet enables both start controls and mode only after wiring input', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const scripts = [...html.matchAll(/<script defer src="playtest\/([a-z]+\.js)"/g)].map(match => match[1]);
  assert.deepEqual(scripts, ['combat.js', 'graphics.js', 'audio.js', 'input.js', 'game.js']);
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

test('a missing stance sheet cannot start an invisible fight, and retry unlocks play', () => {
  const { elements, press, tick, pads, art, state } = startPrototype({ loading: true });
  const play = elements.get('#play');
  const controller = makePad(0);
  pads.push(controller);
  controller.buttons[9].pressed = true;
  press('Enter');
  tick(150);
  assert.equal(state().run, false);
  for (const id of ['play', 'start', 'mode']) assert.ok(elements.get('#' + id).disabled);
  let retries = 0;
  art.onError(() => retries++);
  assert.equal(play.textContent, 'Retry');
  assert.equal(play.disabled, false);
  play.onclick();
  assert.equal(retries, 1);
  assert.equal(play.disabled, true);
  art.onReady();
  tick(2);
  assert.equal(state().run, false);
  assert.equal(play.disabled, false);
  play.onclick();
  tick(2);
  assert.ok(state().run);
});

test('only the stance sheet unlocks play and retry bypasses failed preloads', () => {
  const images = [];
  const context = createContext({
    Image: class { constructor() { images.push(this); } },
  });
  runInContext(readFileSync(new URL('../playtest/graphics.js', import.meta.url), 'utf8'), context);
  let ready = false;
  let refreshed = false;
  context.createFightRenderer({
    onReady() { ready = true; },
    onRefresh() { refreshed = true; },
    onError(retry) { retry(); },
  });
  const fighters = images.find(image => image.src === 'playtest/fighters.webp');
  for (const image of images) if (image !== fighters) image.onload();
  assert.equal(refreshed, true);
  assert.equal(ready, false);
  fighters.onerror();
  const retry = fighters.src;
  assert.match(retry, /^playtest\/fighters\.webp\?/);
  fighters.onerror();
  assert.notEqual(fighters.src, retry);
  assert.equal(ready, false);
  fighters.onload();
  assert.equal(ready, true);
});

test('high refresh displays conserve draws without slowing combat, pause or resume', () => {
  const { tick, press, art, state, elements } = startPrototype();
  const title = tick(120, 120);
  assert.ok(title >= 19 && title <= 21);
  press('Enter');
  const fight = tick(360, 120);
  assert.ok(fight >= 179 && fight <= 181);
  assert.equal(state().timer, 98);
  press('KeyP');
  assert.equal(tick(120, 120), 1);
  assert.ok(state().pause);
  art.onRefresh(); // Art arriving late still updates the frozen canvas.
  assert.equal(tick(120, 120), 1);
  elements.get('#g').contextrestored();
  assert.equal(tick(120, 120), 1);
  assert.equal(tick(120, 120), 0);
  assert.equal(state().timer, 98);
  press('KeyP');
  tick(120, 120);
  assert.equal(state().pause, false);
  assert.equal(state().timer, 97);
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

test('short controller taps between simulation steps work on either seat', () => {
  for (const mode of ['local', 'ai']) {
    const { elements, pads, tick, state, press } = startPrototype();
    const first = makePad(0);
    const second = makePad(1);
    pads.push(first, second);
    // Easy cannot react this soon. Normal sometimes opened with a shot here.
    elements.get('#difficulty').value = 'easy';
    elements.get('#mode').onchange({ target: { value: mode } });
    if (mode === 'ai') press('Enter');
    tick(95);
    first.buttons[0].pressed = true;
    second.buttons[3].pressed = true;
    second.buttons[14].pressed = true;
    assert.equal(tick(1, 120), 0);
    first.buttons[0].pressed = false;
    second.buttons[3].pressed = false;
    second.buttons[14].pressed = false;
    tick(2, 120);
    const [a, b] = state().fighters;
    assert.ok(a.y < 426);
    assert.equal(a.attack, mode === 'ai' ? 'overhead' : '');
    assert.equal(b.attack, mode === 'ai' ? '' : 'heavy');
    assert.equal(a.x, 220);
    if (mode === 'local') assert.equal(b.x, 740);
  }
});

test('keyboard starts, pauses and resumes without accidentally restarting the round', () => {
  const { tick, state, keys, press, hide, elements } = startPrototype();
  // Isolate keyboard drift from computer attacks and knockback.
  elements.get('#mode').onchange({ target: { value: 'local' } });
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
  const [a, b] = state().fighters;
  a.hp = b.hp = 1;
  state().projectiles.push(
    { id: 1, x: a.x + 8, vx: -8, y: 326, life: 1 },
    { id: 0, x: b.x - 8, vx: 8, y: 326, life: 1 },
  );
  tick(2);
  assert.equal(a.score + b.score, 0);
  assert.equal(a.hp + b.hp, 0);
  assert.match(elements.get('#status').textContent, /Draw/);
  tick(250);
  for (let i = 0; i < 2; i++) {
    a.hp = b.hp = 1;
    state().projectiles.push({ id: 0, x: b.x - 8, vx: 8, y: 326, life: 1 });
    tick(2);
    assert.equal(b.hp, 0);
    assert.equal(a.hp, 1);
    assert.equal(a.score, i + 1);
    if (i === 0) tick(250);
  }
  assert.equal(state().ended, true);
  // The loser falls and the finisher plays. Then the picture holds still.
  const show = tick(480, 120);
  assert.ok(show >= 197 && show <= 200);
  assert.equal(tick(120, 120), 0);
  assert.equal(elements.get('#start').textContent, 'Rematch');
  assert.match(elements.get('#status').textContent, /Dillin wins!/);
  press('Enter');
  tick(2);
  assert.equal(state().round, 1);
  assert.equal(state().fighters[0].score, 0);
  assert.equal(state().ended, false);
});

test('difficulty changes preserve an active round and disappear for two players', () => {
  const { elements, tick, state, press, art } = startPrototype({ loading: true });
  const level = elements.get('#difficulty');
  assert.ok(level.disabled);
  art.onReady();
  assert.equal(level.disabled, false);
  level.value = 'hard';
  level.onchange();
  tick(1);
  assert.equal(state().run, false);
  press('Enter');
  tick(150);
  assert.equal(state().difficulty, 'hard');
  level.value = 'easy';
  level.onchange();
  tick(1);
  assert.equal(state().difficulty, 'easy');
  assert.equal(state().timer, 98);
  const mode = elements.get('#mode');
  mode.onchange({ target: { value: 'local' } });
  assert.ok(elements.get('.difficulty').hidden);
  mode.onchange({ target: { value: 'ai' } });
  assert.equal(elements.get('.difficulty').hidden, false);
});

test('both keyboard layouts can duck, guard low and tap a low jab or sweep between steps', () => {
  const { elements, keys, tick, state, press } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(95);
  const down = code => keys.keydown({ code, preventDefault() {} });
  const up = code => keys.keyup({ code });
  ['KeyS', 'KeyR', 'ArrowDown', 'KeyU'].forEach(down);
  tick(5);
  const [a, b] = state().fighters;
  assert.ok(a.crouch && b.crouch && a.block && b.block);
  up('KeyR');
  up('KeyU');
  press('KeyF');
  press('KeyK');
  up('KeyS');
  up('ArrowDown');
  tick(2);
  assert.equal(a.attack, 'low');
  assert.equal(b.attack, 'sweep');
  tick(70);
  assert.ok(!a.crouch && !b.crouch);
});

test('touch slides into a low guard and back out without dropping the other thumb', () => {
  const { elements, tick, state, buttons } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(95);
  const finger = pointerId => ({ pointerId, button: 0, preventDefault() {} });
  const [left, right, , , heavy, , block, duck] = buttons;
  left.pointerdown(finger(2));
  block.pointerdown(finger(3));
  left.pointermove({ pointerId: 2, clientX: 7 });
  tick(2);
  const [a] = state().fighters;
  assert.ok(a.crouch && a.block && duck.held() && !left.held());
  left.pointermove({ pointerId: 2, clientX: 1 });
  tick(2);
  assert.ok(!a.crouch && a.block && !duck.held() && right.held());
  left.pointercancel(finger(2));
  block.pointerup(finger(3));
  duck.pointerdown(finger(4));
  heavy.pointerdown(finger(5));
  duck.pointerup(finger(4));
  heavy.pointerup(finger(5));
  tick(2);
  assert.equal(a.attack, 'sweep');
  tick(65);
  assert.ok(!a.crouch);
});

test('down on a controller stick and a D-pad each select crouch on their own seat', () => {
  const { pads, elements, tick, state } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  pads.push(makePad(0), makePad(1));
  tick(95);
  pads[0].axes[1] = .7;
  pads[1].buttons[13].pressed = true;
  tick(2);
  const [a, b] = state().fighters;
  assert.ok(a.crouch && b.crouch);
  pads[0].axes[1] = .2;
  pads[1].buttons[2].pressed = true;
  tick(2);
  assert.equal(a.crouch, false);
  assert.equal(b.attack, 'low');
});

test('training opens directly, teaches a combo, preserves progress on reset and leaves normal scores untouched', () => {
  const { elements, tick, press, state, art } = startPrototype({ loading: true });
  const train = elements.get('#train');
  assert.equal(train.disabled, true);
  art.onReady();
  assert.equal(train.disabled, false);
  train.onclick();
  tick(2);
  assert.equal(elements.get('#mode').value, 'training');
  assert.equal(elements.get('#feedback').hidden, false);
  assert.equal(elements.get('.difficulty').hidden, true);
  assert.equal(elements.get('#start').textContent, 'Reset');
  assert.equal(state().training.seat, 0);
  assert.match(elements.get('#status').textContent, /Punch.*Heavy/);
  press('KeyF');
  tick(8);
  press('KeyG');
  tick(20);
  assert.equal(elements.get('#move-name').textContent, 'Heavy');
  assert.equal(elements.get('#best').textContent, '2');
  assert.equal(elements.get('#damage').textContent, '13');
  assert.match(elements.get('#status').textContent, /Brine Blast/);
  press('KeyP');
  assert.match(elements.get('#status').textContent, /Paused/);
  press('Enter');
  tick(1);
  assert.equal(state().pause, false);
  assert.equal(elements.get('#move-name').textContent, 'Ready');
  assert.equal(elements.get('#best').textContent, '2');
  assert.equal(state().fighters[1].hp, 100);
  const dummy = elements.get('#dummy');
  for (const id of ['block', 'low', 'jump', 'shoot', 'idle']) {
    dummy.value = id;
    dummy.onchange();
    tick(4);
    assert.equal(state().training.dummy, id);
    assert.equal(elements.get('#best').textContent, '2');
  }
  elements.get('#mode').onchange({ target: { value: 'ai' } });
  tick(2);
  assert.equal(elements.get('#feedback').hidden, true);
  assert.equal(elements.get('.difficulty').hidden, false);
  assert.equal(elements.get('#start').textContent, 'Restart');
  assert.equal(state().training, undefined);
  assert.equal(state().fighters[0].score, 0);
  train.onclick();
  assert.equal(elements.get('#best').textContent, '0');
});

test('both training fighters use player one taps, instant controller resets and the correct special names', () => {
  const { elements, tick, state, pads, press, buttons } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'training' } });
  const pad = makePad(0);
  pads.push(pad);
  for (const seat of [0, 1]) {
    const fighter = elements.get('#trainee');
    fighter.value = String(seat);
    fighter.onchange();
    tick(1);
    assert.equal(state().training.seat, seat);
    assert.equal(elements.get('#best').textContent, '0');
    const finger = pointerId => ({ pointerId, button: 0, preventDefault() {} });
    buttons[7].pointerdown(finger(1));
    buttons[5].pointerdown(finger(2));
    buttons[7].pointerup(finger(1));
    buttons[5].pointerup(finger(2));
    tick(3);
    assert.equal(state().fighters[seat].attack, seat ? 'uppercut' : 'blast');
    tick(24);
    assert.equal(elements.get('#move-name').textContent, seat ? 'Inferno Uppercut' : 'Brine Blast');
    pad.buttons[8].pressed = true;
    tick(3);
    assert.equal(elements.get('#move-name').textContent, 'Ready');
    assert.equal(state().fighters[1-seat].hp, 100);
    pad.buttons[0].pressed = true;
    tick(2);
    pad.buttons[0].pressed = false;
    press('KeyH');
    tick(2);
    assert.equal(state().fighters[seat].attack, seat ? 'surge' : 'dive');
    tick(40);
    assert.equal(elements.get('#move-name').textContent, seat ? 'Scoville Surge' : 'Dill Dive');
    pad.buttons[8].pressed = false;
    tick(1);
  }
});

test('quick crouch + special taps belong to the correct fighter between frames in local play', () => {
  const { elements, tick, state, keys, press } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(95);
  for (const [down, special] of [['KeyS', 'KeyH'], ['ArrowDown', 'KeyL']]) {
    keys.keydown({ code: down, preventDefault() {} });
    press(special);
    keys.keyup({ code: down });
  }
  tick(2);
  assert.equal(state().fighters[0].attack, 'blast');
  assert.equal(state().fighters[1].attack, 'uppercut');
});

test('the arena selector previews each stage and never resets the active drill', () => {
  const { elements, tick, state, press } = startPrototype();
  const arena = elements.get('#arena');
  tick(2);
  assert.equal(state().arena, 'facility');
  arena.value = 'dam';
  arena.onchange();
  tick(1);
  assert.equal(state().arena, 'dam');
  assert.equal(state().run, false);
  elements.get('#train').onclick();
  press('KeyF');
  tick(7);
  press('KeyG');
  tick(20);
  press('KeyP');
  tick(2);
  assert.equal(state().arena, 'dam');
  assert.equal(state().fighters[1].hp, 80);
  const drill = state().training;
  arena.value = 'hq';
  arena.onchange();
  assert.equal(tick(2), 1);
  assert.equal(state().arena, 'hq');
  assert.equal(state().training, drill);
  assert.equal(state().pause, true);
  assert.equal(state().fighters[1].hp, 80);
  assert.equal(elements.get('#best').textContent, '2');
  press('Enter');
  tick(2);
  assert.equal(state().arena, 'hq');
  for (const mode of ['local', 'ai']) {
    elements.get('#mode').onchange({ target: { value: mode } });
    tick(3);
    assert.equal(state().arena, 'hq');
  }
});

test('both local layouts can spend a full meter and a quick press survives between frames', () => {
  const { elements, keys, state, tick, press, buttons } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  const ultimate = buttons[8];
  tick(92);
  assert.equal(ultimate.getAttribute('aria-disabled'), 'true');
  keys.keydown({ code: 'KeyT', preventDefault() {} });
  tick(2);
  const [a, b] = state().fighters;
  assert.equal(a.attack, '');
  a.meter = b.meter = 100;
  tick(3);
  assert.equal(a.attack, '');
  assert.equal(ultimate.getAttribute('aria-disabled'), 'false');
  keys.keyup({ code: 'KeyT' });
  press('KeyT');
  press('KeyI');
  tick(3);
  assert.deepEqual([a.attack, b.attack, a.meter, b.meter], ['license', 'scoville', 0, 0]);
  assert.equal(ultimate.getAttribute('aria-disabled'), 'true');
});

test('the right bumper uses its own seat, latches quick taps and cannot fire again across Reset', () => {
  const { elements, pads, state, tick, press } = startPrototype();
  pads.push(makePad(0), makePad(1));
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(95);
  const [a, b] = state().fighters;
  a.meter = b.meter = 100;
  pads[1].buttons[5].pressed = true;
  assert.equal(tick(1, 120), 0);
  pads[1].buttons[5].pressed = false;
  tick(2, 120);
  assert.deepEqual([a.attack, b.attack], ['', 'scoville']);
  elements.get('#train').onclick();
  pads[0].buttons[5].pressed = true;
  tick(2);
  assert.equal(state().fighters[0].attack, 'license');
  press('Enter');
  tick(5);
  assert.equal(state().fighters[0].attack, '');
  pads[0].buttons[5].pressed = false;
  tick(2);
  pads[0].buttons[5].pressed = true;
  tick(3);
  assert.equal(state().fighters[0].attack, 'license');
});

test('both fighters use touch Ultimates in Training and still need a deliberate three-hit combo', () => {
  for (const seat of [0, 1]) {
    const { elements, state, buttons, tick, press } = startPrototype();
    elements.get('#trainee').value = String(seat);
    elements.get('#train').onclick();
    tick(3);
    const ultimate = buttons[8];
    assert.equal(ultimate.getAttribute('aria-disabled'), 'false');
    const tap = i => {
      const event = { button: 0, pointerId: 1, preventDefault() {} };
      buttons[i].pointerdown(event);
      buttons[i].pointerup(event);
    };
    tap(8);
    tick(2);
    assert.equal(ultimate.getAttribute('aria-disabled'), 'true');
    tick(46);
    assert.equal(elements.get('#move-name').textContent, seat ? 'One Million Scoville' : 'License to Dill');
    assert.equal(elements.get('#best').textContent, '3');
    assert.equal(state().fighters[seat].meter, 100);
    assert.match(elements.get('#status').textContent, /Punch.*Heavy/);
    press('Enter');
    tick(2);
    tap(3);
    tick(8);
    tap(3);
    tick(8);
    tap(4);
    tick(18);
    assert.equal(state().fighters[1 - seat].hp, 73);
    assert.equal(elements.get('#move-name').textContent, 'Heavy');
    assert.match(elements.get('#status').textContent, /Crouch/);
    press('Enter');
    buttons[7].pointerdown({ pointerId: 2, button: 0, preventDefault() {} });
    tap(5);
    buttons[7].pointerup({ pointerId: 2 });
    tick(22);
    press('Enter');
    tap(2);
    tap(5);
    tick(25);
    assert.match(elements.get('#status').textContent, /five drills complete/);
    press('KeyP');
    tick(2);
    assert.equal(ultimate.getAttribute('aria-disabled'), 'true');
  }
});

test('uneven frame times still move the fight one step per frame at 60 Hz and every other at 120 Hz', () => {
  const noise = (i) => ((i * 37) % 7 - 3) / 10;
  for (const [hz, frames, steps] of [[60, 300, 300], [59.94, 900, 900], [120, 600, 300]]) {
    const { elements, tick, state } = startPrototype();
    tick(5);
    // Nobody attacks, so nothing cuts the round short.
    elements.get('#mode').onchange({ target: { value: 'local' } });
    tick(1, hz);
    const played = () => 80 - state().delay + (99 - state().timer) * 60 + state().clock;
    const before = played();
    // One paint per step rules out a still frame followed by a double.
    assert.equal(tick(frames, hz, noise), steps, hz + ' Hz');
    assert.equal(played() - before, steps, hz + ' Hz');
  }
});

// Land one shot on a fighter who already lost a round.
function finishMatch(game, winner) {
  game.tick(96);
  const { fighters, projectiles } = game.state();
  const loser = fighters[1 - winner];
  fighters[winner].score = 1;
  loser.hp = 1;
  const from = winner ? 1 : -1;
  projectiles.push({ id: winner, x: loser.x + from * 8, vx: -from * 8, y: 326, life: 1 });
  game.tick(2);
  assert.equal(game.state().ended, true);
}

test('a finished match plays out, then offers a rematch and one fitting next step', () => {
  for (const [level, seat, winner, offer] of [
    ['easy', 0, 0, 'Try Normal'], ['normal', 0, 0, 'Try Hard'], ['hard', 0, 0, 'friend'],
    ['easy', 0, 1, 'train'], ['normal', 0, 1, 'Try Easy'], ['hard', 1, 0, 'Try Normal'],
  ]) {
    const game = startPrototype();
    const { elements, tick, press, state } = game;
    const [cabinet, overlay, next] = ['.cabinet', '#starting', '#next'].map(id => elements.get(id));
    elements.get('#difficulty').value = level;
    elements.get('#trainee').value = String(seat);
    assert.equal(cabinet.dataset.state, undefined);
    press('Enter');
    assert.equal(cabinet.dataset.state, 'fighting');
    finishMatch(game, winner);
    // The deck keeps its place and nothing covers the fall or the finisher.
    assert.equal(elements.get('#start').textContent, 'Rematch');
    assert.equal(cabinet.dataset.state, 'fighting');
    assert.equal(overlay.hidden, true);
    const { bell } = state();
    tick(30);
    assert.equal(state().bell, bell + 30);
    assert.equal(overlay.hidden, true);
    tick(150);
    assert.equal(overlay.hidden, true);
    assert.equal(cabinet.dataset.state, 'fighting');
    tick(30);
    assert.equal(overlay.hidden, false);
    assert.equal(cabinet.dataset.state, 'over');
    assert.equal(elements.get('#play').textContent, 'Rematch');
    assert.equal(next.hidden, !offer.startsWith('Try'));
    assert.equal(elements.get('#friend').hidden, offer !== 'friend');
    assert.equal(elements.get('#train').hidden, offer !== 'train');
    if (next.hidden) elements.get('#play').onclick();
    else {
      assert.equal(next.textContent, offer);
      next.onclick();
    }
    tick(2);
    assert.equal(overlay.hidden, true);
    assert.equal(state().ended, false);
    assert.equal(state().difficulty, next.hidden ? level : offer.slice(4).toLowerCase());
    assert.equal(elements.get('#difficulty').value, state().difficulty);
  }
});

test('the rematch button takes focus only from keyboard players, and two players get no computer levels', () => {
  for (const keyboard of [true, false]) {
    const game = startPrototype();
    const { elements, tick, press, keys } = game;
    elements.get('#mode').onchange({ target: { value: 'local' } });
    if (keyboard) press('KeyF');
    else keys.pointerdown({});
    finishMatch(game, 0);
    tick(210);
    assert.equal(elements.get('#play').focused, Number(keyboard));
    for (const id of ['#next', '#friend', '#train']) assert.equal(elements.get(id).hidden, true);
  }
});

test('a player can fight the computer as Habanero with the usual controls', () => {
  const game = startPrototype();
  const { elements, tick, press, keys, state, buttons } = game;
  const you = elements.get('#trainee');
  tick(5);
  assert.equal(state().you, 0);
  // Choosing on the title screen only updates the picture.
  you.value = '1';
  you.onchange();
  tick(1);
  assert.equal(state().run, false);
  assert.equal(state().you, 1);
  press('Enter');
  tick(90);
  const [dillin, habanero] = state().fighters;
  keys.keydown({ code: 'KeyA', preventDefault() {} });
  tick(20);
  keys.keyup({ code: 'KeyA' });
  assert.ok(habanero.x < 700);
  assert.ok(state().cpu, 'The computer plays the other seat');
  // Each match has a new seed, and the computer sometimes waits before it walks.
  for (let i = 0; i < 120 && dillin.x <= 220; i++) tick(1);
  assert.ok(dillin.x > 220);
  habanero.meter = 100;
  Object.assign(habanero, { attack: '', stun: 0, cd: 0, block: false, y: 426 });
  tick(1);
  assert.equal(buttons[8]['aria-disabled'], 'false');
  press('KeyP');
  assert.equal(elements.get('#status').textContent, 'Paused · CPU 0 · Habanero 0');
  // Two players always keep their own seats.
  elements.get('#mode').onchange({ target: { value: 'local' } });
  assert.equal(elements.get('.fighter').hidden, true);
  tick(90);
  keys.keydown({ code: 'KeyD', preventDefault() {} });
  tick(20);
  keys.keyup({ code: 'KeyD' });
  assert.ok(state().fighters[0].x > 260);
  assert.equal(state().you, undefined);
  elements.get('#mode').onchange({ target: { value: 'ai' } });
  assert.equal(elements.get('.fighter').hidden, false);
  finishMatch(game, 1);
  assert.equal(elements.get('#status').textContent, 'Habanero wins! · CPU 0 · Habanero 2');
});

test('menus restored by the Back button match the fight they start', () => {
  const seat = 1;
  for (const late of [false, true]) for (const mode of ['local', 'training', 'ai']) {
    const { elements, keys, tick, press, state, art } = startPrototype({ loading: true });
    if (late) art.onReady();
    elements.get('#mode').value = mode;
    elements.get('#trainee').value = String(seat);
    if (late) keys.pageshow({});
    else art.onReady();
    tick(5);
    assert.equal(state().run, false);
    assert.equal(state().you, mode === 'ai' ? seat : undefined);
    assert.equal(elements.get('.difficulty').hidden, mode !== 'ai');
    assert.equal(elements.get('.fighter').hidden, mode === 'local');
    assert.equal(elements.get('#feedback').hidden, mode !== 'training');
    press('Enter');
    // Coming back to a page that kept its fight changes nothing.
    keys.pageshow({});
    tick(100);
    assert.equal(!!state().training, mode === 'training');
    assert.equal(!!state().cpu, mode === 'ai');
  }
});

test('one thumb slides from an arrow onto Jump to leap that way, and steers back out of it', () => {
  const { elements, tick, state, buttons } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(96);
  const [player] = state().fighters;
  const [left, right, jump, , , , , duck] = buttons;
  const at = (clientX, clientY = 0) => ({ pointerId: 1, button: 0, preventDefault() {}, clientX, clientY });
  right.pointerdown(at(1));
  tick(5);
  // Grazing the edge of Jump keeps walking.
  right.pointermove(at(2, 36));
  tick(3);
  assert.equal(player.y, 426);
  assert.ok(!jump.held());
  right.pointermove(at(2, 20));
  tick(10);
  assert.ok(player.y < 426 && player.vx > 0);
  assert.ok(jump.held() && right.held());
  // Staying there never jumps again. Leaving and returning does.
  tick(60);
  assert.equal(player.y, 426);
  right.pointermove(at(1));
  assert.ok(!jump.held() && right.held());
  tick(2);
  right.pointermove(at(2));
  tick(6);
  assert.ok(player.y < 426);
  right.pointerup(at(2));
  assert.ok(!jump.held() && !right.held());
  tick(70);
  // From Crouch the jump goes straight up.
  duck.pointerdown(at(7));
  tick(3);
  assert.ok(player.crouch);
  duck.pointermove(at(2));
  tick(8);
  assert.ok(player.y < 426 && Math.abs(player.vx) < .1);
  assert.ok(jump.held() && !duck.held());
  duck.pointerup(at(2));
  tick(60);
  // A thumb that starts on Jump can steer in the air.
  jump.pointerdown(at(2));
  tick(4);
  jump.pointermove(at(0));
  tick(6);
  assert.ok(player.y < 426 && player.vx < 0);
  assert.ok(left.held() && !jump.held());
  jump.pointerup(at(0));
  tick(60);
  assert.equal(player.y, 426);
});

test('a flick across another button on the way up to Jump keeps the first arrow', () => {
  const { elements, tick, state, buttons } = startPrototype();
  elements.get('#mode').onchange({ target: { value: 'local' } });
  tick(96);
  const [player] = state().fighters;
  const [, right] = buttons;
  const at = (clientX, timeStamp) => ({ pointerId: 1, button: 0, preventDefault() {}, clientX, clientY: 0, timeStamp });
  for (const crossing of [40, 900]) {
    right.pointerdown(at(1, 1000));
    right.pointermove(at(7, 1000 + crossing));
    right.pointermove(at(2, 1060 + crossing));
    tick(8);
    assert.ok(player.y < 426 && player.vx > 0, crossing + ' ms');
    right.pointerup(at(2, 1100 + crossing));
    tick(70);
  }
});

test('a phone alone explains what the second player needs until somebody joins', () => {
  const start = (options, count = 0) => {
    const game = startPrototype(options);
    for (let i = 0; i < count; i++) game.pads.push(makePad(i));
    game.tick(2);
    game.elements.get('#mode').onchange({ target: { value: 'local' } });
    return { ...game, note: game.elements.get('#rival-note'), status: game.elements.get('#status') };
  };
  assert.equal(start({}).note.hidden, true);
  assert.equal(start({ touchOnly: true }, 2).note.hidden, true);
  const { note, status, tick, press, state, elements } = start({ touchOnly: true }, 1);
  assert.equal(note.hidden, false);
  assert.equal(status.hidden, true);
  tick(96);
  press('KeyF');
  tick(20);
  assert.equal(note.hidden, false, 'The first player does not count');
  assert.equal(state().run, true, 'The fight is never blocked');
  press('KeyJ');
  tick(2);
  assert.equal(note.hidden, true);
  assert.equal(status.hidden, false);
  elements.get('#mode').onchange({ target: { value: 'ai' } });
  assert.equal(note.hidden, true);
});

test('unplugging a controller in use pauses once, while an idle one never interrupts', () => {
  const { elements, pads, tick, press, state } = startPrototype();
  const status = elements.get('#status');
  const [first, idle] = [makePad(0), makePad(1)];
  pads.push(first, idle);
  press('Enter');
  tick(96);
  first.buttons[2].pressed = true;
  tick(2);
  first.buttons[2].pressed = false;
  tick(2);
  pads.splice(1, 1);
  tick(2);
  assert.equal(state().pause, false);
  pads.length = 0;
  tick(2);
  assert.equal(state().pause, true);
  assert.equal(status.textContent, 'Controller disconnected. Reconnect it, or use the keyboard or touch controls.');
  // Carry on without it, then with it again under a new number.
  press('KeyP');
  tick(20);
  assert.equal(state().pause, false);
  const woken = makePad(3);
  woken.buttons[7].pressed = false;
  pads.push(woken);
  woken.axes[0] = 1;
  const { x } = state().fighters[0];
  tick(10);
  assert.ok(state().fighters[0].x > x);
  pads.length = 0;
  tick(2);
  assert.equal(state().pause, true);
  // A new match forgets who used which controller.
  pads.push(makePad(0));
  tick(2);
  press('Enter');
  press('KeyP');
  tick(1);
  elements.get('#start').onclick();
  tick(96);
  pads.length = 0;
  tick(2);
  assert.equal(state().pause, false);
});

test('the canvas follows its size on screen, sharpens to a limit and repaints while paused', () => {
  for (const [touchOnly, sizes] of [
    [false, [[1576, 1920], [824, 1648], [300, 960]]],
    [true, [[374, 960], [590, 1184], [900, 1280]]],
  ]) {
    const { elements, tick, press, state, resize } = startPrototype({ touchOnly });
    const canvas = elements.get('#g');
    press('Enter');
    tick(100);
    press('KeyP');
    tick(5);
    for (const [width, pixels] of sizes) {
      resize(width);
      assert.equal(canvas.width, pixels);
      assert.equal(canvas.height, pixels * 9 / 16);
      assert.equal(state().width, width);
      assert.ok(state().pause);
    }
    assert.equal(tick(10), 0);
  }
});

test('the sound button can be tried again after audio fails to open', async () => {
  const { elements } = startPrototype();
  const sound = elements.get('#sound');
  sound.getAttribute = key => sound[key];
  sound.setAttribute = (key, value) => { sound[key] = value; };
  sound.setAttribute('aria-pressed', 'false');
  for (let i = 0; i < 2; i++) {
    await sound.onclick();
    assert.equal(sound.textContent, 'No audio');
    assert.equal(sound.disabled, false);
    assert.equal(sound['aria-pressed'], 'false');
  }
});

test('the strike buttons name the move a crouch or a jump gives them, and rest on the plain names', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const name of ['Punch', 'Heavy', 'Special']) assert.ok(html.includes('aria-label="' + name + '">' + name + '<'));
  for (const [seat, ground, air] of [['0', 'Brine Blast', 'Dill Dive'], ['1', 'Inferno Uppercut', 'Scoville Surge']]) {
    const { elements, tick, press, keys, buttons, state } = startPrototype();
    const names = () => [3, 4, 5].map(action => buttons[action].textContent);
    const plain = ['Punch', 'Heavy', 'Special'];
    elements.get('#trainee').value = seat;
    elements.get('#mode').onchange({ target: { value: 'training' } });
    const finger = { pointerId: 1, button: 0, preventDefault() {} };
    tick(2);
    buttons[7].pointerdown(finger);
    tick(2);
    assert.deepEqual(names(), ['Low jab', 'Sweep', ground]);
    // The names stay put while the move they started plays out.
    press('KeyH');
    tick(20);
    assert.ok(state().fighters[seat].attack);
    assert.deepEqual(names(), ['Low jab', 'Sweep', ground]);
    press('KeyP');
    tick(1);
    assert.deepEqual(names(), plain);
    press('KeyP');
    buttons[7].pointerup(finger);
    tick(70);
    assert.deepEqual(names(), plain);
    keys.keydown({ code: 'KeyW', preventDefault() {} });
    keys.keyup({ code: 'KeyW' });
    tick(4);
    assert.deepEqual(names(), ['Overhead', 'Overhead', air]);
    tick(60);
    assert.deepEqual(names(), plain);
  }
});

// A stand-in for the browser's storage. Blocked storage throws on every call.
function shelf(text = null, blocked = false) {
  return {
    text,
    getItem() {
      if (blocked) throw new Error('blocked');
      return this.text;
    },
    setItem(_key, value) {
      if (blocked) throw new Error('blocked');
      this.text = value;
    },
  };
}

test('the fighter, level and arena come back on the next visit, but never the mode', () => {
  const storage = shelf();
  const first = startPrototype({ storage }).elements;
  for (const [id, value] of [['#trainee', '1'], ['#difficulty', 'hard'], ['#arena', 'hq']]) {
    first.get(id).value = value;
    first.get(id).onchange({ target: { value } });
  }
  first.get('#mode').value = 'training';
  first.get('#mode').onchange({ target: { value: 'training' } });
  const { elements, press, tick, state } = startPrototype({ storage });
  tick(5);
  assert.equal(state().arena, 'hq');
  assert.equal(state().you, 1);
  assert.equal(elements.get('#mode').value, undefined);
  press('Enter');
  tick(90);
  assert.equal(state().difficulty, 'hard');
  assert.ok(!state().training && state().cpu);
});

test('blocked, broken or foreign storage changes nothing', () => {
  for (const storage of [
    shelf(null, true), shelf('{'), shelf('7'), shelf('null'), shelf('[]'),
    shelf('{"fighter":2,"level":"toString","arena":"<b>","sound":"yes"}'),
  ]) {
    const { elements, press, tick, state } = startPrototype({ storage });
    for (const id of ['#trainee', '#difficulty', '#arena']) assert.equal(elements.get(id).value, undefined);
    assert.notEqual(elements.get('#sound').textContent, 'Sound on');
    elements.get('#arena').value = 'dam';
    elements.get('#arena').onchange();
    press('Enter');
    tick(90);
    assert.equal(state().arena, 'dam');
    assert.ok(state().run);
  }
});

test('sound left on returns with the first Start, and says so if it cannot', async () => {
  for (const works of [true, false]) {
    const storage = shelf('{"sound":true}');
    let opened = 0;
    class Speaker {
      constructor() {
        opened++;
        if (!works) throw new Error('no device');
        Object.assign(this, { state: 'running', sampleRate: 24000, destination: {} });
      }
      resume() { return Promise.resolve(); }
      close() { return Promise.resolve(); }
      createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
      createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
    }
    const { elements, press } = startPrototype({ storage, audio: Speaker });
    const sound = elements.get('#sound');
    assert.equal(sound.textContent, 'Sound on');
    assert.equal(opened, 0, 'Nothing opens before a press');
    press('Enter');
    await new Promise(setImmediate);
    assert.equal(opened, 1);
    assert.equal(sound.textContent, works ? 'Sound on' : 'Sound off');
    assert.equal(sound['aria-pressed'], String(works));
    // A speaker that fails today does not erase the choice.
    assert.equal(JSON.parse(storage.text).sound, true);
    press('Enter');
    assert.equal(opened, 1);
    if (!works) continue;
    await sound.onclick();
    assert.equal(sound.textContent, 'Sound off');
    assert.equal(JSON.parse(storage.text).sound, false);
    assert.notEqual(startPrototype({ storage }).elements.get('#sound').textContent, 'Sound on');
  }
});

const LADDER = [['easy', 'facility'], ['steady', 'dam'], ['sharp', 'facility'], ['normal', 'dam'], ['tough', 'hq']];
function enterArcade(options) {
  const game = startPrototype({ loading: true, ...options });
  const mode = game.elements.get('#mode');
  // The menu lists Arcade first, so a real page selects it by itself.
  mode.value ||= 'arcade';
  game.art.onReady();
  game.text = id => game.elements.get(id).textContent;
  return game;
}

test('the ladder climbs five fights, continues after a loss, and keeps the records', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<select id="mode"[^>]*>\s*<option value="arcade">/);
  const storage = shelf();
  const game = enterArcade({ storage });
  const { elements, press, tick, state, text } = game;
  assert.equal(text('#play'), 'Start fight');
  assert.equal(text('#record'), 'Win five fights. Each one is harder.');
  assert.ok(elements.get('.difficulty').hidden && elements.get('.arena').hidden);
  press('Enter');
  let lost = false;
  for (let step = 0; step < 5; step++) {
    tick(1);
    assert.equal(state().difficulty, LADDER[step][0]);
    assert.equal(state().arena, LADDER[step][1]);
    assert.equal(state().note, 'FIGHT ' + (step + 1) + ' OF 5');
    assert.equal(text('#status'), 'Fight ' + (step + 1) + ' of 5. First to two rounds wins!');
    if (step === 2 && !lost) {
      lost = true;
      finishMatch(game, 1);
      tick(210);
      assert.equal(text('#play'), 'Continue');
      assert.equal(elements.get('#train').hidden, false);
      step--;
    } else {
      finishMatch(game, 0);
      // The arena stays up until the next fight begins.
      assert.equal(state().arena, LADDER[step][1]);
      assert.equal(state().soon, LADDER[step + 1]?.[1]);
      tick(210);
      assert.equal(text('#play'), step < 4 ? 'Next fight' : 'Climb again');
      assert.equal(elements.get('#train').hidden, true);
    }
    assert.equal(elements.get('#next').hidden, true);
    if (step < 4) elements.get('#play').onclick();
  }
  assert.equal(state().finale, 'LADDER CLEARED!');
  assert.match(text('#status'), /^You cleared the ladder in 0:\d\d\. That is your best time!$/);
  assert.equal(elements.get('#friend').hidden, false);
  const [dillin, habanero] = JSON.parse(storage.text).climbs;
  assert.ok(dillin.time > 0 && dillin.ticks === 0 && dillin.rung === 0);
  assert.deepEqual([dillin.far, dillin.best, dillin.streak], [5, 3, 3]);
  assert.equal(habanero.far, 0);
  const later = enterArcade({ storage });
  assert.match(later.text('#record'), /^Best time 0:\d\d\. Best streak 3\.$/);
  assert.equal(later.text('#play'), 'Start fight');
  press('Enter');
  tick(1);
  assert.equal(state().difficulty, 'easy');
});

test('a climb waits for each fighter after a reload, and can start over', () => {
  const storage = shelf();
  const first = enterArcade({ storage });
  first.press('Enter');
  finishMatch(first, 0);
  const { elements, press, tick, state, text } = enterArcade({ storage });
  assert.equal(text('#play'), 'Fight 2 of 5');
  assert.equal(text('#next'), 'Start over');
  assert.equal(text('#record'), 'You have won 1 of 5 fights.');
  tick(5);
  assert.equal(state().arena, 'dam');
  const you = elements.get('#trainee');
  you.value = '1';
  you.onchange();
  assert.equal(text('#play'), 'Start fight');
  assert.ok(elements.get('#next').hidden && !elements.get('#train').hidden);
  you.value = '0';
  you.onchange();
  elements.get('#next').onclick();
  tick(1);
  assert.equal(state().difficulty, 'easy');
  assert.equal(JSON.parse(storage.text).climbs[0].far, 1);
  press('KeyP');
  // One fight keeps today's levels, and the next visit remembers the change.
  elements.get('#difficulty').value = 'normal';
  elements.get('#mode').onchange({ target: { value: 'ai' } });
  tick(1);
  assert.equal(state().difficulty, 'normal');
  assert.equal(state().note, '');
  assert.equal(elements.get('.arena').hidden, false);
  assert.equal(startPrototype({ storage }).elements.get('#mode').value, 'ai');
});

test('the ladder still climbs with storage blocked or full of nonsense', () => {
  for (const storage of [shelf(null, true), shelf('{"climbs":[{"rung":99,"ticks":-4,"time":"fast"},7],"mode":"local"}'), shelf('{"climbs":"x"}')]) {
    const game = enterArcade({ storage });
    assert.equal(game.text('#play'), 'Start fight');
    game.press('Enter');
    finishMatch(game, 0);
    game.tick(70);
    game.press('Enter');
    game.tick(1);
    assert.equal(game.state().difficulty, 'steady');
  }
});

test('a knockout win plays its finisher, a press skips it, and other endings go without', () => {
  const over = game => game.elements.get('#starting').hidden === false;
  const finger = { pointerId: 9, button: 0, preventDefault() {} };
  for (const seat of [0, 1]) {
    const game = startPrototype();
    game.press('Enter');
    finishMatch(game, seat);
    game.tick(50);
    const { finisher } = game.state();
    assert.ok(finisher > 0 && finisher < 10);
    // Too early to have seen anything, so a stray tap changes nothing.
    game.press('KeyF');
    game.tick(10);
    assert.ok(!over(game));
    game.tick(35);
    game.buttons[3].pointerdown(finger);
    game.buttons[3].pointerup(finger);
    game.tick(2);
    assert.ok(over(game));
    assert.ok(game.state().finisher >= 150);
  }
  // Someone still hammering Punch from the fight sees most of it.
  const masher = startPrototype();
  masher.press('Enter');
  finishMatch(masher, 0);
  for (let t = 0; t < 120; t += 8) {
    masher.press('KeyF');
    masher.tick(8);
  }
  assert.ok(!over(masher));
  masher.tick(12);
  masher.press('KeyF');
  masher.tick(2);
  assert.ok(over(masher));
  // A tap on the arena works too, and a controller.
  for (const pad of [false, true]) {
    const game = startPrototype();
    const controller = makePad(0);
    if (pad) game.pads.push(controller);
    game.press('Enter');
    finishMatch(game, 0);
    game.tick(100);
    if (pad) controller.buttons[2].pressed = true;
    else game.elements.get('#g').pointerdown();
    game.tick(3);
    assert.ok(over(game));
  }
  // Enter goes straight into the next match.
  const quick = startPrototype();
  quick.press('Enter');
  finishMatch(quick, 0);
  quick.tick(60);
  quick.press('Enter');
  quick.tick(1);
  assert.equal(quick.state().ended, false);
  assert.equal(quick.state().finisher, undefined);
  // Less motion shows the last picture and keeps today's one second wait.
  const still = startPrototype({ reduced: true });
  still.press('Enter');
  finishMatch(still, 0);
  still.tick(62);
  assert.ok(over(still));
  // A win on the clock has nobody on the floor to put in a jar.
  const clock = startPrototype();
  clock.elements.get('#mode').onchange({ target: { value: 'local' } });
  clock.tick(90);
  clock.state().fighters[0].score = 1;
  clock.state().fighters[1].hp = 40;
  clock.tick(98 * 60 + 40);
  assert.equal(clock.state().ended, false);
  clock.tick(30);
  const final = clock.state();
  assert.equal(final.ended, true, 'The clock ran out');
  assert.equal(final.finisher, undefined);
  clock.tick(62);
  assert.ok(over(clock));
});

test('choosing a computer mode on the title waits for Start, and two players begin at once', () => {
  const { elements, tick, state, press } = startPrototype();
  const choose = value => elements.get('#mode').onchange({ target: { value } });
  const waiting = () => elements.get('#starting').hidden !== true && !state().run;
  tick(3);
  choose('ai');
  tick(3);
  assert.ok(waiting());
  assert.equal(elements.get('.difficulty').hidden, false);
  assert.equal(elements.get('.arena').hidden, false);
  choose('arcade');
  tick(3);
  assert.ok(waiting());
  assert.equal(elements.get('.difficulty').hidden, true);
  choose('ai');
  press('Enter');
  tick(3);
  assert.equal(state().run, true);
  // Once a fight is on, a new mode still starts straight away.
  choose('arcade');
  tick(3);
  assert.equal(state().run, true);
  const two = startPrototype();
  two.elements.get('#mode').onchange({ target: { value: 'local' } });
  two.tick(3);
  assert.equal(two.state().run, true);
});

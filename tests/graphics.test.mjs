import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['combat', 'graphics'].map(name =>
  readFileSync(new URL('../playtest/' + name + '.js', import.meta.url), 'utf8')).join('\n');

// Trace captions and sprite choices without a DOM or an audio device.
function cabinet(withAttacks = true, reduced = false, clock = { now: 500 }, loaded = true) {
  const images = [];
  class Image {
    constructor() { images.push(this); }
    get naturalWidth() { return !this.src || this.loading || (!withAttacks && this.src.includes('-attacks')) ? 0 : 960; }
  }
  const { paint, createTraining, createFight, stepFight, impact } = runInNewContext(
    source + '\n({ paint:createFightRenderer({ onReady() {}, onRefresh() {} }), createTraining, createFight, stepFight, impact:FIGHT_ATTACK_IMPACT })',
    { Image, matchMedia: () => ({ matches: reduced }), performance: { now: () => clock.now } });
  if (loaded) images.find(({ src }) => src).onload();
  function draw(frame) {
    const labels = [], art = [], motes = [], turns = [], sizes = [], places = [], bars = [];
    let depth = 0, zoom = 0, view;
    const ctx = new Proxy({
      save: () => depth++,
      restore: () => assert.ok(depth-- > 0),
      measureText: value => ({ width: value.length * 14 }),
      fillText: value => {
        labels.push(String(value));
        sizes.push(Number(/([\d.]+)px/.exec(ctx.font)[1]));
      },
      rotate: angle => {
        assert.ok(Number.isFinite(angle));
        turns.push(angle);
      },
      drawImage: image => art.push(image.src),
      // The camera zooms both ways alike, then moves to its corner.
      scale: (x, y) => { zoom = x === y ? x : 0; },
      translate: (x, y) => {
        places.push([x, y]);
        if (zoom > 1) view ||= { zoom, left: -x, top: -y };
        zoom = 0;
      },
      fillRect: (x, y, w) => bars.push([ctx.fillStyle, x, w]),
      ellipse: (...args) => {
        assert.ok(args.every(n => typeof n !== 'number' || Number.isFinite(n)));
        motes.push(args);
      },
      createLinearGradient: () => ({ addColorStop() {} }),
    }, {
      get: (target, key) => target[key] ?? ((...args) => {
        assert.ok(args.every(arg => typeof arg !== 'number' || Number.isFinite(arg)), 'invalid ' + key);
      }),
    });
    const before = JSON.stringify(frame);
    const busy = paint(ctx, { ...frame, run: true, particles: [] });
    assert.equal(depth, 0);
    assert.equal(JSON.stringify(frame), before);
    return { labels, art, motes, turns, sizes, places, bars, busy, view };
  }
  return { draw, images, createTraining, createFight, stepFight, impact };
}

test('training names the active move and keeps both fighters visible while attack art loads', () => {
  for (const withAttacks of [true, false]) {
    const { draw, createTraining, stepFight, impact } = cabinet(withAttacks);
    for (const [seat, move, caption, input] of [
      [0, 'blast', 'BRINE BLAST', 160], [1, 'uppercut', 'INFERNO UPPERCUT', 160],
      [0, 'dive', 'DILL DIVE', 36], [1, 'surge', 'SCOVILLE SURGE', 36],
    ]) {
      const frame = createTraining(seat);
      for (let t = 0; t < impact[move]; t++) stepFight(frame, t === 0 ? input : 0);
      assert.equal(frame.fighters[seat].attack, move);
      const { labels, art } = draw(frame);
      for (const tag of ['TRAINING', 'YOU', 'DUMMY', caption]) assert.ok(labels.includes(tag), tag);
      assert.ok(!labels.includes('ROUND 1'));
      assert.equal(art.filter(image => image.endsWith('fighters.webp')).length, withAttacks ? 1 : 2);
      assert.equal(art.some(image => image.endsWith('-attacks.webp')), withAttacks);
    }
  }
});

test('show damage only for a real combo and clear the counter after recovery', () => {
  const { draw, createTraining, createFight, stepFight } = cabinet();
  assert.ok(draw(createFight()).labels.includes('ROUND 1'));
  for (const seat of [0, 1]) {
    const frame = createTraining(seat);
    for (let tick = 0; tick < 7; tick++) stepFight(frame, tick === 0 ? 8 : 0);
    assert.ok(!draw(frame).labels.includes('HITS'));
    for (let tick = 0; tick < 14; tick++) stepFight(frame, tick === 0 ? 16 : 0);
    const { labels } = draw(frame);
    assert.ok(labels.includes('2') && labels.includes('HITS') && labels.includes('20 DMG'));
    for (let tick = 0; tick < 60; tick++) stepFight(frame);
    assert.ok(!draw(frame).labels.includes('HITS'));
  }
});

test('both meters use confirmed power and stay distinct from the health bars', () => {
  const { draw, createFight } = cabinet();
  const state = createFight();
  const [a, b] = state.fighters;
  a.meter = 73;
  b.meter = 99;
  const first = draw(state).labels;
  assert.ok(first.includes('POWER 73') && first.includes('POWER 99'));
  assert.ok(!first.includes('ULT READY'));
  b.meter = 100;
  assert.ok(draw(state).labels.includes('ULT FULL'));
  state.delay = 0;
  assert.ok(draw(state).labels.includes('ULT READY'));
  b.stun = 8;
  assert.ok(!draw(state).labels.includes('ULT READY'));
  delete a.meter;
  assert.ok(draw(state).labels.includes('POWER 0'));
});

test('ultimate captions and damage follow the actual move, even without the attack sheet', () => {
  for (const withAttacks of [true, false]) {
    const { draw, createTraining, stepFight } = cabinet(withAttacks);
    for (const [id, caption, damage] of [[0, 'LICENSE TO DILL', 28], [1, 'ONE MILLION SCOVILLE', 32]]) {
      const frame = createTraining(id);
      for (let n = 1; n <= 82; n++) {
        stepFight(frame, n === 1 ? 256 : 0);
        const { labels, art } = draw(frame);
        if (n < 50) assert.ok(labels.includes(caption));
        if (n === 45) {
          assert.ok(labels.includes('3') && labels.includes(damage + ' DMG'));
          assert.equal(art.some(path => path.endsWith('-attacks.webp')), withAttacks);
        }
        if (n === 82) assert.ok(!labels.includes(caption));
      }
    }
  }
});

test('load only requested arenas, keep the last one up meanwhile and add no ambient motion if reduced', () => {
  const requested = images => images.filter(({ src }) => /(arena|hq|dam)\.webp$/.test(src || '')).map(({ src }) => src);
  const { draw, images, createFight } = cabinet();
  const frame = createFight();
  assert.deepEqual(requested(images), []);
  assert.equal(draw(frame).art[0], 'playtest/arena.webp');
  frame.arena = 'unknown';
  assert.equal(draw(frame).art[0], 'playtest/arena.webp');
  assert.deepEqual(requested(images), ['playtest/arena.webp']);
  for (const name of ['hq', 'dam']) {
    const { draw, images } = cabinet();
    const path = 'playtest/' + name + '.webp';
    draw({ ...frame, arena: 'facility' });
    for (const image of images) if (!image.src) image.loading = true;
    assert.equal(draw({ ...frame, arena: name }).art[0], 'playtest/arena.webp');
    images.find(({ src }) => src === path).loading = false;
    const selected = draw({ ...frame, arena: name });
    assert.equal(selected.art[0], path);
    const still = cabinet(true, true).draw({ ...frame, arena: name });
    assert.ok(still.motes.length < selected.motes.length);
    // A returning player who chose this arena never downloads the first one,
    // unless this one cannot load.
    const direct = cabinet();
    direct.draw({ ...frame, arena: name });
    assert.deepEqual(requested(direct.images), [path]);
    direct.images.find(({ src }) => src === path).onerror();
    assert.deepEqual(requested(direct.images).sort(), ['playtest/arena.webp', path]);
  }
});

test('the stance sheet downloads alone, then the attacks, then the walks', () => {
  const { images } = cabinet(true, false, undefined, false);
  const paths = () => images.filter(({ src }) => src).map(({ src }) => src);
  assert.deepEqual(paths(), ['playtest/fighters.webp']);
  const sheet = images.find(({ src }) => src);
  sheet.onload();
  assert.equal(paths().length, 5);
  sheet.onload();
  assert.equal(paths().length, 5);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const preloads = [...html.matchAll(/<link rel="preload"[^>]*>/g)].map(([tag]) => tag);
  assert.equal(preloads.length, 1);
  assert.match(preloads[0], /fighters\.webp" fetchpriority="high"/);
});

test('a knockout lays down every fighter at zero health and says so above the result', () => {
  const { draw, createFight } = cabinet();
  const fallen = labels => labels.includes('K.O.');
  for (const health of [[0, 40], [40, 0], [0, 0], [30, 40]]) {
    const frame = createFight();
    frame.fighters.forEach((f, i) => Object.assign(f, { hp: health[i], x: i ? 520 : 430, y: 400, attack: 'heavy', t: 17 }));
    Object.assign(frame, { delay: 150, noticeTicks: 140, notice: 'DRAW!' });
    // The blow hangs for 14 ticks before anybody falls or a result appears.
    const hang = health.includes(0) ? 14 : 0;
    if (hang) {
      const { labels, turns } = draw({ ...frame, bell: 13 });
      assert.ok(!fallen(labels) && !labels.includes('DRAW!'));
      assert.ok(turns.every(angle => angle > -.5));
    }
    const poses = [0, 12, 25, 139].map(ticks => {
      const { labels, turns } = draw({ ...frame, bell: hang + ticks });
      assert.equal(fallen(labels), health.includes(0));
      assert.equal(labels.includes('TIME!'), !health.includes(0));
      assert.ok(labels.includes('DRAW!'));
      // Only a falling fighter turns this far.
      return turns.filter(angle => angle < -1.5).length;
    });
    const down = health.filter(hp => !hp).length;
    assert.deepEqual(poses, [0, 0, down, down]);
    // Skip straight to the floor for a player who asked for less motion.
    const still = cabinet(true, true).draw({ ...frame, bell: 0 });
    assert.equal(still.turns.filter(angle => angle < -1.5).length, down);
  }
});

test('labels grow on a small screen without covering each other, and stay the same without a width', () => {
  const { draw, createFight, createTraining } = cabinet();
  const frame = { ...createFight(), delay: 0, noticeTicks: 0, you: 1 };
  frame.fighters[0].meter = 73;
  frame.fighters[1].meter = 100;
  assert.deepEqual(draw({ ...frame, width: 900 }).labels, draw(frame).labels);
  const wide = draw(frame), phone = draw({ ...frame, width: 304 });
  const size = (view, label) => view.sizes[view.labels.indexOf(label)];
  assert.ok(wide.labels.includes('ROUND 1') && !phone.labels.includes('ROUND 1'));
  assert.ok(phone.labels.includes('73') && phone.labels.includes('ULT'));
  assert.equal(size(wide, 'DOUBLE-O-DILL'), 17);
  // The arena is 304 pixels wide, so 28 units come out at 9 pixels.
  for (const label of ['DOUBLE-O-DILL', 'HERR HABANERO', '73', 'ULT', '99']) assert.ok(size(phone, label) > 27, label);
  for (const view of [wide, phone]) for (const tag of ['YOU', 'CPU']) assert.ok(view.labels.includes(tag));
  assert.ok(!draw({ ...frame, you: undefined }).labels.includes('CPU'));
  // A move name takes the fighter's line instead of adding one.
  frame.fighters[0].block = true;
  const guard = draw({ ...frame, width: 304 }).labels;
  assert.ok(guard.includes('BLOCK') && !guard.includes('DOUBLE-O-DILL') && guard.includes('HERR HABANERO'));
  const drill = draw({ ...createTraining(1), width: 304 }).labels;
  for (const label of ['DUMMY', 'YOU', 'DOUBLE-O-DILL', 'HERR HABANERO']) assert.ok(drill.includes(label));
});

// Both fighters stand on the floor, so their drawing origin is easy to find.
const standing = (view, x) => view.places.some(([px, y]) => y === 426 && Math.abs(px - x) < .01);

test('a heavy blow holds in the picture while the fight runs on, then catches up', () => {
  const clock = { now: 500 };
  const { draw, createFight, stepFight, impact } = cabinet(true, true, clock);
  const frame = { ...createFight(), delay: 0, noticeTicks: 0 };
  frame.fighters[0].x = 430;
  frame.fighters[1].x = 530;
  const step = (input = 0) => {
    stepFight(frame, input, 0);
    clock.now += 1000 / 60;
    return draw(frame);
  };
  const rival = frame.fighters[1];
  draw(frame);
  step(16);
  for (let t = 1; t < impact.heavy - 1; t++) assert.ok(!step().busy);
  const blow = step();
  assert.equal(rival.hp, 87);
  assert.ok(blow.busy);
  const at = rival.x;
  for (let t = 1; t < 7; t++) {
    const { places } = step();
    assert.ok(places.some(([x]) => Math.abs(x - at) < .01), 'held on tick ' + t);
    assert.ok(rival.x > at + 6, 'the fight itself never waits');
  }
  for (let t = 0; t < 7; t++) step();
  assert.ok(standing(step(), rival.x));
  for (let t = 0; t < 40; t++) step();
  assert.ok(!draw(frame).busy);
});

test('lost health stays pale, drains after a beat and never survives into a new round', () => {
  const clock = { now: 500 };
  const { draw, createFight } = cabinet(true, false, clock);
  const frame = { ...createFight(), delay: 0, noticeTicks: 0 };
  const trail = ticks => {
    let view;
    for (let t = 0; t < ticks; t++) {
      clock.now += 1000 / 60;
      view = draw(frame);
    }
    return view.bars.filter(([color]) => color === '#fff0b8').map(([, , width]) => Math.round(width / 3.86));
  };
  assert.deepEqual(trail(1), []);
  frame.fighters[1].hp = 80;
  assert.deepEqual(trail(20), [20]);
  const [draining] = trail(14);
  assert.ok(draining > 0 && draining < 20);
  assert.deepEqual(trail(20), []);
  frame.fighters[0].hp = 0;
  assert.deepEqual(trail(2), [100]);
  frame.round++;
  frame.fighters.forEach(f => { f.hp = 100; });
  assert.deepEqual(trail(1), []);
  // A player who joins or returns late sees no old blow land again.
  frame.fighters[0].hp = 40;
  clock.now += 2000;
  assert.deepEqual(trail(1), []);
});

test('only a hit shakes the arena, and never with reduced motion', () => {
  for (const reduced of [false, true]) {
    const clock = { now: 500 };
    const { draw, createFight } = cabinet(true, reduced, clock);
    const frame = { ...createFight(), delay: 0, noticeTicks: 0 };
    const still = draw(frame).places.length;
    frame.fighters[1].hp = 87;
    clock.now += 17;
    assert.equal(draw(frame).places.length > still, !reduced);
    clock.now += 400;
    draw(frame);
    for (let t = 0; t < 20; t++) {
      clock.now += 17;
      draw(frame);
    }
    assert.equal(draw(frame).places.length, still);
  }
});

test('the camera comes in close on a phone, keeps both fighters in view and rests with reduced motion', () => {
  const clock = { now: 500 };
  const { draw, createFight } = cabinet(true, false, clock);
  const settle = (change, width = 374, ticks = 120) => {
    const frame = { ...createFight(), delay: 0, noticeTicks: 0, width };
    change(frame.fighters, frame);
    let view;
    for (let t = 0; t < ticks; t++) {
      clock.now += 1000 / 60;
      ({ view } = draw(frame));
    }
    return view || { zoom: 1, left: 0, top: 0 };
  };
  const at = (a, b) => fighters => { fighters[0].x = a; fighters[1].x = b; };
  const close = settle(at(430, 530));
  assert.ok(close.zoom > 1.34 && close.zoom <= 1.35);
  // Head, hands and boots all fit, on the floor and at the top of a jump.
  assert.ok(close.left < 430 - 120 && close.left + 960 / close.zoom > 530 + 120);
  assert.ok(close.top < 278 - 188 && close.top + 540 / close.zoom > 426 + 20);
  for (const [a, b] of [[48, 123], [837, 912]]) {
    const { zoom, left } = settle(at(a, b));
    assert.ok(zoom > 1.34 && left >= 0 && left + 960 / zoom <= 960.01);
    assert.ok(left <= a && left + 960 / zoom >= b);
  }
  assert.ok(settle(at(48, 912)).zoom < 1.01);
  // The first Ultimate pulse reaches 560 units and the last one 600.
  const beam = settle(fighters => {
    at(250, 700)(fighters);
    fighters[0].attack = 'license';
    fighters[0].t = 40;
  });
  assert.ok(beam.left < 130 && beam.left + 960 / beam.zoom > 850);
  assert.ok(settle(at(430, 530), 1200).zoom < 1.101);
  const still = cabinet(true, true).draw({ ...createFight(), delay: 0, width: 374 });
  assert.equal(still.view, undefined);
  // A round opens with the camera already in place.
  const opening = cabinet().draw({ ...createFight(), width: 374 });
  assert.ok(!opening.busy && opening.view.zoom > 1);
});

test('each finisher stays on the stage from either wall, names itself and rests with reduced motion', () => {
  for (const loser of [0, 1]) for (const [x, rival] of [[48, 123], [123, 48], [430, 530], [837, 912], [912, 837], [150, 850]]) {
    const clock = { now: 500 };
    const { draw, createFight } = cabinet(true, false, clock);
    const frame = { ...createFight(), ended: true, delay: 150, noticeTicks: 140, notice: 'RESULT!', width: 374 };
    Object.assign(frame.fighters[loser], { x, hp: 0, face: x < rival ? 1 : -1 });
    Object.assign(frame.fighters[1 - loser], { x: rival, hp: 30, face: x < rival ? -1 : 1 });
    const title = loser ? 'YOU’VE BEEN PICKLED!' : 'SALSA SUPREME!';
    for (let finisher = 0; finisher <= 160; finisher += 2) {
      clock.now += 1000 / 30;
      const { labels, places } = draw({ ...frame, bell: 46 + finisher, finisher });
      assert.ok(labels.includes('RESULT!'));
      assert.equal(labels.includes(title), finisher > (loser ? 98 : 118));
      // Nobody stands closer than the jar is wide once it has landed.
      if (finisher < 30 || finisher > 98) continue;
      const at = places.find(([, y]) => y === 428)?.[0], stand = places.find(([, y]) => y > 411 && y <= 426)?.[0];
      assert.ok(at >= 145 && at <= 815, 'gag at ' + at);
      assert.ok(Math.abs(stand - at) >= 200 && stand >= 48 && stand <= 912, 'winner at ' + stand);
    }
    const still = cabinet(true, true).draw({ ...frame, bell: 46, finisher: 0 });
    assert.ok(still.labels.includes(title));
  }
  // The online rooms never ask for one and keep the bars on screen.
  const { draw, createFight } = cabinet();
  const frame = { ...createFight(), ended: true, noticeTicks: 100, notice: 'RESULT!' };
  frame.fighters[1].hp = 0;
  assert.ok(draw({ ...frame, bell: 90 }).labels.includes('K.O.'));
});

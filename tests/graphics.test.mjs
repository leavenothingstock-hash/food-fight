import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['combat', 'graphics'].map(name =>
  readFileSync(new URL('../playtest/' + name + '.js', import.meta.url), 'utf8')).join('\n');

// Trace captions and sprite choices without a DOM or an audio device.
function cabinet(withAttacks = true, reduced = false) {
  const images = [];
  class Image {
    constructor() { images.push(this); }
    get naturalWidth() { return this.loading ? 0 : !withAttacks && this.src.includes('-attacks') ? 0 : 960; }
  }
  const { paint, createTraining, createFight, stepFight, impact } = runInNewContext(
    source + '\n({ paint:createFightRenderer({}), createTraining, createFight, stepFight, impact:FIGHT_ATTACK_IMPACT })',
    { Image, matchMedia: () => ({ matches: reduced }), performance: { now: () => 500 } });
  function draw(frame) {
    const labels = [], art = [], motes = [];
    let depth = 0;
    const ctx = new Proxy({
      save: () => depth++,
      restore: () => assert.ok(depth-- > 0),
      measureText: value => ({ width: value.length * 14 }),
      fillText: value => labels.push(String(value)),
      drawImage: image => art.push(image.src),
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
    paint(ctx, { ...frame, run: true, particles: [] });
    assert.equal(depth, 0);
    assert.equal(JSON.stringify(frame), before);
    return { labels, art, motes };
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

test('load only requested arenas, with a fallback and no ambient motion if reduced', () => {
  const { draw, images, createFight } = cabinet();
  const frame = createFight();
  const count = images.length;
  const original = draw(frame);
  assert.equal(original.art[0], 'playtest/arena.webp');
  assert.equal(images.length, count);
  frame.arena = 'unknown';
  assert.equal(draw(frame).art[0], 'playtest/arena.webp');
  assert.equal(images.length, count);
  for (const name of ['hq', 'dam']) {
    frame.arena = name;
    const selected = draw(frame);
    assert.equal(selected.art[0], 'playtest/' + name + '.webp');
    const image = images.at(-1);
    image.loading = true;
    assert.equal(draw(frame).art[0], original.art[0]);
    image.loading = false;
    assert.equal(draw(frame).art[0], image.src);
    const still = cabinet(true, true).draw(frame);
    assert.ok(still.motes.length < selected.motes.length);
  }
  assert.equal(images.length, count + 2);
});

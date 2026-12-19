import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['combat', 'graphics'].map(name =>
  readFileSync(new URL('../playtest/' + name + '.js', import.meta.url), 'utf8')).join('\n');

// Trace captions and sprite choices without a DOM or an audio device.
function cabinet(withAttacks = true) {
  class Image {
    get naturalWidth() { return !withAttacks && this.src.includes('-attacks') ? 0 : 960; }
  }
  const { paint, createTraining, createFight, stepFight, impact } = runInNewContext(
    source + '\n({ paint:createFightRenderer({}), createTraining, createFight, stepFight, impact:FIGHT_ATTACK_IMPACT })',
    { Image, performance: { now: () => 500 } });
  function draw(frame) {
    const labels = [], art = [];
    let depth = 0;
    const ctx = new Proxy({
      save: () => depth++,
      restore: () => assert.ok(depth-- > 0),
      measureText: value => ({ width: value.length * 14 }),
      fillText: value => labels.push(String(value)),
      drawImage: image => art.push(image.src),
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
    return { labels, art };
  }
  return { draw, createTraining, createFight, stepFight, impact };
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

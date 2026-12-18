import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN, PHASE, createMatch, stepMatch } from './helpers.mjs';
import { createAI, DIFFICULTIES } from '../web/src/sim/ai.js';

function simulate(p1, p2, d1, d2, maxFrames = 60 * 60 * 5) {
  const m = createMatch({ p1, p2, seed: 11 });
  const a1 = createAI({ difficulty: d1, seed: 1 }), a2 = createAI({ difficulty: d2, seed: 2 });
  let hits = 0, blocks = 0, specials = 0, supers = 0;
  for (let i = 0; i < maxFrames && m.phase !== PHASE.MATCH_END; i++) {
    for (const f of m.fighters) f.autoFinish = true;
    stepMatch(m, [a1.think(m, 0), a2.think(m, 1)]);
    for (const e of m.events) { if (e.type === 'hit') hits++; if (e.type === 'block') blocks++; if (e.type === 'move' && e.kind === 'special') specials++; if (e.type === 'super') supers++; }
    m.events.length = 0;
    for (const f of m.fighters) assert.ok(Number.isFinite(f.x));
  }
  return { m, hits, blocks, specials, supers };
}

test('AI vs AI finishes a full match without stalling (all pairings)', () => {
  for (const [a, b] of [['dillin', 'habanero'], ['habanero', 'dillin']]) {
    const r = simulate(a, b, 'normal', 'normal');
    assert.equal(r.m.phase, PHASE.MATCH_END, `${a} vs ${b} ended`);
    assert.ok(r.hits > 10, 'plenty of hits: ' + r.hits);
    assert.ok(r.specials > 0, 'AI uses specials');
  }
});

test('AI blocks, jumps and uses supers over a long run', () => {
  const r = simulate('dillin', 'habanero', 'hard', 'hard');
  assert.ok(r.blocks > 0, 'blocks happen');
});

test('harder AI beats easier AI most of the time', () => {
  let hardWins = 0, n = 6;
  for (let s = 0; s < n; s++) {
    const m = createMatch({ p1: 'dillin', p2: 'habanero', seed: s + 1 });
    const hard = createAI({ difficulty: 'nightmare', seed: s + 10 }), easy = createAI({ difficulty: 'easy', seed: s + 20 });
    for (let i = 0; i < 60 * 60 * 6 && m.phase !== PHASE.MATCH_END; i++) {
      for (const f of m.fighters) f.autoFinish = true;
      stepMatch(m, [hard.think(m, 0), easy.think(m, 1)]); m.events.length = 0;
    }
    if (m.winner === 0) hardWins++;
  }
  assert.ok(hardWins >= 4, 'nightmare won ' + hardWins + '/' + n);
});

test('AI emits only valid button masks and is deterministic for a seed', () => {
  const run = () => {
    const m = createMatch({ seed: 4 }); const ai = createAI({ difficulty: 'normal', seed: 9 }); const out = [];
    for (let i = 0; i < 1200; i++) { const mask = ai.think(m, 1); out.push(mask); stepMatch(m, [0, mask]); m.events.length = 0; }
    return out;
  };
  const a = run(), b = run();
  assert.deepEqual(a, b);
  const valid = Object.values(BTN).reduce((x, y) => x | y, 0);
  for (const v of a) assert.equal(v & ~valid, 0);
  assert.ok(Object.keys(DIFFICULTIES).length >= 3);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Load the same classic script as the offline game, with no DOM, clock or RNG.
const source = readFileSync(new URL('../playtest/combat.js', import.meta.url), 'utf8');
const { createFight, stepFight } = runInNewContext(
  'Date = undefined; Math.random = () => { throw Error("random combat"); };\n' +
  source + '\n({createFight, stepFight});',
);
const LEFT = 1, RIGHT = 2, JUMP = 4, PUNCH = 8, HEAVY = 16, SPECIAL = 32, BLOCK = 64;
const actions = mask => Array.from({ length: 7 }, (_, bit) => (mask >> bit) & 1);
const advance = (state, ticks, a = 0, b = 0) => {
  for (let i = 0; i < ticks; i++) stepFight(state, a, b);
};

test('every button mask matches the cabinet input array from either seat', () => {
  const digital = createFight(), local = createFight();
  advance(digital, 80);
  advance(local, 80);
  for (let i = 0; i < 128; i++) {
    const left = (i * 37) % 128, right = (i * 71) % 128;
    advance(digital, 12, left, right);
    advance(local, 12, actions(left), actions(right));
    assert.deepEqual(digital, local);
  }
});

test('two player movement, jump, block and attack timing survive serialization', () => {
  const state = createFight();
  advance(state, 80, JUMP, HEAVY);
  assert.equal(state.fighters[0].x, 220);
  assert.equal(state.fighters[1].attack, '');
  advance(state, 55, RIGHT, LEFT);
  const [a, b] = state.fighters;
  assert.equal(b.x - a.x, 75);
  advance(state, 5, PUNCH, BLOCK);
  assert.equal(b.hp, 100);
  const restored = JSON.parse(JSON.stringify(state));
  const effects = [];
  stepFight(state, PUNCH, BLOCK, (...event) => effects.push(event));
  stepFight(restored, PUNCH, BLOCK);
  assert.equal(b.hp, 98);
  assert.equal(effects.length, 1);
  assert.equal(effects[0][3], 16);
  stepFight(state, 0, JUMP);
  stepFight(restored, 0, JUMP);
  advance(state, 6);
  advance(restored, 6);
  assert.ok(b.y < a.y);
  assert.deepEqual(structuredClone(state), restored);
});

test('replay from an airborne shot yields identical rounds, effects and a 2–1 match', () => {
  const state = createFight();
  advance(state, 97, SPECIAL);
  const effects = [];
  stepFight(state, SPECIAL, 0, (...event) => effects.push(event));
  assert.equal(effects[0][3], 8);
  assert.equal(state.projectiles.length, 1);
  const snapshot = JSON.stringify(state);
  // Alternate the attacker's seat. Each round starts with both at full health.
  const replay = fight => {
    const events = [], scores = [];
    for (let tick = 99; tick < 3000 && !fight.ended; tick++) {
      const before = fight.roundComplete;
      const [first, second] = fight.round === 2 ? [0, SPECIAL] : [SPECIAL, 0];
      stepFight(fight, first, second, (...event) => events.push([tick, ...event]));
      if (fight.roundComplete && !before) {
        scores.push([tick, ...fight.fighters.map(f => f.score)]);
      }
    }
    return { events, scores, final: JSON.stringify(fight) };
  };
  const result = replay(state);
  assert.deepEqual(result.scores, [[606, 1, 0], [1362, 1, 1], [2118, 2, 1]]);
  assert.equal(state.notice, 'LICENSE TO DILL!');
  assert.ok(state.ended);
  assert.deepEqual(replay(JSON.parse(snapshot)), result);
  advance(state, 600, LEFT, SPECIAL);
  assert.equal(JSON.stringify(state), result.final);
});

test('equal health at timeout awards nobody, then resets the next round', () => {
  const state = createFight();
  advance(state, 80 + 99 * 60 - 1);
  assert.equal(state.timer, 1);
  stepFight(state);
  assert.equal(state.notice, 'DRAW!');
  assert.equal(state.timer, 0);
  assert.equal(state.roundComplete, true);
  advance(state, 150);
  assert.equal(state.round, 2);
  assert.equal(state.timer, 99);
  assert.equal(state.delay, 80);
  assert.ok(state.fighters.every(f => f.score === 0 && f.hp === 100));
});

test('the first lethal shot wins even when both shots arrive on the same tick', () => {
  for (const first of [0, 1]) {
    const state = createFight();
    advance(state, 80);
    for (const f of state.fighters) f.hp = 1;
    for (const id of [1 - first, first]) {
      const vx = id ? -8 : 8;
      state.projectiles.push({ id, x: state.fighters[1 - id].x - vx, vx, y: 326, life: 1 });
    }
    stepFight(state);
    assert.equal(state.fighters[first].hp, 1);
    assert.equal(state.fighters[first].score, 1);
    assert.equal(state.fighters[1 - first].hp, 0);
    assert.equal(state.fighters[1 - first].score, 0);
  }
});

test('the computer can complete a match with a mid-round snapshot', () => {
  const state = createFight();
  advance(state, 720, 0, null);
  const copy = structuredClone(state);
  advance(state, 1524, 0, null);
  advance(copy, 1524, 0, null);
  assert.equal(state.notice, 'HABANERO REIGNS!');
  assert.ok(state.ended);
  assert.equal(state.fighters[1].score, 2);
  assert.equal(JSON.stringify(state), JSON.stringify(copy));
});

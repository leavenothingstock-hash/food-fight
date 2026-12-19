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

test('walking into a stationary fighter stops at contact, including against a held guard', () => {
  for (const guard of [0, BLOCK]) {
    for (const i of [0, 1]) {
      const fight = createFight();
      const mover = fight.fighters[i], defender = fight.fighters[1-i];
      const original = defender.x;
      advance(fight, 80 + 240, i ? guard : RIGHT, i ? LEFT : guard);
      assert.equal(defender.x, original);
      assert.equal(Math.abs(mover.x - defender.x), 75);
      assert.equal(mover.vx, 0);
      assert.equal(mover.walking, false);
      assert.equal(defender.hp, 100);
      // A real attack can still knock a stationary fighter back.
      advance(fight, 18, i ? guard : HEAVY, i ? HEAVY : guard);
      assert.equal(defender.hp, guard ? 97 : 87);
      assert.ok(Math.abs(original - defender.x) > 0);
    }
  }
});

test('a cornered player can jump past a standing guard in either direction', () => {
  for (const i of [0, 1]) {
    const fight = createFight();
    advance(fight, 80);
    const [a, b] = fight.fighters;
    a.x = i ? 837 : 48;
    b.x = i ? 912 : 123;
    const defender = fight.fighters[1-i], start = defender.x;
    for (let t = 0; t < 48; t++) {
      const launch = t === 0 ? JUMP : 0;
      stepFight(fight, i ? BLOCK : RIGHT | launch, i ? LEFT | launch : BLOCK);
      assert.equal(defender.x, start);
      if (Math.abs(a.y-b.y) < 85) assert.ok(Math.abs(a.x-b.x) >= 75 - 0.001);
    }
    assert.ok(a.x >= b.x + 75);
    assert.equal(a.face, -1);
    assert.equal(b.face, 1);
    assert.equal(a.y, b.y);
  }
});

test('last-frame guards and startup interruptions work identically from both seats', () => {
  for (const i of [0, 1]) {
    for (const interrupted of [0, HEAVY, SPECIAL]) {
      const fight = createFight();
      advance(fight, 80 + 55, RIGHT, LEFT);
      advance(fight, 5, i ? interrupted : PUNCH, i ? PUNCH : interrupted);
      stepFight(fight, i ? BLOCK : 0, i ? 0 : BLOCK);
      const attacker = fight.fighters[i], defender = fight.fighters[1-i];
      assert.equal(defender.hp, interrupted ? 93 : 98);
      assert.equal(defender.attack, '');
      advance(fight, 25);
      assert.equal(defender.stun, 0);
      assert.equal(attacker.hp, 100);
      assert.equal(fight.projectiles.length, 0);
      stepFight(fight, i ? JUMP : 0, i ? 0 : JUMP);
      assert.ok(defender.y < 426);
    }
  }
});

test('simultaneous lethal punches give a draw instead of a seat advantage', () => {
  const fight = createFight();
  advance(fight, 80 + 55, RIGHT, LEFT);
  for (const f of fight.fighters) f.hp = 7;
  advance(fight, 6, PUNCH, PUNCH);
  assert.ok(fight.fighters.every(f => f.hp === 0 && f.score === 0));
  assert.equal(fight.notice, 'DRAW!');
});

test('a projectile knocks the rival along its travel direction even if its owner turns', () => {
  const fight = createFight();
  advance(fight, 80);
  const [a, b] = fight.fighters;
  a.x = 860;
  fight.projectiles.push({ id: 0, x: b.x - 8, vx: 8, y: 326, life: 1 });
  stepFight(fight);
  assert.equal(a.face, -1);
  assert.equal(b.hp, 90);
  assert.ok(b.vx > 0);
});

test('airborne landings preserve solid bodies and arena bounds across mixed inputs', () => {
  let fight = createFight(), seed = 73;
  for (let tick = 0; tick < 12000; tick++) {
    if (fight.ended) fight = createFight();
    if (!(tick % 9)) seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    stepFight(fight, seed & 127, (seed >>> 12) & 127);
    const [a, b] = fight.fighters;
    for (const f of [a, b]) assert.ok(f.x >= 48 && f.x <= 912 && f.y <= 426);
    if (Math.abs(a.y-b.y) < 85) assert.ok(Math.abs(a.x-b.x) >= 75 - 0.001);
  }
});

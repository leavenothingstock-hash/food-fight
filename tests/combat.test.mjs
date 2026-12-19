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
const LEFT = 1, RIGHT = 2, JUMP = 4, PUNCH = 8, HEAVY = 16, SPECIAL = 32, BLOCK = 64, DOWN = 128;
const actions = mask => Array.from({ length: 8 }, (_, bit) => (mask >> bit) & 1);
const advance = (state, ticks, a = 0, b = 0) => {
  for (let i = 0; i < ticks; i++) stepFight(state, a, b);
};

test('every button mask matches the cabinet input array from either seat', () => {
  const digital = createFight(), local = createFight();
  advance(digital, 80);
  advance(local, 80);
  for (let i = 0; i < 256; i++) {
    const left = (i * 37) % 256, right = (i * 71) % 256;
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

test('simultaneous lethal shots draw in either insertion order, including at the bell', () => {
  for (const first of [0, 1]) {
    const state = createFight();
    advance(state, 80);
    state.timer = 1;
    state.clock = 59;
    for (const f of state.fighters) f.hp = 1;
    for (const id of [1 - first, first]) {
      const vx = id ? -8 : 8;
      state.projectiles.push({ id, x: state.fighters[1 - id].x - vx, vx, y: 326, life: 1 });
    }
    stepFight(state);
    assert.equal(state.timer, 0);
    assert.equal(state.projectiles.length, 0);
    assert.equal(state.notice, 'DRAW!');
    assert.ok(state.fighters.every(f => f.hp === 0 && f.score === 0));
    advance(state, 150);
    assert.equal(state.round, 2);
    assert.ok(state.fighters.every(f => f.hp === 100 && f.score === 0));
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
  for (const guard of [0, BLOCK, DOWN, DOWN | BLOCK]) {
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
      assert.equal(defender.hp, guard & BLOCK ? 97 : 87);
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
    stepFight(fight, seed & 255, (seed >>> 12) & 255);
    const [a, b] = fight.fighters;
    for (const f of [a, b]) assert.ok(f.x >= 48 && f.x <= 912 && f.y <= 426);
    if (Math.abs(a.y-b.y) < 85) assert.ok(Math.abs(a.x-b.x) >= 75 - 0.001);
  }
});

test('both players holding Special at contact now earn a double knockout', () => {
  const fight = createFight();
  advance(fight, 80 + 55, RIGHT, LEFT);
  for (let i = 0; !fight.roundComplete && i < 700; i++) {
    stepFight(fight, SPECIAL, SPECIAL);
    assert.equal(fight.fighters[0].hp, fight.fighters[1].hp);
  }
  assert.equal(fight.notice, 'DRAW!');
  assert.ok(fight.fighters.every(f => !f.hp && !f.score));
});

test('a shot already in flight can trade with a punch and a guard can break the tie', () => {
  for (const shooter of [0, 1]) {
    const state = createFight();
    advance(state, 80 + 55, RIGHT, LEFT);
    const [a, b] = state.fighters;
    a.hp = b.hp = 7;
    advance(state, 5, shooter ? PUNCH : 0, shooter ? 0 : PUNCH);
    const vx = shooter ? -8 : 8;
    state.projectiles.push({ id: shooter, x: state.fighters[1 - shooter].x - vx, y: 321, vx, life: 1 });
    const guarded = JSON.parse(JSON.stringify(state));
    stepFight(state);
    assert.equal(state.notice, 'DRAW!');
    assert.ok(state.fighters.every(f => !f.hp && !f.score));
    stepFight(guarded, shooter ? 0 : BLOCK, shooter ? BLOCK : 0);
    assert.equal(guarded.fighters[shooter].hp, 5);
    assert.equal(guarded.fighters[shooter].score, 1);
    assert.equal(guarded.fighters[1 - shooter].hp, 0);
  }
});

test('ducking slips either high shot and the fighter must stay down until it clears', () => {
  for (const shooter of [0, 1]) {
    const fight = createFight();
    advance(fight, 80);
    stepFight(fight, shooter ? 0 : SPECIAL, shooter ? SPECIAL : 0);
    advance(fight, 70);
    assert.equal(fight.projectiles.length, 1);
    const early = structuredClone(fight);
    stepFight(early, shooter ? DOWN : 0, shooter ? 0 : DOWN);
    stepFight(early);
    assert.equal(early.fighters[1 - shooter].hp, 90);
    for (const defense of [DOWN, DOWN | BLOCK, DOWN | PUNCH, DOWN | HEAVY]) {
      const duck = structuredClone(fight);
      advance(duck, 16, shooter ? defense : 0, shooter ? 0 : defense);
      const target = duck.fighters[1 - shooter];
      assert.ok(target.crouch);
      assert.equal(target.block, !!(defense & BLOCK));
      assert.equal(target.hp, 100);
      advance(duck, 60);
      assert.equal(duck.projectiles.length, 0);
      assert.equal(target.crouch, false);
      assert.equal(target.hp, 100);
    }
  }
});

test('low jabs, sweeps and jumping strikes have distinct guard and dodge counters on either seat', () => {
  for (const attack of [
    [DOWN | PUNCH, 'low', 7, 6], [DOWN | HEAVY, 'sweep', 15, 14],
    [JUMP | PUNCH, 'overhead', 9, 11], [JUMP | HEAVY, 'overhead', 9, 11],
  ]) {
    const [move, name, impact, damage] = attack;
    const high = name === 'overhead';
    for (const i of [0, 1]) {
      for (const guard of [0, BLOCK, DOWN, BLOCK | DOWN, ...(high ? [] : [JUMP])]) {
        const fight = createFight();
        advance(fight, 80 + 55, RIGHT, LEFT);
        const f = fight.fighters[i], enemy = fight.fighters[1 - i];
        // Tap the attack once and hold the defense.
        stepFight(fight, i ? guard : move, i ? move : guard);
        advance(fight, impact - 2, i ? guard : 0, i ? 0 : guard);
        assert.equal(f.attack, name);
        assert.equal(f.crouch, !high);
        assert.equal(enemy.hp, 100);
        const copy = JSON.parse(JSON.stringify(fight));
        for (const state of [fight, copy]) stepFight(state, i ? guard : 0, i ? 0 : guard);
        assert.deepEqual(structuredClone(fight), copy);
        const guarded = high ? guard === BLOCK : guard === (BLOCK | DOWN);
        const lost = guard === JUMP ? 0 : guarded ? Math.ceil(damage / 5) : damage;
        assert.equal(enemy.hp, 100 - lost, name + ' vs mask ' + guard);
        assert.equal(enemy.block, guarded);
      }
    }
  }
});

test('down holds position, releases to a buffered escape and never turns a jump into a low attack', () => {
  for (const i of [0, 1]) {
    const state = createFight();
    advance(state, 80);
    const [a,b] = state.fighters;
    a.x = i ? 837 : 48;
    b.x = a.x + 75;
    const f = state.fighters[i];
    const move = i ? LEFT : RIGHT;
    const start = f.x;
    const tick = mask => stepFight(state, i ? DOWN | BLOCK : mask, i ? mask : DOWN | BLOCK);
    for (let j = 0; j < 10; j++) tick(move | DOWN);
    assert.equal(f.x, start);
    assert.equal(f.walking, false);
    assert.ok(f.crouch);
    tick(move | DOWN | BLOCK | JUMP);
    assert.ok(f.crouch && f.block);
    tick(move | DOWN);
    assert.ok(f.y < 426 && !f.crouch);
    for (let j = 0; j < 44; j++) tick(move);
    assert.ok(a.x > b.x);
    tick(JUMP | DOWN | HEAVY);
    assert.equal(f.attack, 'overhead');
    assert.equal(f.crouch, false);
  }
});

test('the computer reacts to delayed observations and keeps its seed and plans across a save', () => {
  const normal = createFight();
  assert.equal(normal.difficulty, 'normal');
  advance(normal, 80);
  const copy = structuredClone(normal);
  // Two different openings are indistinguishable until the response delay.
  advance(normal, 12, SPECIAL, null);
  advance(copy, 12, RIGHT, null);
  assert.deepEqual(structuredClone(normal.fighters[1]), copy.fighters[1]);
  assert.equal(normal.cpu.last, '');
  stepFight(normal, SPECIAL, null);
  assert.equal(normal.cpu.last, 'special');
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const state = createFight(difficulty, 9834);
    advance(state, 163, SPECIAL, null);
    const saved = JSON.parse(JSON.stringify(state));
    for (const player of [RIGHT, BLOCK, DOWN | HEAVY, SPECIAL]) {
      advance(state, 145, player, null);
      advance(saved, 145, player, null);
    }
    assert.equal(JSON.stringify(state), JSON.stringify(saved));
  }
});

test('Normal and Hard punish repeated buttons, even when advancing', () => {
  for (const difficulty of ['normal', 'hard']) {
    for (const attack of [PUNCH, HEAVY, SPECIAL, DOWN | PUNCH, DOWN | HEAVY, RIGHT | PUNCH, RIGHT | HEAVY, RIGHT | SPECIAL]) {
      for (const start of [0, 17, 34, 60]) {
        const state = createFight(difficulty, start * 3151357 + 1535477);
        advance(state, 80 + start, 0, null);
        advance(state, 4800, attack, null);
        assert.equal(state.fighters[1].score, 2, difficulty + ' vs button ' + attack + ' on frame ' + start);
      }
    }
  }
});

test('a player can beat Normal by reading distance and varying the response', () => {
  let wins = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const state = createFight('normal', seed);
    for (let tick = 0; !state.ended && tick < 6000; tick++) {
      const [player, cpu] = state.fighters;
      const gap = Math.abs(player.x - cpu.x);
      stepFight(state, gap > 140 ? DOWN : gap < 104 ? PUNCH : HEAVY, null);
    }
    assert.ok(state.ended);
    if (state.fighters[0].score === 2) wins++;
  }
  assert.ok(wins > 0 && wins < 8, 'Different opponents must leave openings and challenge the player');
});

test('switching guard height works through the last tick before impact', () => {
  for (const [move, high, impact] of [[DOWN | HEAVY, false, 15], [JUMP | PUNCH, true, 9]]) {
    const fight = createFight();
    advance(fight, 80 + 55, RIGHT, LEFT);
    advance(fight, impact - 1, move, high ? DOWN | BLOCK : BLOCK);
    const late = structuredClone(fight);
    stepFight(fight, 0, high ? BLOCK : DOWN | BLOCK);
    stepFight(late, 0, high ? DOWN | BLOCK : BLOCK);
    stepFight(late, 0, high ? BLOCK : DOWN | BLOCK);
    assert.equal(fight.fighters[1].hp, 97);
    assert.ok(fight.fighters[1].block);
    assert.equal(late.fighters[1].hp, high ? 89 : 86);
    assert.equal(late.fighters[1].block, false);
  }
});

test('a missed sweep leaves time to punish it before another attack', () => {
  const fight = createFight();
  advance(fight, 80);
  const [left, right] = fight.fighters;
  left.x = 320;
  right.x = 470;
  advance(fight, 15, DOWN | HEAVY);
  assert.equal(right.hp, 100);
  advance(fight, 10, BLOCK, LEFT);
  advance(fight, 13, BLOCK, HEAVY);
  assert.equal(left.hp, 87);
  assert.equal(left.attack, '');
  assert.equal(fight.cpu, null);
});

test('difficulty changes timing and tactics without increasing damage or health', () => {
  for (const [difficulty, delay] of [['easy', 22], ['normal', 12], ['hard', 10]]) {
    const fight = createFight(difficulty);
    advance(fight, 80 + delay - 1, 0, null);
    assert.ok(fight.fighters.every(f => f.hp === 100 && f.x === (f.id ? 740 : 220)));
    assert.equal(fight.cpu.wait, 0);
    stepFight(fight, 0, null);
    assert.ok(fight.cpu.wait > 0);
    fight.fighters[0].x = 655;
    advance(fight, 14, 0, HEAVY);
    assert.equal(fight.fighters[0].hp, 87);
  }
});

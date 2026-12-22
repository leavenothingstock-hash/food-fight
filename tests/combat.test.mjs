import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Load the same classic script as the offline game, with no DOM, clock or RNG.
const source = readFileSync(new URL('../playtest/combat.js', import.meta.url), 'utf8');
const { createFight, stepFight, createTraining, fightAttack } = runInNewContext(
  'Date = undefined; Math.random = () => { throw Error("random combat"); };\n' +
  source + '\n({createFight, stepFight, createTraining, fightAttack});',
);
const LEFT = 1, RIGHT = 2, JUMP = 4, PUNCH = 8, HEAVY = 16, SPECIAL = 32, BLOCK = 64, DOWN = 128;
const ULTIMATE = 256;
const actions = mask => Array.from({ length: 9 }, (_, bit) => (mask >> bit) & 1);
const advance = (state, ticks, a = 0, b = 0) => {
  for (let i = 0; i < ticks; i++) stepFight(state, a, b);
};

test('every button mask matches the cabinet input array from either seat', () => {
  const digital = createFight(), local = createFight();
  advance(digital, 80);
  advance(local, 80);
  for (let i = 0; i < 512; i++) {
    const left = (i * 37) % 512, right = (i * 71) % 512;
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
    stepFight(fight, seed & 511, (seed >>> 12) & 511);
    const [a, b] = fight.fighters;
    for (const f of [a, b]) {
      assert.ok(f.x >= 48 && f.x <= 912 && f.y <= 426);
      assert.ok(Number.isInteger(f.meter) && f.meter >= 0 && f.meter <= 100);
    }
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

test('each fighter has two distinct techniques with guard counters and replayable movement', () => {
  for (const [id, mask, move, impact, damage, lowGuard] of [
    [0, DOWN | SPECIAL, 'blast', 12, 12, true],
    [1, DOWN | SPECIAL, 'uppercut', 10, 15, false],
    [0, JUMP | SPECIAL, 'dive', 12, 14, false],
    [1, JUMP | SPECIAL, 'surge', 10, 12, false],
  ]) {
    for (const dummy of ['idle', 'block', 'low']) {
      const state = createTraining(id, dummy);
      const self = state.fighters[id], rival = state.fighters[1 - id];
      const blocked = dummy === 'block' || (dummy === 'low' && lowGuard);
      assert.equal(fightAttack(id, false, SPECIAL), 'special');
      assert.equal(fightAttack(id, !!(mask & JUMP), actions(mask)), move);
      stepFight(state, mask, null);
      assert.equal(self.attack, move);
      advance(state, impact - 2);
      assert.equal(rival.hp, 100);
      const copy = JSON.parse(JSON.stringify(state));
      stepFight(state);
      stepFight(copy);
      assert.deepEqual(structuredClone(state), copy);
      assert.equal(state.training.lastAttack, move);
      assert.equal(self.combo, blocked ? 0 : 1);
      assert.equal(rival.hp, 100 - (blocked ? Math.ceil(damage / 5) : damage));
      assert.equal(rival.block, blocked);
      if (move === 'blast' && !blocked) assert.ok(rival.vx > 8);
      if (move === 'uppercut' && !blocked) assert.ok(rival.vy < -8);
      assert.equal(state.projectiles.length, 0);
    }
  }
});

test('aerial attacks close distance, stop at contact and can be intercepted', () => {
  for (const id of [0,1]) {
    for (const delay of [0, 7, 16, 30]) {
      const state = createTraining(id);
      state.fighters[0].x = 360;
      state.fighters[1].x = 550;
      const rival = state.fighters[1 - id], anchor = rival.x;
      advance(state, delay, JUMP);
      stepFight(state, delay ? SPECIAL : JUMP | SPECIAL);
      advance(state, id ? 9 : 11);
      assert.ok(rival.hp < 100);
      assert.equal(rival.x, anchor);
      assert.ok(state.fighters[1].x - state.fighters[0].x >= 75);
    }
  }
  const air = createTraining(1, 'jump');
  stepFight(air, DOWN | SPECIAL);
  advance(air, 9);
  assert.ok(air.fighters[0].y < 340);
  assert.equal(air.fighters[0].hp, 85);
  const miss = createTraining(0, 'jump');
  stepFight(miss, DOWN | SPECIAL);
  advance(miss, 11);
  assert.equal(miss.fighters[1].hp, 100);
});

test('a fresh heavy or crouch special after a close jab links through real hitstun', () => {
  for (const id of [0, 1]) {
    for (const delay of [1, 5, 9, 15]) {
      for (const follow of [HEAVY, DOWN | SPECIAL]) {
        const state = createTraining(id);
        const f = state.fighters[id];
        advance(state, delay, PUNCH);
        stepFight(state, follow);
        if (delay < 6) advance(state, 5 - delay); // The jab has to land first.
        state.training.dummy = 'block'; // Guard as soon as hitstun allows.
        const snapshot = structuredClone(state);
        advance(state, 30);
        advance(snapshot, 30);
        assert.deepEqual(structuredClone(state), snapshot);
        const damage = 7 + (follow === HEAVY ? 13 : id ? 15 : 12);
        assert.equal(f.combo, 2);
        assert.equal(f.comboDamage, damage);
        assert.equal(state.training.totalDamage, damage);
        assert.equal(state.training.lastDamage, damage - 7);
        advance(state, f.comboTicks);
        assert.equal(f.combo + f.comboDamage, 0);
        assert.equal(f.bestCombo, 2);
      }
    }
  }
});

test('blocking, missing, holding and hitting after recovery never earn a jab link', () => {
  for (const dummy of ['idle', 'block', 'low', 'shoot']) {
    const state = createTraining(0, dummy);
    const player = state.fighters[0];
    const blocked = dummy === 'block' || dummy === 'low';
    advance(state, 10, PUNCH);
    if (dummy !== 'idle') stepFight(state, HEAVY);
    advance(state, 14);
    assert.equal(player.attack, 'light');
    assert.equal(player.combo, dummy === 'idle' ? 1 : 0);
    if (blocked) assert.equal(state.training.lastDamage, 2);
    if (dummy === 'idle') {
      advance(state, 12);
      advance(state, 13, HEAVY);
      assert.equal(player.combo, 1);
      assert.equal(player.comboDamage, 13);
    }
    advance(state, 300, PUNCH | HEAVY);
    assert.ok(player.bestCombo <= 1);
  }
});

test('training restores health, resets on knockout and never awards points or times out', () => {
  for (const id of [0, 1]) {
    const state = createTraining(id);
    const [me, target] = [state.fighters[id], state.fighters[1 - id]];
    advance(state, 13, HEAVY);
    assert.equal(target.hp, 87);
    advance(state, 120);
    assert.equal(target.hp, 100);
    target.hp = 4;
    advance(state, 13, HEAVY);
    assert.equal(target.hp, 0);
    assert.equal(state.training.totalDamage, 17);
    advance(state, 30);
    assert.equal(target.hp, 100);
    assert.equal(Math.abs(me.x - target.x), 90);
    assert.equal(me.bestCombo, 1);
    assert.equal(state.training.lastAttack, 'heavy');
    state.training.dummy = 'shoot';
    advance(state, 60 * 120, 0, null);
    assert.equal(state.ended, false);
    assert.equal(state.timer, 99);
    assert.equal(state.round, 1);
    assert.equal(me.score + target.score, 0);
    assert.equal(state.training.totalDamage, 17);
  }
});

test('a resumed pre-combo fight counts future hits even when the saved opponent was already stunned', () => {
  const state = createFight();
  advance(state, 80 + 55, RIGHT, LEFT);
  advance(state, 6, PUNCH);
  const [a, b] = state.fighters;
  for (const fighter of [a, b]) {
    for (const key of ['combo', 'comboDamage', 'comboTicks', 'bestCombo', 'connected', 'follow', 'heldAttack']) {
      delete fighter[key];
    }
  }
  state.projectiles.push({ id: 0, x: b.x - 8, vx: 8, y: 321, life: 1 });
  stepFight(state);
  assert.equal(a.combo, 1);
  assert.equal(a.comboDamage, 10);
  assert.equal(a.bestCombo, 1);
  assert.equal(b.bestCombo, 0);
  assert.deepEqual(structuredClone(state), JSON.parse(JSON.stringify(state)));
});

test('a trade breaks jab follow-ups, while a shot and jab hitting the same defender count together', () => {
  const state = createFight();
  advance(state, 80 + 55, RIGHT, LEFT);
  const [a, b] = state.fighters;
  advance(state, 5, PUNCH, PUNCH);
  const oneSided = structuredClone(state);
  oneSided.fighters[1].attack = '';
  oneSided.projectiles.push({ id: 0, x: b.x - 8, vx: 8, y: 321, life: 1 });
  stepFight(oneSided);
  assert.equal(oneSided.fighters[0].combo, 2);
  assert.equal(oneSided.fighters[0].comboDamage, 17);
  stepFight(state, HEAVY, HEAVY);
  advance(state, 30);
  for (const f of [a,b]) {
    assert.equal(f.hp, 93);
    assert.equal(f.connected, false);
    assert.equal(f.follow, '');
    assert.equal(f.combo, 1);
  }
});

function duel(gap = 90) {
  const state = createFight();
  advance(state, 80);
  state.fighters[0].x = 480 - gap / 2;
  state.fighters[1].x = 480 + gap / 2;
  return state;
}

test('charge comes from hits, defense and damage taken, caps at 100 and resets each round', () => {
  for (const id of [0, 1]) {
    const state = duel();
    const f = state.fighters[id], rival = state.fighters[1-id];
    const tick = (mask, defense = 0) => stepFight(state, id ? defense : mask, id ? mask : defense);
    assert.deepEqual([f.meter, rival.meter], [0, 0]);
    for (let t = 0; t < 40; t++) tick(t ? 0 : PUNCH, BLOCK);
    assert.deepEqual([f.meter, rival.meter], [0, 5]);
    for (let t = 0; t < 55; t++) tick(t ? 0 : HEAVY);
    assert.deepEqual([f.meter, rival.meter], [26, 18]);
    for (let t = 0; t < 55; t++) tick(t ? 0 : PUNCH); // Pushed past reach.
    assert.deepEqual([f.meter, rival.meter], [26, 18]);
    for (let t = 0; t < 250; t++) tick(SPECIAL);
    assert.equal(f.meter, 100);
    assert.ok(rival.meter > 18);
    assert.ok(rival.hp > 0);
    state.timer = 1;
    state.clock = 59;
    advance(state, 151);
    assert.equal(state.round, 2);
    assert.deepEqual([f.meter, rival.meter], [0, 0]);
  }
});

test('Ultimate needs full charge, ground and a fresh button, including after jump and guard', () => {
  for (const id of [0, 1]) {
    const name = id ? 'scoville' : 'license';
    const state = duel();
    const f = state.fighters[id];
    const tick = mask => stepFight(state, id ? 0 : mask, id ? mask : 0);
    f.meter = 99;
    assert.equal(fightAttack(id, false, ULTIMATE, 99), '');
    assert.equal(fightAttack(id, true, ULTIMATE, 100), '');
    assert.equal(fightAttack(id, false, actions(ULTIMATE), 100), name);
    tick(ULTIMATE);
    assert.equal(f.attack, '');
    f.meter = 100;
    tick(ULTIMATE);
    assert.equal(f.attack, '');
    tick(0);
    tick(BLOCK | ULTIMATE);
    tick(ULTIMATE);
    assert.equal(f.attack, '');
    tick(0);
    tick(JUMP | ULTIMATE);
    for (let t = 0; t < 50; t++) tick(ULTIMATE);
    assert.equal(f.attack, '');
    assert.equal(f.meter, 100);
    tick(0);
    tick(ULTIMATE);
    assert.equal(f.attack, name);
    assert.equal(f.meter, 0);
  }
});

test('each Ultimate has three timed hits, guard chip and recovery, including mid-sequence saves', () => {
  for (const [id,name,times,damage,last] of [
    [0,'license',[22,32,42],[8,8,12],78],
    [1,'scoville',[17,25,33],[9,9,14],74],
  ]) {
    for (const guard of [0, BLOCK, DOWN | BLOCK]) {
      const state = duel(id ? 305 : 550);
      const [me, target] = [state.fighters[id], state.fighters[1-id]];
      me.meter = 100;
      let expected = 0, count = 0, restored;
      for (let t = 1; t <= last + 1; t++) {
        const input = id ? [guard, ULTIMATE] : [ULTIMATE, guard];
        stepFight(state, ...input);
        if (restored) {
          stepFight(restored, ...input);
          assert.deepEqual(structuredClone(state), restored);
        }
        if (t === times[0]) restored = JSON.parse(JSON.stringify(state));
        if (times.includes(t)) {
          const base = damage[count++];
          expected += guard ? Math.ceil(base / 5) : base;
        }
        assert.equal(me.attack, t > last ? '' : name);
        assert.equal(target.hp, 100 - expected);
        assert.equal(target.meter, guard ? 5 * count : expected);
        assert.equal(me.meter, 0);
        assert.equal(me.combo, guard ? 0 : count);
        assert.equal(me.comboDamage, guard ? 0 : expected);
      }
      assert.ok(me.cd > 0);
    }
  }
});

test('an Ultimate can miss, be jumped, be interrupted or trade with a lethal shot', () => {
  for (const id of [0,1]) {
    const startup = id ? 17 : 22;
    for (const defense of ['far', 'jump', 'punch', 'trade']) {
      const state = duel(defense === 'far' ? 700 : 90);
      const f = state.fighters[id], rival = state.fighters[1-id];
      if (defense === 'trade') f.hp = rival.hp = 8;
      f.meter = 100;
      for (let t = 1; t <= 48; t++) {
        if (t === startup && defense === 'trade') {
          state.projectiles.push({ x: f.x + f.face * 8, y: 320, id: rival.id, vx: -f.face * 8, life: 1 });
        }
        const counter = defense === 'jump' && t === startup - 9 ? JUMP :
          defense === 'punch' && t === 4 ? PUNCH : 0;
        stepFight(state, id ? counter : ULTIMATE, id ? ULTIMATE : counter);
      }
      if (defense === 'trade') {
        assert.equal(state.notice, 'DRAW!');
        assert.equal(f.hp + rival.hp, 0);
        assert.equal(f.comboDamage, 8);
      } else {
        assert.equal(rival.hp, 100);
        assert.equal(f.meter, defense === 'punch' ? 7 : 0);
        if (defense === 'punch') assert.equal(f.attack, '');
      }
    }
  }
});

test('training offers unlimited Ultimates but holding one never repeats it or earns combo goals', () => {
  for (const id of [0,1]) {
    const state = createTraining(id);
    const f = state.fighters[id], target = state.fighters[1-id];
    const dealt = id ? 32 : 28;
    assert.equal(f.meter, 100);
    advance(state, 110, ULTIMATE);
    assert.equal(f.meter, 100);
    assert.equal(f.bestCombo, 3);
    assert.equal(target.hp, 100 - dealt);
    assert.equal(state.training.lastAttack, id ? 'scoville' : 'license');
    assert.equal(state.training.pair || state.training.triple, false);
    stepFight(state);
    target.hp = 1;
    advance(state, 200, ULTIMATE);
    assert.equal(state.training.totalDamage, dealt + 1);
    assert.equal(f.meter, 100);
    assert.equal(target.hp, 100);
    assert.equal(f.attack, '');
  }
});

test('two fresh punches into Heavy work on either side, even buffered before the first impact', () => {
  for (const id of [0,1]) {
    for (const gap of [75,90,114]) {
      for (const [second,third] of [[2,3],[6,12],[8,16],[10,20],[15,30]]) {
        const state = createTraining(id);
        const f = state.fighters[id], rival = state.fighters[1-id];
        rival.x = f.x + gap * f.face;
        let copy;
        for (let tick = 0; tick < 46; tick++) {
          const mask = !tick || tick === second ? PUNCH : tick === third ? HEAVY : 0;
          stepFight(state, mask);
          if (copy) {
            stepFight(copy, mask);
            assert.deepEqual(structuredClone(state), copy);
          }
          if (tick === third) copy = JSON.parse(JSON.stringify(state));
          if (tick === 5) {
            state.training.dummy = 'block'; // Block any gap in the combo.
            if (copy) copy.training.dummy = 'block';
          }
        }
        assert.deepEqual([f.combo, f.comboDamage, rival.hp], [3, 27, 73]);
        assert.ok(state.training.pair && state.training.triple);
      }
    }
  }
});

test('quick taps never cancel a miss or block, and another Punch cannot chain forever', () => {
  for (const dummy of ['idle', 'shoot', 'low', 'block']) {
    for (const last of [PUNCH, HEAVY]) {
      const state = createTraining(0, dummy);
      for (let t = 0; t < 28; t++) stepFight(state, !t || t === 2 ? PUNCH : t === 4 ? last : 0);
      const f = state.fighters[0];
      if (dummy === 'idle') {
        assert.equal(f.combo, last === HEAVY ? 3 : 2);
        assert.equal(state.training.triple, last === HEAVY);
      } else {
        assert.equal(f.combo, 0);
        assert.equal(f.attack, 'light');
        assert.equal(f.t, 28);
        assert.equal(state.training.pair || state.training.triple, false);
      }
    }
  }
  const held = createTraining();
  advance(held, 8, PUNCH);
  advance(held, 22, PUNCH | HEAVY);
  assert.equal(held.fighters[0].combo, 2);
  assert.ok(held.training.pair && !held.training.triple);
});

test('the computer plays its charged firestorm only when in reach, with no free meter', () => {
  for (const difficulty of ['easy','normal','hard']) {
    const state = duel(240);
    state.difficulty = difficulty;
    const cpu = state.fighters[1];
    cpu.meter = 100;
    advance(state, 60, 0, null);
    if (difficulty === 'easy') assert.equal(cpu.meter, 100);
    else {
      assert.equal(cpu.attack, 'scoville');
      assert.equal(cpu.meter, 0);
      assert.equal(state.fighters[0].hp, 68);
    }
  }
});

test('a room saved before power meters can resume in the middle of a linked jab', () => {
  const state = duel();
  advance(state, 4, PUNCH);
  stepFight(state, HEAVY);
  for (const f of state.fighters) {
    delete f.meter;
    delete f.link;
    delete f.queuedHeavy;
  }
  const copy = structuredClone(state);
  advance(copy, 23);
  const [me, rival] = copy.fighters;
  assert.deepEqual([me.combo, me.meter, rival.meter], [2, 40, 20]);
  assert.deepEqual(copy, JSON.parse(JSON.stringify(copy)));
});

// Uneven presses, repeatable from a seed. No player jumps like a metronome.
const uneven = (seed, tick, period) => {
  const roll = Math.imul(Math.floor(tick / period) + seed * 7919 + 1, 2654435761) >>> 8;
  const since = tick % period - roll % 6;
  return since >= 0 && since < 4;
};
const jumpIns = {
  heavy: (tick, seed, me, rival) => me.y < 426 ? (Math.abs(rival.x - me.x) < 122 ? HEAVY : 0) :
    uneven(seed, tick, 14) ? JUMP : 0,
  special: (tick, seed) => (uneven(seed, tick, 14) ? JUMP : 0) | (uneven(seed, tick + 7, 14) ? SPECIAL : 0),
  dive: (tick, seed, me) => me.y < 426 ? (me.vy > -7 ? SPECIAL : 0) : uneven(seed, tick, 14) ? JUMP : 0,
};
function winsAgainstComputer(difficulty, seat, plan, matches = 8) {
  let wins = 0;
  for (let seed = 0; seed < matches; seed++) {
    const fight = createFight(difficulty, seed * 7919 + 13);
    for (let tick = 0; tick < 36000 && !fight.ended; tick++) {
      const me = fight.fighters[seat], rival = fight.fighters[1 - seat];
      const mask = (me.x < rival.x ? RIGHT : LEFT) | plan(tick, seed, me, rival);
      stepFight(fight, seat ? null : mask, seat ? mask : null);
    }
    assert.equal(fight.ended, true);
    wins += Number(fight.fighters[seat].score === 2);
  }
  return wins;
}

test('jumping in with the same strike loses on Hard, which is never easier than Normal', () => {
  for (const seat of [0, 1]) for (const [name, plan] of Object.entries(jumpIns)) {
    const [easy, normal, hard] = ['easy', 'normal', 'hard'].map(level => winsAgainstComputer(level, seat, plan));
    const record = name + ' from seat ' + seat + ': ' + [easy, normal, hard];
    assert.ok(hard <= 1, record);
    assert.ok(hard <= normal && normal < easy, record);
    assert.ok(easy >= 7, 'Easy stays open to a first timer. ' + record);
  }
});

test('hopping in to jab low beats Easy, while Hard learns to duck behind its guard', () => {
  const hop = (tick, seed, me, rival) => me.y < 426 ? 0 : Math.abs(rival.x - me.x) < 100 ?
    DOWN | (uneven(seed, tick, 12) ? PUNCH : 0) : uneven(seed, tick, 14) ? JUMP : 0;
  for (const seat of [0, 1]) {
    const [easy, hard] = ['easy', 'hard'].map(level => winsAgainstComputer(level, seat, hop));
    assert.ok(easy === 8 && hard <= 4, 'Seat ' + seat + ': ' + [easy, hard]);
  }
});

test('dropping to Easy during a round never leaves the computer stuck behind its guard', () => {
  for (const level of ['normal', 'hard']) for (let seed = 0; seed < 12; seed++) {
    const fight = createFight(level, seed * 733 + 5);
    advance(fight, 230, RIGHT, null);
    advance(fight, 24, RIGHT | JUMP, null);
    if (fight.roundComplete) continue;
    fight.difficulty = 'easy';
    // Stand still. Easy should walk in and attack like any other opening.
    let guarded = 0, ticks = 0;
    for (; ticks < 600 && !fight.roundComplete; ticks++) {
      stepFight(fight, 0, null);
      guarded += Number(fight.fighters[1].block);
    }
    assert.ok(guarded < ticks / 4, level + ' ' + seed + ': guarded ' + guarded + ' of ' + ticks);
  }
});

test('landing first and sweeping beats a computer that stands and guards against jump-ins', () => {
  const fight = createFight('hard', 5);
  advance(fight, 80, 0, null);
  const [player, cpu] = fight.fighters;
  const place = () => {
    Object.assign(player, { x: 640, y: 426, vy: 0, hp: 100, attack: '', t: 0, cd: 0, stun: 0 });
    Object.assign(cpu, { x: 800, y: 426, vy: 0, hp: 100, attack: '', t: 0, cd: 0, stun: 0, block: false });
    fight.projectiles.length = 0;
  };
  // Teach it to expect a strike from the air.
  for (let i = 0; i < 8; i++) {
    place();
    for (let tick = 0; tick < 70; tick++) stepFight(fight, RIGHT | (tick ? 0 : JUMP) | (tick === 30 ? HEAVY : 0), null);
  }
  assert.ok(fight.cpu.dives >= 5);
  let guarded = 0, swept = 0;
  for (let i = 0; i < 12; i++) {
    place();
    let sweeping = false;
    for (let tick = 0; tick < 90 && cpu.hp === 100 && player.hp === 100; tick++) {
      const landed = tick > 2 && player.y === 426;
      if (landed && cpu.block && !cpu.crouch) sweeping = true;
      stepFight(fight, landed ? DOWN | (sweeping ? HEAVY : 0) : RIGHT | (tick ? 0 : JUMP), null);
    }
    guarded += Number(sweeping);
    swept += Number(cpu.hp < 100 && player.attack === 'sweep');
  }
  assert.ok(guarded >= 6 && swept >= guarded / 2, 'Guarded ' + guarded + ', swept ' + swept);
});

test('the computer fights a full match from either seat, even across an older mid-round save', () => {
  const plans = [
    (tick, me, rival) => (me.x < rival.x ? RIGHT : LEFT) | (tick % 40 < 5 ? HEAVY : 0),
    (tick, me, rival) => tick % 90 < 45 ? BLOCK : (me.x < rival.x ? RIGHT : LEFT) | (tick % 30 < 5 ? PUNCH : 0),
  ];
  for (const level of ['easy', 'normal', 'hard']) for (const seat of [0, 1]) for (const plan of plans) {
    const fight = createFight(level, 41);
    const play = (state, ticks) => {
      for (let i = 0; i < ticks && !state.ended; i++) {
        const mask = plan(i, state.fighters[seat], state.fighters[1 - seat]);
        stepFight(state, seat ? null : mask, seat ? mask : null);
      }
    };
    play(fight, 700);
    const copy = JSON.parse(JSON.stringify(fight));
    // Fights saved by the previous cabinet have none of these fields.
    const older = JSON.parse(JSON.stringify(fight));
    for (const key of ['expect', 'air', 'dives', 'alert', 'brake', 'punish', 'finish', 'wary', 'landed', 'lows']) delete older.cpu?.[key];
    for (const state of [fight, copy, older]) play(state, 30000);
    assert.equal(JSON.stringify(fight), JSON.stringify(copy));
    for (const state of [fight, older]) {
      assert.equal(state.ended, true);
      assert.ok(state.fighters.every(f => Number.isFinite(f.x) && Number.isFinite(f.hp)));
    }
  }
});

test('Dillin as the computer never answers a jump with Brine Blast, which cannot reach it', () => {
  let answered = 0;
  for (const level of ['easy', 'normal', 'hard']) for (let seed = 0; seed < 6; seed++) {
    const fight = createFight(level, seed * 733);
    let last = '', high = 0;
    for (let tick = 0; tick < 5000 && !fight.ended; tick++) {
      const [cpu, me] = fight.fighters;
      high = me.y < 380 ? high + 1 : 0;
      stepFight(fight, null, (cpu.x > me.x ? RIGHT : LEFT) | (uneven(seed, tick, 14) ? JUMP : 0));
      if (cpu.attack !== last && high > 22) answered += Number(cpu.attack === 'blast');
      last = cpu.attack;
    }
  }
  assert.equal(answered, 0);
});

test('each step of the ladder beats a button masher more often than the last', () => {
  // The same clumsy player meets every level: walk in, then press anything.
  const wins = level => {
    let won = 0, seed = 1;
    const roll = n => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 2 ** 32 * n);
    };
    for (let match = 0; match < 40; match++) {
      const state = createFight(level, match * 7919 + 13);
      let held = 0, left = 0;
      while (!state.ended) {
        const [a, b] = state.fighters;
        if (state.delay) held = left = 0;
        else if (left) left--;
        else if (held && held !== RIGHT && held !== LEFT) [held, left] = [0, 8];
        else if (Math.abs(a.x - b.x) > 120) [held, left] = [b.x > a.x ? RIGHT : LEFT, 5];
        else [held, left] = [[PUNCH, HEAVY, SPECIAL, DOWN | PUNCH, DOWN | HEAVY, JUMP, ULTIMATE][roll(7)], 2];
        stepFight(state, held, null);
      }
      won += state.fighters[0].score === 2;
    }
    return won;
  };
  const climb = ['easy', 'steady', 'sharp', 'normal', 'tough'].map(wins);
  // Nobody this clumsy gets past the last two often enough to rank them.
  for (let i = 1; i < 4; i++) assert.ok(climb[i] < climb[i - 1], climb.join(' '));
  assert.ok(climb[0] >= 36 && climb[1] >= 20 && climb[4] <= 4, climb.join(' '));
  // Anything else still plays as Normal.
  const [normal, odd] = ['normal', 'toString'].map(level => {
    const state = createFight(level, 5);
    advance(state, 900, RIGHT, null);
    return JSON.stringify({ ...state, difficulty: '' });
  });
  assert.equal(odd, normal);
});

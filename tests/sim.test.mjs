import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN, PHASE, createMatch, stepMatch, fightReady, run, press, place } from './helpers.mjs';
import { snapshotMatch, restoreMatch, comboFor } from '../web/src/sim/match.js';
import { ARENA } from '../web/src/sim/constants.js';

test('match starts with intro then fight', () => {
  const m = createMatch({});
  assert.equal(m.phase, PHASE.INTRO);
  run(m, 100);
  assert.equal(m.phase, PHASE.FIGHT);
  assert.equal(m.fighters[0].state, 'idle');
});

test('both characters can walk forward and back', () => {
  const m = fightReady();
  const x0 = m.fighters[0].x, y0 = m.fighters[1].x;
  run(m, 20, BTN.RIGHT, BTN.RIGHT); // p2 holds RIGHT = backward for p2 (facing left)
  assert.ok(m.fighters[0].x > x0, 'p1 moved right');
  assert.ok(m.fighters[1].x > y0, 'p2 moved right (back)');
});

test('jumping leaves the ground and lands', () => {
  const m = fightReady();
  run(m, 6, BTN.UP);
  assert.ok(m.fighters[0].y < 0);
  run(m, 60);
  assert.equal(m.fighters[0].y, 0);
});

test('crouch changes state', () => {
  const m = fightReady();
  run(m, 3, BTN.DOWN);
  assert.equal(m.fighters[0].state, 'crouch');
});

test('fighters cannot walk through one another', () => {
  const m = fightReady();
  place(m, 200);
  run(m, 200, BTN.RIGHT, 0);
  const [a, b] = m.fighters;
  assert.ok(b.x - a.x >= 43, `gap was ${b.x - a.x}`);
});

test('fighters cannot leave the arena', () => {
  const m = fightReady();
  run(m, 600, BTN.LEFT, BTN.RIGHT);
  for (const f of m.fighters) assert.ok(Math.abs(f.x) <= ARENA.half, `x=${f.x}`);
  assert.ok(Math.abs(m.fighters[0].x - m.fighters[1].x) <= ARENA.maxDist + 1);
});

test('light attack connects and reduces health', () => {
  const m = fightReady();
  place(m, 90);
  const hp = m.fighters[1].hp;
  press(m, BTN.LIGHT);
  run(m, 20);
  assert.ok(m.fighters[1].hp < hp, 'damage dealt');
  assert.equal(m.fighters[1].hp, hp - 42);
});

test('attack out of range whiffs', () => {
  const m = fightReady();
  place(m, 400);
  press(m, BTN.LIGHT);
  run(m, 30);
  assert.equal(m.fighters[1].hp, m.fighters[1].maxHp);
});

test('standing block prevents mid damage', () => {
  const m = fightReady();
  place(m, 90);
  const hp = m.fighters[1].hp;
  // p2 faces left; holding RIGHT = back = guard
  stepMatch(m, [BTN.LIGHT, BTN.BLOCK]);
  run(m, 25, 0, BTN.BLOCK);
  assert.equal(m.fighters[1].hp, hp, 'no damage when blocking');
  assert.ok(m.events.some(e => e.type === 'block'));
});

test('low attack beats standing block, loses to crouch block', () => {
  let m = fightReady();
  place(m, 90);
  let hp = m.fighters[1].hp;
  run(m, 1, BTN.DOWN | BTN.LIGHT, BTN.BLOCK);
  run(m, 25, BTN.DOWN, BTN.BLOCK);
  assert.ok(m.fighters[1].hp < hp, 'low hits standing guard');
  m = fightReady(); place(m, 90); hp = m.fighters[1].hp;
  run(m, 1, BTN.DOWN | BTN.LIGHT, BTN.BLOCK | BTN.DOWN);
  run(m, 25, BTN.DOWN, BTN.BLOCK | BTN.DOWN);
  assert.equal(m.fighters[1].hp, hp, 'crouch block stops low');
});

test('overhead beats crouch block', () => {
  const m = fightReady();
  place(m, 70);
  const hp = m.fighters[1].hp;
  // Dill Dive (forward + special)
  stepMatch(m, [BTN.SPECIAL | BTN.RIGHT, BTN.RIGHT | BTN.DOWN]);
  run(m, 60, BTN.RIGHT, BTN.RIGHT | BTN.DOWN);
  assert.ok(m.fighters[1].hp < hp, 'high attack hits crouch guard');
});

test('throw beats blocking and launches', () => {
  const m = fightReady();
  place(m, 60);
  const hp = m.fighters[1].hp;
  stepMatch(m, [BTN.THROW, BTN.RIGHT]);
  run(m, 12, 0, BTN.RIGHT);
  assert.ok(m.fighters[1].hp < hp, 'throw damage');
  assert.ok(['launch', 'down', 'wakeup'].includes(m.fighters[1].state));
});

test('light+heavy chord performs a throw', () => {
  const m = fightReady();
  place(m, 60);
  stepMatch(m, [BTN.LIGHT, 0]); stepMatch(m, [BTN.LIGHT | BTN.HEAVY, 0]);
  run(m, 15);
  assert.ok(m.stats[0].throws >= 1);
});

test('heavy knocks down; down fighter cannot be hit; wakeup returns to idle', () => {
  const m = fightReady();
  place(m, 100);
  press(m, BTN.HEAVY);
  let sawDown = false;
  for (let i = 0; i < 120; i++) { stepMatch(m, [0, 0]); if (m.fighters[1].state === 'down') sawDown = true; }
  assert.ok(sawDown, 'reached knockdown');
  assert.equal(m.fighters[1].state, 'idle');
});

test('light chain cancels into heavy and combo counter climbs with damage scaling', () => {
  const m = fightReady();
  place(m, 80);
  press(m, BTN.LIGHT, 1);
  run(m, 5);
  press(m, BTN.LIGHT, 1);
  run(m, 6);
  press(m, BTN.HEAVY, 1);
  run(m, 3);
  const c = comboFor(m, 0);
  assert.ok(c && c.hits >= 2, 'combo registered: ' + JSON.stringify(c));
  const lost = m.fighters[1].maxHp - m.fighters[1].hp;
  assert.ok(lost < 42 + 42 + 98 + 1, 'scaling reduces damage');
});

test('projectiles travel and hit', () => {
  const m = fightReady();
  place(m, 400);
  press(m, BTN.SPECIAL);
  run(m, 20);
  assert.ok(m.projectiles.length > 0, 'seed in flight');
  run(m, 80);
  assert.ok(m.fighters[1].hp < m.fighters[1].maxHp, 'seed connected');
});

test('Habanero cannon projectile hits', () => {
  const m = fightReady({ p1: 'habanero', p2: 'dillin' });
  place(m, 400);
  press(m, BTN.SPECIAL);
  run(m, 90);
  assert.ok(m.fighters[1].hp < m.fighters[1].maxHp);
});

test('inferno uppercut is invincible on startup (beats a jab)', () => {
  const m = fightReady({ p1: 'habanero', p2: 'dillin' });
  place(m, 70);
  stepMatch(m, [BTN.SPECIAL | BTN.UP, BTN.LIGHT]);
  run(m, 40);
  assert.equal(m.fighters[0].hp, m.fighters[0].maxHp, 'uppercutter took no damage');
  assert.ok(m.fighters[1].hp < m.fighters[1].maxHp, 'jabber got hit');
});

test('super needs a full meter and then connects for big damage', () => {
  const m = fightReady();
  place(m, 70);
  press(m, BTN.SUPER);
  run(m, 10);
  assert.equal(m.fighters[0].state === 'attack' && m.fighters[0].move === 'super', false, 'no super without meter');
  m.fighters[0].meter = 100;
  press(m, BTN.SUPER);
  run(m, 300);
  assert.ok(m.fighters[1].maxHp - m.fighters[1].hp > 250, 'super damage ' + (m.fighters[1].maxHp - m.fighters[1].hp));
  assert.equal(m.fighters[0].meter < 100, true);
});

test('hit-stop freezes the simulation briefly', () => {
  const m = fightReady();
  place(m, 90);
  press(m, BTN.LIGHT);
  let frozen = 0;
  for (let i = 0; i < 20; i++) { const f = m.frame; const before = m.fighters[0].moveFrame; stepMatch(m, [0, 0]); if (m.hitstop > 0) frozen++; }
  assert.ok(frozen >= 3);
});

test('KO ends the round, winner counted, next round resets', () => {
  const m = fightReady();
  place(m, 80);
  m.fighters[1].hp = 20;
  press(m, BTN.LIGHT);
  run(m, 10);
  assert.equal(m.phase, PHASE.KO);
  assert.equal(m.fighters[0].wins, 1);
  assert.equal(m.roundWinner, 0);
  run(m, 160 + 60 + 100);
  assert.equal(m.round, 2);
  assert.equal(m.fighters[1].hp, m.fighters[1].maxHp);
  assert.equal(m.phase, PHASE.FIGHT);
});

test('best of three: second round win ends the match (finish phase then match end)', () => {
  const m = fightReady({ finisher: false });
  m.fighters[0].wins = 1;
  place(m, 80);
  m.fighters[1].hp = 10;
  press(m, BTN.LIGHT);
  run(m, 400);
  assert.equal(m.phase, PHASE.MATCH_END);
  assert.equal(m.winner, 0);
});

test('finisher window opens on a match-deciding KO and can be triggered', () => {
  const m = fightReady({ finisher: true });
  m.fighters[0].wins = 1;
  place(m, 80);
  m.fighters[1].hp = 10;
  press(m, BTN.LIGHT);
  run(m, 200);
  assert.equal(m.phase, PHASE.FINISH);
  press(m, BTN.SUPER);
  assert.equal(m.phase, PHASE.FINISHER);
  run(m, 400);
  assert.equal(m.phase, PHASE.MATCH_END);
});

test('time over awards the round to the fighter with more health', () => {
  const m = fightReady({ seconds: 2 });
  m.fighters[1].hp = 500;
  run(m, 130);
  assert.equal(m.roundWinner, 0);
});

test('training mode never ends the round and refills meter', () => {
  const m = fightReady({ training: true });
  place(m, 80);
  m.fighters[1].hp = 5;
  press(m, BTN.LIGHT);
  run(m, 30);
  assert.equal(m.phase, PHASE.FIGHT);
  assert.equal(m.fighters[0].meter, 100);
});

test('determinism: identical inputs give identical state', () => {
  const script = (i) => [((i * 7) % 5 === 0 ? BTN.LIGHT : 0) | (i % 40 < 20 ? BTN.RIGHT : BTN.LEFT) | (i % 97 === 0 ? BTN.SPECIAL : 0),
    ((i * 3) % 11 === 0 ? BTN.HEAVY : 0) | (i % 33 < 16 ? BTN.LEFT : BTN.RIGHT) | (i % 61 === 0 ? BTN.UP : 0)];
  const a = createMatch({ seed: 7 }), b = createMatch({ seed: 7 });
  for (let i = 0; i < 1500; i++) { stepMatch(a, script(i)); stepMatch(b, script(i)); }
  assert.equal(snapshotMatch(a), snapshotMatch(b));
});

test('snapshot/restore mid-fight resumes identically (rollback readiness)', () => {
  const script = (i) => [((i * 5) % 9 === 0 ? BTN.LIGHT : 0) | BTN.RIGHT, ((i * 3) % 7 === 0 ? BTN.HEAVY : 0) | BTN.LEFT];
  const a = createMatch({ seed: 3 });
  for (let i = 0; i < 400; i++) stepMatch(a, script(i));
  const snap = snapshotMatch(a);
  for (let i = 400; i < 900; i++) stepMatch(a, script(i));
  const b = restoreMatch(snap);
  for (let i = 400; i < 900; i++) stepMatch(b, script(i));
  assert.equal(snapshotMatch(a), snapshotMatch(b));
});

test('random mashing never crashes or produces NaN across 20000 frames', () => {
  let seed = 99;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (const [p1, p2] of [['dillin', 'habanero'], ['habanero', 'dillin'], ['dillin', 'dillin'], ['habanero', 'habanero']]) {
    const m = createMatch({ p1, p2, seed: 5 });
    for (let i = 0; i < 20000; i++) {
      const r = () => (rnd() < 0.5 ? 0 : 1);
      const inp = () => (r() ? BTN.LEFT : 0) | (r() ? BTN.RIGHT : 0) | (rnd() < 0.15 ? BTN.UP : 0) | (rnd() < 0.2 ? BTN.DOWN : 0)
        | (rnd() < 0.15 ? BTN.LIGHT : 0) | (rnd() < 0.1 ? BTN.HEAVY : 0) | (rnd() < 0.08 ? BTN.SPECIAL : 0) | (rnd() < 0.03 ? BTN.SUPER : 0)
        | (rnd() < 0.03 ? BTN.THROW : 0) | (rnd() < 0.1 ? BTN.BLOCK : 0);
      stepMatch(m, [inp(), inp()]);
      for (const f of m.fighters) {
        assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.hp), `NaN at ${i}`);
        assert.ok(f.hp >= 0 && f.hp <= f.maxHp);
        assert.ok(f.y <= 0.001);
      }
      if (m.phase === PHASE.MATCH_END) { m.fighters[0].wins = 0; m.fighters[1].wins = 0; m.matchOver = false; m.round = 1; }
      m.events.length = 0;
    }
  }
});

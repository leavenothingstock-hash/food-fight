/* Illustrated cabinet combat. One call to stepFight advances one 60 Hz tick.
 * State contains only data. Copy with structuredClone or save as JSON to resume.
 * All input sampling, frame timing, drawing and random particles live outside it.
 */
'use strict';

const FIGHT_ATTACK_IMPACT = Object.freeze({ light: 6, heavy: 13, special: 18 });
const FIGHT_FLOOR = 426;

function createFight() {
  const state = { fighters: [{ score: 0 }, { score: 0 }], projectiles: [], round: 1 };
  resetFightRound(state);
  return state;
}

function resetFightRound(state) {
  state.fighters.forEach((f, i) =>
    Object.assign(f, {
      id: i,
      x: i ? 740 : 220,
      y: FIGHT_FLOOR,
      vx: 0,
      vy: 0,
      walkDistance: 0,
      walking: false,
      jumpHeld: false,
      jumpBuffer: 0,
      hp: 100,
      face: i ? -1 : 1,
      attack: '',
      t: 0,
      stun: 0,
      block: false,
      cd: 0,
      ai: 0,
    }),
  );
  state.projectiles.length = 0;
  state.timer = 99;
  state.clock = 0;
  state.delay = 80;
  state.roundComplete = false;
  state.notice = 'ROUND ' + state.round;
  state.noticeTicks = 90;
  state.ended = false;
}

function finishFightRound(state) {
  const [a, b] = state.fighters;
  const winner = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
  if (winner) winner.score++;
  state.notice = winner
    ? (winner.id ? 'HERR HABANERO' : 'DOUBLE-O-DILL') + ' WINS!'
    : 'DRAW!';
  state.noticeTicks = 140;
  state.delay = 150;
  state.roundComplete = true;
  state.ended = winner?.score === 2;
  if (state.ended) state.notice = winner.id ? 'HABANERO REIGNS!' : 'LICENSE TO DILL!';
}

function fightActions(input) {
  // Local input arrays also carry analog stick strength. A digital input
  // uses bits 0 through 6 for left, right, jump, punch, heavy, special, block.
  if (Array.isArray(input)) return input;
  return [input & 1, (input >> 1) & 1, (input >> 2) & 1, (input >> 3) & 1,
    (input >> 4) & 1, (input >> 5) & 1, (input >> 6) & 1];
}

function computerActions(f, e) {
  f.ai++;
  const d = e.x - f.x, ad = Math.abs(d);
  return [
    ad > 90 && d < 0,
    ad > 90 && d > 0,
    // Jump to close distance or get out of a corner, not during a free hit.
    (ad > 130 || f.x < LEFT_EDGE + 85 || f.x > RIGHT_EDGE - 85) && f.ai % 180 === 0,
    ad < 95 && f.ai % 26 === 0,
    ad < 95 && f.ai % 67 === 0,
    ad > 160 && f.ai % 90 === 0,
    ad < 95 && f.ai % 70 < 15,
  ];
}

const LEFT_EDGE = 48, RIGHT_EDGE = 912, BODY_WIDTH = 75;
const limit = (v, low, high) => Math.max(low, Math.min(high, v));

function separateFighters(a, b, before) {
  if (Math.abs(a.x - b.x) >= BODY_WIDTH) return;
  const jumper = a.y < b.y ? a : b;
  const other = jumper === a ? b : a;
  const wasClear = Math.abs(before[0] - before[1]) >= BODY_WIDTH - 0.001;
  const roomBehind = before[jumper.id] < before[other.id]
    ? other.x <= RIGHT_EDGE - BODY_WIDTH : other.x >= LEFT_EDGE + BODY_WIDTH;
  if (Math.abs(a.y - b.y) >= 85 && (!wasClear || roomBehind)) return;
  if (!wasClear) {
    // An airborne fighter is dropping back into contact. Make room on the
    // landing side without displacing a stationary defender or crossing a wall.
    const side = Math.sign(jumper.x - other.x) || Math.sign(jumper.vx) || 1;
    const landing = other.x + side * BODY_WIDTH;
    jumper.x = landing < LEFT_EDGE || landing > RIGHT_EDGE
      ? other.x - side * BODY_WIDTH : landing;
    return;
  }
  const left = before[0] < before[1] ? a : b;
  const right = left === a ? b : a;
  // Limit each correction to that fighter's own approach. Splitting overlap
  // equally would let a player walk a motionless opponent across the arena.
  const contact = limit((left.x + right.x - BODY_WIDTH) / 2,
    Math.min(before[left.id], left.x), Math.max(before[right.id], right.x) - BODY_WIDTH);
  if (left.x > contact) left.vx = 0;
  if (right.x < contact + BODY_WIDTH) right.vx = 0;
  left.x = contact;
  right.x = contact + BODY_WIDTH;
}

// Pass null for the computer in the second seat. Optional burst events have
// no simulation state and can be skipped entirely when replaying inputs.
function stepFight(state, first = 0, second = 0, onBurst) {
  if (state.ended) return;
  if (state.noticeTicks) state.noticeTicks--;
  if (state.delay) {
    state.delay--;
    if (!state.delay && state.roundComplete) {
      state.round++;
      resetFightRound(state);
    }
    return;
  }
  if (++state.clock === 60) {
    state.clock = 0;
    if (--state.timer <= 0) return finishFightRound(state);
  }
  const { fighters, projectiles } = state;
  function hit(e, direction, id, damage) {
    const block = e.block && e.y === FIGHT_FLOOR;
    e.hp = Math.max(0, e.hp - (block ? Math.ceil(damage / 5) : damage));
    e.stun = block ? 7 : 15;
    e.vx = direction * (block ? 3 : 8);
    // A hit cancels a move that's still winding up. No delayed punches or
    // fireballs during recovery. Already launched projectiles stay in play.
    e.attack = '';
    e.t = 0;
    if (!block && damage > 10) e.vy = -4;
    onBurst?.(e.x, e.y - 104, block ? '#a4edff' : id ? '#ff824a' : '#e6ff82', 16);
  }

  // Both players commit inputs and move before checking either strike.
  // This makes last-frame blocks and simultaneous hits work from both sides.
  const [a, b] = fighters;
  const before = [a.x, b.x];
  const inputs = [fightActions(first), second === null ? computerActions(b, a) : fightActions(second)];
  fighters.forEach((f, i) => {
    const grounded = f.y === FIGHT_FLOOR;
    if (!f.attack) f.face = before[1-i] > before[i] ? 1 : -1;
    const input = inputs[i];
    if (f.stun) f.stun--;
    if (f.cd) f.cd--;
    f.jumpBuffer = input[2] && !f.jumpHeld ? 7 : Math.max(0, f.jumpBuffer - 1);
    f.jumpHeld = Boolean(input[2]);
    // Keep showing the guard during block stun. A late block cannot undo a hit.
    if (!f.stun) {
      f.block = Boolean(input[6] && !f.attack && grounded);
      const target = f.attack || f.block ? 0 : (input[1] - input[0]) * (grounded ? 4.5 : 6.3);
      const acceleration = grounded ? (target ? 1.4 : 1.9) : 0.95;
      f.vx += limit(target - f.vx, -acceleration, acceleration);
      if (f.jumpBuffer && grounded && !f.attack && !f.block) {
        f.vy = -15.4;
        f.jumpBuffer = 0;
      }
      if (!f.attack && !f.cd && !f.block) {
        const name = input[5] ? 'special' : input[4] ? 'heavy' : input[3] ? 'light' : null;
        if (name) {
          f.attack = name;
          f.t = 0;
        }
      }
    } else f.vx *= 0.82;
    if (f.attack && ++f.t > FIGHT_ATTACK_IMPACT[f.attack] + 23) {
      f.attack = '';
      f.cd = 7;
    }
    f.vy += 0.8;
    f.y = Math.min(FIGHT_FLOOR, f.y + f.vy);
    if (f.y === FIGHT_FLOOR && f.vy > 0) f.vy = 0;
    f.x = limit(f.x + f.vx, LEFT_EDGE, RIGHT_EDGE);
  });
  separateFighters(a, b, before);
  const strikes = [];
  for (const f of fighters) {
    const e = fighters[1 - f.id];
    if (!f.attack) f.face = e.x > f.x ? 1 : -1;
    if (f.t !== FIGHT_ATTACK_IMPACT[f.attack]) continue;
    if (f.attack === 'special') {
      const x = f.x + f.face * 44, y = f.y - 105;
      projectiles.push({ x, y, vx: f.face * 8, id: f.id, life: 85 });
      onBurst?.(x, y, f.id ? '#ff7842' : '#dfff75', 8);
    } else {
      const ahead = (e.x - f.x) * f.face;
      const light = f.attack === 'light';
      if (ahead >= 0 && ahead < (light ? 115 : 140) && Math.abs(e.y - f.y) < 75)
        strikes.push([e, f.face, f.id, light ? 7 : 13]);
    }
  }
  for (const strike of strikes) hit(...strike);
  if (!a.hp || !b.hp) finishFightRound(state);
  // As in the original cabinet, the newest projectile resolves first.
  for (let i = projectiles.length - 1; i >= 0 && !state.roundComplete; i--) {
    const q = projectiles[i],
      e = fighters[1 - q.id];
    q.x += q.vx;
    q.life--;
    if (Math.abs(q.x - e.x) < 40 && Math.abs(q.y - (e.y - 100)) < 60) {
      hit(e, Math.sign(q.vx), q.id, 10);
      if (!e.hp) finishFightRound(state);
      projectiles.splice(i, 1);
    } else if (q.life <= 0 || q.x < 0 || q.x > 960) projectiles.splice(i, 1);
  }
  for (const f of fighters) {
    const travel = f.x - before[f.id];
    f.walking = f.y === FIGHT_FLOOR && !f.stun && !f.attack && !f.block && travel * f.vx > 0;
    f.walkDistance = f.walking ? f.walkDistance + travel * f.face : 0;
  }
}

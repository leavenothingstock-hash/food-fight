/* Illustrated cabinet combat. One call to stepFight advances one 60 Hz tick.
 * State contains only data. Copy with structuredClone or save as JSON to resume.
 * All input sampling, frame timing, drawing and random particles live outside it.
 */
'use strict';

const FIGHT_ATTACK_IMPACT = Object.freeze({
  light: 6, heavy: 13, special: 18, low: 7, sweep: 15, overhead: 9,
});
const FIGHT_STRIKES = {
  light:    { reach: 115, damage: 7, level: 'mid' },
  heavy:    { reach: 140, damage: 13, level: 'mid' },
  low:      { reach: 108, damage: 6, level: 'low' },
  sweep:    { reach: 145, damage: 14, level: 'low' },
  overhead: { reach: 120, damage: 11, level: 'high' },
};
const FIGHT_FLOOR = 426;

function createFight(difficulty = 'normal', seed = 0x51d111) {
  const state = { difficulty, seed: seed >>> 0, fighters: [{ score: 0 }, { score: 0 }], projectiles: [], round: 1 };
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
      crouch: false,
    }),
  );
  state.projectiles.length = 0;
  state.cpu = null;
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
  // uses bits 0 through 7 for left, right, jump, punch, heavy, special, block, down.
  if (Array.isArray(input)) return input;
  return [input & 1, (input >> 1) & 1, (input >> 2) & 1, (input >> 3) & 1,
    (input >> 4) & 1, (input >> 5) & 1, (input >> 6) & 1, (input >> 7) & 1];
}

// Observe the published positions and animations, never the player's input.
// The short history, decisions and seed travel with saved single-player fights.
// In local versus and online play neither fighter allocates a CPU history.
const FIGHT_CPU = {
  easy:   { delay: 22, think: 15, react: 0.28, mistake: 0.38 },
  normal: { delay: 12, think: 11, react: 0.46, mistake: 0.22 },
  hard:   { delay: 10, think: 6,  react: 0.82, mistake: 0.09 },
};
function computerActions(state) {
  const [opponent, me] = state.fighters;
  const difficulty = state.difficulty;
  const skill = difficulty === 'easy' || difficulty === 'hard' ? FIGHT_CPU[difficulty] : FIGHT_CPU.normal;
  const brain = state.cpu ??= {
    seed: (state.seed + state.round * 79) >>> 0, history: [], wait: 0, plan: 0,
    last: '', repeats: 0, idle: 0, notice: false,
  };
  function chance(probability) {
    brain.seed = (Math.imul(brain.seed, 1664525) + 1013904223) >>> 0;
    return brain.seed / 4294967296 < probability;
  }
  const { x, attack, t, block, crouch } = opponent;
  brain.history.push({
    x, attack, t, block, crouch,
    shots: state.projectiles.filter(q => q.id === opponent.id).map(q => ({ x: q.x, vx: q.vx, y: q.y })),
  });
  if (brain.history.length > FIGHT_CPU.easy.delay) brain.history.shift();
  const seen = brain.history[brain.history.length - skill.delay];
  if (!seen) return 0;
  // Decide once per visible windup. Repeated moves become easier to read,
  // even on Normal. An idle beat or a different attack breaks the pattern.
  if (seen.t === 1) {
    brain.repeats = seen.attack === brain.last ? brain.repeats + 1 : 1;
    brain.last = seen.attack;
    brain.notice = chance(skill.react);
  }
  brain.idle = seen.attack ? 0 : brain.idle + 1;
  if (brain.idle > 22) brain.last = '';
  if (me.stun || me.attack) {
    brain.wait = 0;
    return 0;
  }
  const distance = Math.abs(seen.x - me.x);
  const toward = seen.x < me.x ? 1 : 2;
  const jump = 4, punch = 8, heavy = 16, special = 32, guard = 64, down = 128;
  const sweep = down | heavy;
  const predictable = difficulty !== 'easy' && brain.repeats >= 2 && !!brain.last;
  const low = FIGHT_STRIKES[seen.attack]?.level === 'low';
  const untilImpact = seen.attack ? FIGHT_ATTACK_IMPACT[seen.attack] - seen.t - skill.delay + 1 : -1;

  if (me.y < FIGHT_FLOOR) {
    if (distance < 115 && me.vy > -3 && !me.cd) return heavy;
    return distance > 90 ? toward : 0;
  }
  if (brain.notice || predictable) {
    // Forecast the crossing from what was visible a moment ago. Duck
    // through the tail of the shot. Once close, counter with a low strike.
    const incoming = seen.shots.some(q => {
      const ticks = (me.x - q.x) / q.vx - skill.delay;
      return ticks >= -6 && ticks <= 8 && q.y >= FIGHT_FLOOR - 160;
    });
    if (incoming || (seen.attack === 'special' && distance < 160 && untilImpact >= -7)) {
      brain.wait = 0;
      return distance < 135 ? sweep : down;
    }
    if (seen.attack && distance < 155 && untilImpact >= 0 && untilImpact < 9) {
      brain.wait = 0;
      return guard | (low ? down : 0);
    }
  }
  if (brain.wait > 0) {
    brain.wait--;
    return brain.plan;
  }
  brain.wait = skill.think - 1;
  brain.plan = 0;
  // Committed attacks use the same controls, recovery and damage as a person.
  if (me.cd) return distance > 120 ? toward : 0;
  if (!predictable && chance(skill.mistake)) return 0;
  if (distance < 136) {
    if (seen.block) {
      if (seen.crouch) return distance < 115 ? jump | heavy : toward;
      return sweep;
    }
    if (distance < 110 && chance(0.5)) return chance(0.5) ? punch : down | punch;
    return chance(0.6) ? heavy : sweep;
  }
  if (predictable && seen.attack && !low && seen.attack !== 'special') return special;
  if (distance < 220 && (low || chance(0.15))) return jump | toward;
  if (distance > 275 && !seen.crouch && seen.attack !== 'special' && chance(0.08)) return special;
  brain.plan = toward;
  return toward;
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
    state.timer--; // The last playable tick still resolves both fighters’ attacks.
  }
  const { fighters, projectiles } = state;
  // Both players commit inputs and move before checking either strike.
  // This makes last-frame blocks and simultaneous hits work from both sides.
  const [a, b] = fighters;
  const before = [a.x, b.x];
  const inputs = [fightActions(first), fightActions(second === null ? computerActions(state) : second)];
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
      if (f.jumpBuffer && grounded && !f.attack && !f.block) {
        f.vy = -15.4;
        f.jumpBuffer = 0;
      }
      const airborne = !grounded || f.vy < 0;
      if (!f.attack && !f.cd && !f.block) {
        if (input[5]) f.attack = 'special';
        else if (airborne && (input[3] || input[4])) f.attack = 'overhead';
        else if (input[4]) f.attack = input[7] ? 'sweep' : 'heavy';
        else if (input[3]) f.attack = input[7] ? 'low' : 'light';
        if (f.attack) f.t = 0;
      }
      // A tapped low stays low through recovery. Neither crouching nor
      // low guard changes the horizontal space occupied by either fighter.
      f.crouch = !airborne && (f.attack ? FIGHT_STRIKES[f.attack]?.level === 'low' : !!input[7]);
      const locked = f.block || (f.attack && (grounded || f.attack !== 'overhead'));
      const target = locked ? 0 : (input[1] - input[0]) * (grounded ? 4.5 : 6.3);
      const acceleration = grounded ? (target ? 1.4 : 1.9) : 0.95;
      f.vx = f.crouch ? 0 : f.vx + limit(target - f.vx, -acceleration, acceleration);
    } else f.vx *= 0.82;
    const recovery = f.attack === 'sweep' ? 31 : 23;
    if (f.attack && ++f.t > FIGHT_ATTACK_IMPACT[f.attack] + recovery) {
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
      const move = FIGHT_STRIKES[f.attack];
      const height = e.y - f.y;
      const connects = move.level === 'low' ? Math.abs(height) < 24 :
        move.level === 'high' ? height >= -30 && height <= 155 : Math.abs(height) < 75;
      if (ahead >= 0 && ahead < move.reach && connects)
        strikes.push({ target: e, direction: f.face, damage: move.damage, level: move.level });
    }
  }
  // Sample every collision before changing health, pose or round state.
  // A projectile in flight still connects if its owner falls on this tick.
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const q = projectiles[i], e = fighters[1 - q.id];
    q.x += q.vx;
    q.life--;
    const inBody = e.crouch ? q.y > e.y - 90 && q.y < e.y :
      Math.abs(q.y - (e.y - 100)) < 60;
    if (Math.abs(q.x - e.x) < 40 && inBody) {
      strikes.push({ target: e, direction: Math.sign(q.vx), damage: 10, level: 'mid' });
      projectiles.splice(i, 1);
    } else if (q.life <= 0 || q.x < 0 || q.x > 960) projectiles.splice(i, 1);
  }
  for (const f of fighters) {
    let damage = 0, force = 0, launch = false, guarded = true;
    for (const hit of strikes) {
      if (hit.target !== f) continue;
      const blocked = f.block && f.y === FIGHT_FLOOR &&
        (hit.level === 'mid' || (hit.level === 'low' ? f.crouch : !f.crouch));
      if (!blocked) guarded = false;
      damage += blocked ? Math.ceil(hit.damage / 5) : hit.damage;
      force += hit.direction * (blocked ? 3 : 8);
      if (!blocked && hit.damage > 10) launch = true;
      const y = hit.level === 'low' ? 32 : f.crouch ? 65 : hit.level === 'high' ? 135 : 104;
      onBurst?.(f.x, f.y - y, blocked ? '#a4edff' : f.id ? '#e6ff82' : '#ff824a', 16);
    }
    if (!damage) continue;
    f.hp = Math.max(0, f.hp - damage);
    f.stun = guarded ? 7 : 15;
    f.block = guarded;
    if (!guarded) f.crouch = false;
    f.vx = limit(force, -8, 8);
    if (launch) f.vy = -4;
    f.attack = '';
    f.t = 0;
  }
  if (!a.hp || !b.hp || !state.timer) finishFightRound(state);
  for (const f of fighters) {
    const travel = f.x - before[f.id];
    f.walking = f.y === FIGHT_FLOOR && !f.stun && !f.attack && !f.block && !f.crouch && travel * f.vx > 0;
    f.walkDistance = f.walking ? f.walkDistance + travel * f.face : 0;
  }
}

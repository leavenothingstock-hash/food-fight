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
    f.ai % 180 === 0,
    ad < 95 && f.ai % 26 === 0,
    ad < 95 && f.ai % 67 === 0,
    ad > 160 && f.ai % 90 === 0,
    ad < 95 && f.ai % 70 < 15,
  ];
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
  const LEFT_EDGE = 48;
  const RIGHT_EDGE = 912;
  const WALK_SPEED = 4.5;
  const BODY_WIDTH = 75;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function hit(e, f, d) {
    const block = e.block && e.y === FIGHT_FLOOR;
    e.hp = clamp(e.hp - (block ? Math.ceil(d / 5) : d), 0, 100);
    e.stun = block ? 7 : 15;
    e.vx = f.face * (block ? 3 : 8);
    if (!block && d > 10) e.vy = -4;
    onBurst?.(e.x, e.y - 104, block ? '#a4edff' : f.id ? '#ff824a' : '#e6ff82', 16);
    if (!e.hp) finishFightRound(state);
  }

  // Preserve cabinet resolution order. A KO stops subsequent hits on this
  // tick, including simultaneous projectiles resolved newest first.
  const order = fighters[1].x >= fighters[0].x ? [0, 1] : [1, 0];
  const previousX = fighters.map((f) => f.x);
  fighters.forEach((f, i) => {
    if (state.roundComplete) return;
    const e = fighters[1 - i];
    const grounded = f.y === FIGHT_FLOOR;
    if (!f.attack) f.face = order[0] === i ? 1 : -1;
    const a = i === 1 && second === null ? computerActions(f, e) : fightActions(i ? second : first);
    if (f.stun) f.stun--;
    if (f.cd) f.cd--;
    f.jumpBuffer = a[2] && !f.jumpHeld ? 6 : Math.max(0, f.jumpBuffer - 1);
    f.jumpHeld = Boolean(a[2]);
    f.block = a[6] && !f.attack && !f.stun && grounded;
    if (!f.stun) {
      const target = f.attack || f.block ? 0 : (a[1] - a[0]) * WALK_SPEED;
      const acceleration = grounded ? (target ? 1.4 : 1.9) : 0.7;
      f.vx += clamp(target - f.vx, -acceleration, acceleration);
      if (f.jumpBuffer && grounded && !f.attack && !f.block) {
        f.vy = -13;
        f.jumpBuffer = 0;
      }
      if (!f.attack && !f.cd && !f.block) {
        const name = a[5]
          ? 'special'
          : a[4]
            ? 'heavy'
            : a[3]
              ? 'light'
              : null;
        if (name) {
          f.attack = name;
          f.t = 0;
        }
      }
    } else f.vx *= 0.82;
    if (f.attack) {
      f.t++;
      const impact = FIGHT_ATTACK_IMPACT[f.attack];
      if (f.t === impact) {
        if (f.attack === 'special') {
          projectiles.push({
            x: f.x + f.face * 44,
            y: f.y - 105,
            vx: f.face * 8,
            id: i,
            life: 85,
          });
          onBurst?.(f.x + f.face * 44, f.y - 105, i ? '#ff7842' : '#dfff75', 8);
        } else if (
          Math.abs(e.x - f.x) < (f.attack === 'light' ? 115 : 140) &&
          Math.abs(e.y - f.y) < 75
        )
          hit(e, f, f.attack === 'light' ? 7 : 13);
      }
      if (f.t > impact + 23) {
        f.attack = '';
        f.cd = 7;
      }
    }
    f.vy += 0.8;
    f.y = Math.min(FIGHT_FLOOR, f.y + f.vy);
    if (f.y === FIGHT_FLOOR && f.vy > 0) f.vy = 0;
    f.x = clamp(f.x + f.vx, LEFT_EDGE, RIGHT_EDGE);
  });
  const [left, right] = order.map((i) => fighters[i]);
  const overlap = BODY_WIDTH - (right.x - left.x);
  if (overlap > 0 && Math.abs(left.y - right.y) < 85) {
    left.x = clamp(left.x - overlap / 2, LEFT_EDGE, RIGHT_EDGE - BODY_WIDTH);
    right.x = left.x + BODY_WIDTH;
  }
  for (let i = projectiles.length - 1; i >= 0 && !state.roundComplete; i--) {
    const q = projectiles[i],
      e = fighters[1 - q.id];
    q.x += q.vx;
    q.life--;
    if (Math.abs(q.x - e.x) < 40 && Math.abs(q.y - (e.y - 100)) < 60) {
      hit(e, fighters[q.id], 10);
      projectiles.splice(i, 1);
    } else if (q.life <= 0 || q.x < 0 || q.x > 960) projectiles.splice(i, 1);
  }
  for (const f of fighters) {
    const travel = f.x - previousX[f.id];
    f.walking = f.y === FIGHT_FLOOR && !f.stun && !f.attack && !f.block && travel * f.vx > 0;
    f.walkDistance = f.walking ? f.walkDistance + travel * f.face : 0;
  }
}

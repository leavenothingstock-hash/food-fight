/* Illustrated cabinet combat. One call to stepFight advances one 60 Hz tick.
 * State contains only data. Copy with structuredClone or save as JSON to resume.
 * All input sampling, frame timing, drawing and random particles live outside it.
 */
'use strict';

// The cabinet and room renderer share these timings and ranges. Each pulse
// tests the current positions, so a jump, block or interruption can stop it.
const FIGHT_ULTIMATES = {
  license: {
    end: 78,
    phases: [
      { t: 22, reach: 560, damage: 8, force: 3 },
      { t: 32, reach: 580, damage: 8, force: 3 },
      { t: 42, reach: 600, damage: 12, force: 15, lift: 6 },
    ],
  },
  scoville: {
    end: 74,
    phases: [
      { t: 17, reach: 310, damage: 9, force: 3 },
      { t: 25, reach: 330, damage: 9, force: 3 },
      { t: 33, reach: 350, damage: 14, force: 10, lift: 10 },
    ],
  },
};
const ULTIMATE_BUTTON = 256;
const FULL_METER = 100;
const FIGHT_ATTACK_IMPACT = Object.freeze({
  light: 6, heavy: 13, special: 18, low: 7, sweep: 15, overhead: 9,
  blast: 12, uppercut: 10, dive: 12, surge: 10,
  license: FIGHT_ULTIMATES.license.phases[0].t,
  scoville: FIGHT_ULTIMATES.scoville.phases[0].t,
});
const FIGHT_STRIKES = {
  light:    { reach: 115, damage: 7, level: 'mid', jab: true },
  heavy:    { reach: 140, damage: 13, level: 'mid' },
  low:      { reach: 108, damage: 6, level: 'low', jab: true },
  sweep:    { reach: 145, damage: 14, level: 'low', recovery: 31 },
  overhead: { reach: 120, damage: 11, level: 'high' },
  blast:    { reach: 205, damage: 12, level: 'mid', recovery: 33, force: 15 },
  uppercut: { reach: 130, damage: 15, level: 'high', recovery: 35, lift: 12 },
  dive:     { reach: 120, damage: 14, level: 'high', recovery: 26, speed: 7.5 },
  surge:    { reach: 110, damage: 12, level: 'high', recovery: 30, speed: 11 },
};
const FIGHT_TECHNIQUES = [
  { ground: 'blast', air: 'dive', ultimate: 'license' },
  { ground: 'uppercut', air: 'surge', ultimate: 'scoville' },
];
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
      meter: 0,
      face: i ? -1 : 1,
      attack: '',
      t: 0,
      stun: 0,
      block: false,
      cd: 0,
      crouch: false,
      follow: '',
      link: 0,
      queuedHeavy: false,
      connected: false,
      heldAttack: 0,
      combo: 0,
      comboTicks: 0,
      comboDamage: 0,
      bestCombo: f.bestCombo || 0,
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

// A drill uses the same input, timing and collision rules as a round. Only
// the other seat's controls and the clock/score/refill policy change.
function createTraining(seat = 0, dummy = 'idle') {
  const state = createFight();
  state.training = {
    seat: seat === 1 ? 1 : 0, dummy, ticks: 0, refill: 0,
    lastAttack: '', lastDamage: 0, totalDamage: 0, pair: false, triple: false,
  };
  setUpDrill(state);
  return state;
}

function setUpDrill(state) {
  const { training, fighters } = state;
  training.ticks = training.refill = 0;
  fighters[training.seat].meter = FULL_METER;
  state.delay = state.noticeTicks = 0;
  state.notice = '';
  // Start close enough to practice a combo without moving. Leave space
  // to read a projectile when practicing defense.
  if (training.dummy !== 'shoot') {
    fighters[0].x = 435;
    fighters[1].x = 525;
  }
}

function drillInput(training) {
  const tick = training.ticks++;
  switch (training.dummy) {
    case 'block': return 64;
    case 'low': return 128 | 64;
    case 'jump': return tick % 60 === 0 ? 4 : 0;
    case 'shoot': return tick % 90 === 30 ? 32 : 0;
    default: return 0;
  }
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
  // uses bits 0 through 8 for left, right, jump, punch, heavy, special, block, down, ultimate.
  if (Array.isArray(input)) return input;
  return [input & 1, (input >> 1) & 1, (input >> 2) & 1, (input >> 3) & 1,
    (input >> 4) & 1, (input >> 5) & 1, (input >> 6) & 1, (input >> 7) & 1, (input >> 8) & 1];
}

// Observe the published positions and animations, never the player's input.
// The short history, decisions and seed travel with saved single-player fights.
// In local versus and online play neither fighter allocates a CPU history.
const FIGHT_CPU = {
  easy:   { delay: 22, think: 15, react: 0.28, mistake: 0.38, guard: 0, learn: 0, punish: 0, finish: 0 },
  normal: { delay: 12, think: 11, react: 0.46, mistake: 0.22, guard: 0.3, learn: 0.1, punish: 0.6, finish: 0.5 },
  hard:   { delay: 10, think: 6,  react: 0.82, mistake: 0.09, guard: 0.5, learn: 0.2, punish: 1, finish: 1 },
  // Steps between those three for the arcade ladder.
  steady: { delay: 20, think: 16, react: 0.2, mistake: 0.5, guard: 0.05, learn: 0.02, punish: 0.1, finish: 0 },
  sharp:  { delay: 18, think: 14, react: 0.3, mistake: 0.36, guard: 0.15, learn: 0.05, punish: 0.3, finish: 0.2 },
  tough:  { delay: 11, think: 8, react: 0.65, mistake: 0.14, guard: 0.4, learn: 0.15, punish: 0.8, finish: 0.8 },
};
function computerActions(state, seat) {
  const me = state.fighters[seat], opponent = state.fighters[1 - seat];
  const difficulty = state.difficulty;
  const skill = Object.hasOwn(FIGHT_CPU, difficulty) ? FIGHT_CPU[difficulty] : FIGHT_CPU.normal;
  const brain = state.cpu ??= {
    seed: (state.seed + state.round * 79) >>> 0, history: [], wait: 0, plan: 0,
    last: '', repeats: 0, idle: 0, notice: false, brace: 0,
  };
  function chance(probability) {
    brain.seed = (Math.imul(brain.seed, 1664525) + 1013904223) >>> 0;
    return brain.seed / 4294967296 < probability;
  }
  const { x, y, attack, t, block, crouch } = opponent;
  brain.history.push({
    x, y, attack, t, block, crouch, air: y < FIGHT_FLOOR && !opponent.stun, combo: opponent.combo,
    shots: state.projectiles.filter(q => q.id === opponent.id).map(q => ({ x: q.x, vx: q.vx, y: q.y })),
  });
  if (brain.history.length > FIGHT_CPU.easy.delay) brain.history.shift();
  const seen = brain.history[brain.history.length - skill.delay];
  if (!seen) return 0;
  // A jab is faster than the reaction delay. After seeing a three-hit
  // Heavy finish, sometimes guard the next approach instead. A sweep
  // can punish that read, or the player can wait it out.
  if (brain.brace) brain.brace--;
  if (difficulty !== 'easy' && seen.combo >= 3 && seen.attack === 'heavy' &&
      seen.t === FIGHT_ATTACK_IMPACT.heavy && chance(difficulty === 'hard' ? 0.85 : 0.45)) {
    brain.brace = 150;
  }
  // Decide once per visible windup. Repeated moves become easier to read,
  // even on Normal. An idle beat or a different attack breaks the pattern.
  if (seen.t === 1) {
    brain.repeats = seen.attack === brain.last ? brain.repeats + 1 : 1;
    brain.last = seen.attack;
    brain.notice = chance(skill.react);
  }
  brain.idle = seen.attack ? 0 : brain.idle + 1;
  if (brain.idle > 22) brain.last = '';
  // A jumping strike lands sooner than the CPU can see it start, so choose
  // an answer once per takeoff. Every strike it has seen from the air this
  // round makes a standing guard more likely. Land first and sweep to beat it.
  const diving = seen.air && FIGHT_STRIKES[seen.attack]?.level === 'high';
  if (difficulty !== 'easy') {
    if (seen.air && !brain.air) {
      brain.expect = chance(Math.min(0.95, skill.guard + skill.learn * (brain.dives || 0)));
    }
    brain.alert = Math.max(0, (brain.alert || 0) - 1);
    if (diving && seen.t === 1) {
      brain.dives = (brain.dives || 0) + 1;
      brain.alert = 90;
    }
    // Two low jabs straight out of a landing teach it to duck behind that guard.
    brain.landed = seen.air ? 30 : Math.max(0, (brain.landed || 0) - 1);
    if (brain.landed && seen.attack === 'low' && seen.t === 1) brain.lows = (brain.lows || 0) + 1;
    // Its recovery is an opening, whether the strike was blocked or not.
    if (diving && seen.t === Math.max(1, FIGHT_ATTACK_IMPACT[seen.attack] - skill.delay + 2)) {
      brain.punish = chance(skill.punish) ? 24 : 0;
    }
    brain.air = seen.air;
    brain.brake = seen.air ? 24 - skill.delay : Math.max(0, (brain.brake || 0) - 1);
  } else {
    // A player can drop to Easy during a round. Let go of a guard held for a jump.
    brain.brake = brain.alert = brain.wary = brain.punish = 0;
  }
  if (me.stun || me.attack) {
    // After its own attack, stay ready for another jump-in.
    if (brain.alert && brain.dives >= 2) brain.wary = skill.delay + 4 * Math.min(brain.dives, 5);
    brain.wait = 0;
    // Finish a punish like the two-hit drill in Training.
    if (brain.finish && me.attack === 'light') return me.t > 2 ? 16 : 0;
    brain.finish = false;
    return 0;
  }
  if (brain.wary) brain.wary--;
  const distance = Math.abs(seen.x - me.x);
  const toward = seen.x < me.x ? 1 : 2;
  const jump = 4, punch = 8, heavy = 16, special = 32, guard = 64, down = 128;
  const sweep = down | heavy;
  const predictable = difficulty !== 'easy' && brain.repeats >= 2 && !!brain.last;
  const low = FIGHT_STRIKES[seen.attack]?.level === 'low';
  const untilImpact = seen.attack ? FIGHT_ATTACK_IMPACT[seen.attack] - seen.t - skill.delay + 1 : -1;

  if (me.y < FIGHT_FLOOR) {
    if (distance >= 115 && distance < 210 && me.vy > -6 && me.vy < 2 && !me.cd && seen.crouch) return special;
    if (distance < 115 && me.vy > -3 && !me.cd) return heavy;
    return distance > 90 ? toward : 0;
  }
  // Follow the visible arc to where the rival should be when a strike lands.
  // Skip one that would swing the wrong way as they cross overhead.
  function catches(startup, reach, height) {
    const before = brain.history[brain.history.length - skill.delay - 1] || seen;
    let { x, y } = seen, fall = seen.y - before.y, facing = 0;
    for (let tick = 1 - skill.delay; tick <= startup; tick++) {
      if (tick === 1) facing = x - me.x;
      if (tick > 1 - skill.delay && (y < FIGHT_FLOOR || fall < 0)) {
        fall += 0.8;
        y = Math.min(FIGHT_FLOOR, y + fall);
        x += seen.x - before.x;
      }
    }
    const ahead = (x - me.x) * Math.sign(facing);
    return !me.cd && Math.abs(facing) > 8 && ahead > 0 && ahead < reach && FIGHT_FLOOR - y < height;
  }
  const hard = difficulty === 'hard';
  // Only Habanero can meet a jump with a rising strike.
  const uppercut = me.id === 1 && difficulty !== 'easy';
  if (brain.punish) {
    brain.punish--;
    if (catches(FIGHT_ATTACK_IMPACT.light, 110, 70)) {
      brain.punish = 0;
      brain.finish = distance < 100 && chance(skill.finish);
      return punch;
    }
  }
  if (uppercut && hard && seen.air && !seen.attack && !brain.expect &&
      catches(FIGHT_ATTACK_IMPACT.uppercut, 122, 150)) return down | special;
  if (brain.brake && distance < 230 && (brain.expect || (hard && (seen.attack || brain.punish))) &&
      (!seen.attack || untilImpact >= 0 || brain.punish)) return guard | (!seen.air && brain.lows >= 2 ? down : 0);
  if (uppercut && !hard && seen.y < FIGHT_FLOOR - 20 && distance < 130 && !me.cd) return down | special;
  if (brain.wary && brain.expect && distance < 230 && !seen.crouch) return guard;
  if (brain.notice || predictable) {
    const phases = FIGHT_ULTIMATES[seen.attack]?.phases;
    const finale = phases?.[phases.length - 1];
    if (finale && distance < finale.reach && untilImpact < 9 &&
        seen.t + skill.delay - 1 <= finale.t) return guard;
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
    if (seen.attack && distance < Math.max(155, FIGHT_STRIKES[seen.attack]?.reach || 0) && untilImpact >= 0 && untilImpact < 9) {
      brain.wait = 0;
      return guard | (low ? down : 0);
    }
  }
  if (brain.brace && distance < 165 && !seen.crouch && seen.y === FIGHT_FLOOR) {
    if (seen.attack !== 'light' || me.cd) return guard;
    return me.meter === FULL_METER ? ULTIMATE_BUTTON : heavy;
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
  if (difficulty !== 'easy' && me.meter === FULL_METER && !seen.block && !(predictable && brain.last === 'special') &&
      seen.y === FIGHT_FLOOR && distance < 275) return ULTIMATE_BUTTON;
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

function fightAttack(id, airborne, input, meter = 0) {
  const actions = fightActions(input);
  return attackInput(id, actions, airborne, attackButtons(actions), meter);
}

function attackButtons(input) {
  return (input[3] ? 8 : 0) | (input[4] ? 16 : 0) | (input[5] ? 32 : 0) |
    (input[8] ? ULTIMATE_BUTTON : 0);
}

function attackInput(id, input, airborne, buttons, meter = 0) {
  if ((buttons & ULTIMATE_BUTTON) && !airborne && meter === FULL_METER) return FIGHT_TECHNIQUES[id].ultimate;
  if (buttons & 32) {
    const moves = FIGHT_TECHNIQUES[id];
    return airborne ? moves.air : input[7] ? moves.ground : 'special';
  }
  if (airborne && (buttons & (8 | 16))) return 'overhead';
  if (buttons & 16) return input[7] ? 'sweep' : 'heavy';
  if (buttons & 8) return input[7] ? 'low' : 'light';
  return '';
}

function attackMotion(f, rivalX) {
  const move = FIGHT_STRIKES[f.attack];
  if (f.attack === 'uppercut' && f.t === FIGHT_ATTACK_IMPACT.uppercut) f.vy = -8;
  // Step into the second jab and its finisher to follow the rival's recoil.
  const speed = f.link === 1 && f.attack === 'light' ? 6.5 :
    f.link === 2 && f.attack === 'heavy' ? 2 : move?.speed;
  if (!speed || f.t >= FIGHT_ATTACK_IMPACT[f.attack]) return;
  // A rushing fighter stops at striking distance. Clamping their own travel
  // keeps this from shoving a defender or flying over their head up close.
  const room = (rivalX - f.x) * f.face - BODY_WIDTH;
  f.vx = f.face * limit(room, 0, speed);
  if (f.attack === 'dive' && f.t >= 5) f.vy = Math.max(9, f.vy);
  if (f.attack === 'surge') f.vy = limit(f.vy, -8, 3);
}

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

// Pass null for the computer in either seat. Optional burst events have
// no simulation state and can be skipped entirely when replaying inputs.
function stepFight(state, first = 0, second = 0, onBurst) {
  if (state.ended) return;
  const drill = state.training;
  if (state.noticeTicks) state.noticeTicks--;
  if (state.delay) {
    state.delay--;
    if (!state.delay && drill) {
      resetFightRound(state);
      setUpDrill(state);
      // A held Ultimate cannot loop across the dummy's knockout reset.
      if (fightActions(first)[8]) state.fighters[drill.seat].heldAttack = ULTIMATE_BUTTON;
    } else if (!state.delay && state.roundComplete) {
      state.round++;
      resetFightRound(state);
    }
    return;
  }
  if (drill) {
    const other = drillInput(drill);
    second = drill.seat ? first : other;
    if (drill.seat) first = other;
    if (drill.refill && !--drill.refill) for (const fighter of state.fighters) fighter.hp = 100;
  } else if (++state.clock === 60) {
    state.clock = 0;
    state.timer--; // The last playable tick still resolves both fighters’ attacks.
  }
  const { fighters, projectiles } = state;
  // Both players commit inputs and move before checking either strike.
  // This makes last-frame blocks and simultaneous hits work from both sides.
  const [a, b] = fighters;
  const before = [a.x, b.x];
  const inputs = [first, second].map((input, seat) => fightActions(input === null ? computerActions(state, seat) : input));
  fighters.forEach((f, i) => {
    const grounded = f.y === FIGHT_FLOOR;
    if (!f.attack) f.face = before[1-i] > before[i] ? 1 : -1;
    const input = inputs[i];
    // A room saved before the update can resume halfway through hitstun.
    if (f.combo === undefined) {
      f.combo = f.comboDamage = f.comboTicks = f.bestCombo = 0;
      f.connected = false;
      f.follow = '';
      f.heldAttack = 0;
    }
    if (f.meter === undefined) {
      f.meter = drill?.seat === i ? FULL_METER : 0;
      f.link = 0;
      f.queuedHeavy = false;
    }
    if (f.comboTicks && --f.comboTicks === 0) f.combo = f.comboDamage = 0;
    const buttons = attackButtons(input);
    const pressed = buttons & ~f.heldAttack;
    f.heldAttack = buttons;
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
      if (FIGHT_STRIKES[f.attack]?.jab && f.t <= 15) {
        // One extra standing jab is allowed. Keep a fast Heavy pressed
        // after it, even if the first jab is still winding up. Each link
        // requires a fresh press AND a confirmed, unblocked hit.
        if (f.follow === 'light' && (pressed & 16) && !input[7]) f.queuedHeavy = true;
        else if (!f.follow && (pressed & (16 | 32))) f.follow = attackInput(f.id, input, false, pressed);
        else if (!f.follow && f.attack === 'light' && !f.link && (pressed & 8) && !input[7]) f.follow = 'light';
        if (f.connected && f.follow) {
          f.link = f.attack === 'light' ? f.link + 1 : 0;
          f.attack = f.follow;
          f.follow = f.queuedHeavy ? 'heavy' : '';
          f.queuedHeavy = false;
          f.connected = false;
          f.t = 0;
        }
      } else if (!f.attack && !f.cd && !f.block && buttons) {
        // An Ultimate needs a new press, even in Training. Commit the
        // meter on startup so a miss or an interruption still costs it.
        const start = (buttons & ~ULTIMATE_BUTTON) | (pressed & ULTIMATE_BUTTON);
        f.attack = attackInput(f.id, input, airborne, start, f.meter);
        if (FIGHT_ULTIMATES[f.attack] && !drill) f.meter = 0;
        f.t = 0;
        f.connected = false;
        f.follow = '';
        f.link = 0;
        f.queuedHeavy = false;
      }
      // A tapped low stays low through recovery. Neither crouching nor
      // low guard changes the horizontal space occupied by either fighter.
      f.crouch = !airborne && (f.attack ? FIGHT_STRIKES[f.attack]?.level === 'low' : !!input[7]);
      const locked = f.block || (f.attack && (grounded || f.attack !== 'overhead'));
      const target = locked ? 0 : (input[1] - input[0]) * (grounded ? 4.5 : 6.3);
      const acceleration = grounded ? (target ? 1.4 : 1.9) : 0.95;
      f.vx = f.crouch ? 0 : f.vx + limit(target - f.vx, -acceleration, acceleration);
      attackMotion(f, before[1-i]);
    } else f.vx *= 0.82;
    const end = FIGHT_ULTIMATES[f.attack]?.end ??
      (FIGHT_ATTACK_IMPACT[f.attack] + (FIGHT_STRIKES[f.attack]?.recovery ?? 23));
    if (f.attack && ++f.t > end) {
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
    const ultimate = FIGHT_ULTIMATES[f.attack];
    const phase = ultimate?.phases.find(p => p.t === f.t);
    if (!phase && f.t !== FIGHT_ATTACK_IMPACT[f.attack]) continue;
    if (f.attack === 'special') {
      const x = f.x + f.face * 44, y = f.y - 105;
      projectiles.push({ x, y, vx: f.face * 8, id: f.id, life: 85 });
      onBurst?.(x, y, f.id ? '#ff7842' : '#dfff75', 8);
    } else {
      const ahead = (e.x - f.x) * f.face;
      const move = phase || FIGHT_STRIKES[f.attack];
      const height = e.y - f.y;
      const connects = f.attack === 'uppercut' ? height >= -155 && height < 24 :
        move.level === 'low' ? Math.abs(height) < 24 :
        move.level === 'high' ? height >= -30 && height <= 155 : Math.abs(height) < 75;
      if (ahead >= 0 && ahead < move.reach && connects)
        strikes.push({ target: e, direction: f.face, name: f.attack, link: f.link, level: 'mid', ...move });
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
      strikes.push({ target: e, direction: Math.sign(q.vx), name: 'special', damage: 10, level: 'mid' });
      projectiles.splice(i, 1);
    } else if (q.life <= 0 || q.x < 0 || q.x > 960) projectiles.splice(i, 1);
  }
  for (const f of fighters) {
    const attacker = fighters[1 - f.id];
    let damage = 0, force = 0, lift = 0, hits = 0, cleanDamage = 0, jab = false;
    let chargeDamage = 0, guards = 0;
    for (const hit of strikes) {
      if (hit.target !== f) continue;
      const blocked = f.block && f.y === FIGHT_FLOOR &&
        (hit.level === 'mid' || (hit.level === 'low' ? f.crouch : !f.crouch));
      const dealt = blocked ? Math.ceil(hit.damage / 5) : hit.damage;
      if (blocked) guards++;
      else {
        hits++;
        cleanDamage += dealt;
        if (!FIGHT_ULTIMATES[hit.name]) chargeDamage += dealt;
        lift = Math.max(lift, hit.lift ?? (dealt > 10 ? 4 : 0));
        if (hit.jab) jab = true;
        if (drill && drill.seat === attacker.id && hit.name === 'heavy' && hit.link) {
          drill.pair = true;
          if (hit.link === 2) drill.triple = true;
        }
      }
      if (drill && drill.seat === attacker.id) drill.lastAttack = hit.name;
      damage += dealt;
      force += hit.direction * (blocked ? 3 : (hit.force ?? 8));
      const y = hit.level === 'low' ? 32 : f.crouch ? 65 : hit.level === 'high' ? 135 : 104;
      onBurst?.(f.x, f.y - y, blocked ? '#a4edff' : f.id ? '#e6ff82' : '#ff824a', 16);
    }
    if (!damage) continue;
    if (drill) {
      drill.refill = 120;
      if (drill.seat === attacker.id) {
        drill.lastDamage = Math.min(f.hp, damage);
        drill.totalDamage += drill.lastDamage;
      }
    } else {
      // Only real contact builds power. Ultimates cannot pay for
      // themselves, and a block rewards the defender alone.
      attacker.meter = Math.min(FULL_METER, attacker.meter + 2 * Math.min(f.hp, chargeDamage));
      f.meter = Math.min(FULL_METER, f.meter + Math.min(f.hp, cleanDamage) + 5 * guards);
    }
    // Count actual hitstun chains, not two hits merely close together on
    // the clock. The displayed total lingers for one second after the hit.
    if (!hits || !f.stun || f.block) attacker.combo = attacker.comboDamage = 0;
    attacker.comboTicks = hits ? 60 : 0;
    if (hits) {
      attacker.combo += hits;
      attacker.comboDamage += Math.min(f.hp, cleanDamage);
      attacker.bestCombo = Math.max(attacker.bestCombo, attacker.combo);
      if (jab && attacker.attack) attacker.connected = true;
    }
    f.hp = Math.max(0, f.hp - damage);
    f.stun = !hits ? 7 : jab ? 24 : 15;
    f.block = !hits;
    if (hits) f.crouch = false;
    f.vx = limit(force, -15, 15);
    if (lift) f.vy = -lift;
    f.attack = '';
    f.connected = false;
    f.follow = '';
    f.link = 0;
    f.queuedHeavy = false;
    f.t = 0;
  }
  if (drill) {
    if (!a.hp || !b.hp) state.delay = 30;
  } else if (!a.hp || !b.hp || !state.timer) finishFightRound(state);
  for (const f of fighters) {
    const travel = f.x - before[f.id];
    f.walking = f.y === FIGHT_FLOOR && !f.stun && !f.attack && !f.block && !f.crouch && travel * f.vx > 0;
    f.walkDistance = f.walking ? f.walkDistance + travel * f.face : 0;
  }
}

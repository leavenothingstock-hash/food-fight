/* Combat simulation. Deterministic, fixed 60 Hz, no rendering or DOM.
   createMatch(opts) -> state;  stepMatch(state, [inputP1, inputP2]) advances ONE frame.
   Everything that matters lives in plain data inside `state`, so snapshot/restore is a
   JSON round trip (see snapshotMatch / restoreMatch). That is the hook for rollback netcode.
   Rendering reads `state` and drains `state.events` for effects and sounds. */
import { BTN, ARENA, PHYS, BUFFER, METER_MAX, ROUND_SECONDS, ROUNDS_TO_WIN, PHASE } from './constants.js';
import { getCharacter } from './registry.js';
import { hurtbox, hitboxWorld, projBox, overlap } from './boxes.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GROUND_STATES = new Set(['idle', 'walk', 'crouch']);

// ---------------------------------------------------------------- creation
export function createFighter(slot, charId, x, facing) {
  const c = getCharacter(charId);
  return {
    slot, charId, x, y: 0, vx: 0, vy: 0, facing,
    hp: c.stats.maxHp, maxHp: c.stats.maxHp, meter: 0,
    state: 'intro', stateFrame: 0, move: null, moveFrame: 0, hitDone: [], moveHit: false, moveBlocked: false,
    locked: false, crouchMove: false, stun: 0, guard: false, guardCrouch: false, invuln: 0,
    burn: 0, burnTick: 0, burnDmg: 0, buff: 0, comboHits: 0, comboDmg: 0, juggle: 0, lag: 0,
    prevInp: 0, inp: 0, buf: { light: 0, heavy: 0, special: 0, super: 0, throw: 0 },
    lastPress: { light: -99, heavy: -99 }, wins: 0, tauntT: 0, lastHitBy: null, idleFrames: 0,
    airMove: false,
  };
}

export function createMatch(opts) {
  const o = Object.assign({
    p1: 'dillin', p2: 'habanero', stage: 'pickle_facility', seed: 12345,
    rounds: ROUNDS_TO_WIN, seconds: ROUND_SECONDS, training: false, finisher: true,
  }, opts);
  const m = {
    rng: o.seed | 0, frame: 0, phase: PHASE.INTRO, phaseFrame: 0, round: 1, rounds: o.rounds,
    seconds: o.seconds, timer: o.seconds, timerFrames: 0, hitstop: 0, training: !!o.training,
    finisherEnabled: !!o.finisher && !o.training, stage: o.stage,
    fighters: [createFighter(0, o.p1, -170, 1), createFighter(1, o.p2, 170, -1)],
    projectiles: [], nextProjId: 1, events: [], winner: null, roundWinner: null, matchOver: false,
    finish: null, finisher: null, superFreeze: 0,
    stats: [{ dmg: 0, maxCombo: 0, supers: 0, throws: 0 }, { dmg: 0, maxCombo: 0, supers: 0, throws: 0 }],
    trainingOpts: { infiniteMeter: true, refill: true },
    lastCombo: [{ hits: 0, dmg: 0, t: 0 }, { hits: 0, dmg: 0, t: 0 }],
  };
  return m;
}

export function snapshotMatch(m) { return JSON.stringify(m); }
export function restoreMatch(s) { return JSON.parse(s); }
export function drainEvents(m) { const e = m.events; m.events = []; return e; }

function emit(m, type, data) { m.events.push({ type, frame: m.frame, ...data }); }
const def = (f) => getCharacter(f.charId);
const moveOf = (f) => (f.move ? def(f).moves[f.move] : null);
const fwd = (f) => (f.facing > 0 ? BTN.RIGHT : BTN.LEFT);
const back = (f) => (f.facing > 0 ? BTN.LEFT : BTN.RIGHT);

function resetFighterForRound(m, f, x, facing) {
  Object.assign(f, {
    x, y: 0, vx: 0, vy: 0, facing, hp: f.maxHp, state: 'intro', stateFrame: 0, move: null, moveFrame: 0,
    hitDone: [], moveHit: false, moveBlocked: false, locked: false, crouchMove: false, stun: 0, guard: false,
    invuln: 0, burn: 0, burnTick: 0, buff: 0, comboHits: 0, comboDmg: 0, juggle: 0, lag: 0, tauntT: 0,
    idleFrames: 0, airMove: false,
  });
  f.buf = { light: 0, heavy: 0, special: 0, super: 0, throw: 0 };
}

function startRound(m) {
  resetFighterForRound(m, m.fighters[0], -170, 1);
  resetFighterForRound(m, m.fighters[1], 170, -1);
  m.projectiles = [];
  m.timer = m.seconds; m.timerFrames = 0; m.hitstop = 0; m.superFreeze = 0;
  m.phase = PHASE.INTRO; m.phaseFrame = 0; m.roundWinner = null;
  emit(m, 'round', { round: m.round });
}

// ---------------------------------------------------------------- input buffering
function updateBuffers(m, f, inp) {
  const pressed = inp & ~f.inp;
  for (const k of Object.keys(f.buf)) if (f.buf[k] > 0) f.buf[k]--;
  if (pressed & BTN.LIGHT) { f.buf.light = BUFFER; f.lastPress.light = m.frame; }
  if (pressed & BTN.HEAVY) { f.buf.heavy = BUFFER; f.lastPress.heavy = m.frame; }
  if (pressed & BTN.SPECIAL) f.buf.special = BUFFER;
  if (pressed & BTN.SUPER) f.buf.super = BUFFER;
  if (pressed & BTN.THROW) f.buf.throw = BUFFER;
  f.prevInp = f.inp;
  f.inp = inp;
  f.pressed = pressed;
}

function chordThrow(m, f) {
  return Math.abs(f.lastPress.light - f.lastPress.heavy) <= 3 && m.frame - Math.max(f.lastPress.light, f.lastPress.heavy) <= 3;
}

// Choose the move the buffered input asks for, or null. `ground` tells which set to use.
function chooseCommand(m, f, ground) {
  const c = def(f), inp = f.inp;
  const up = inp & BTN.UP, down = inp & BTN.DOWN, forward = inp & fwd(f);
  if (ground) {
    if (f.buf.super > 0 && f.meter >= (c.moves.super.cost || METER_MAX)) return 'super';
    if (f.buf.special > 0) {
      let id = 'sp_n';
      if (up) id = 'sp_u'; else if (down) id = 'sp_d'; else if (forward) id = 'sp_f';
      const mv = c.moves[id];
      if (mv && f.meter >= (mv.cost || 0)) return id;
      return c.moves.sp_n ? 'sp_n' : null;
    }
    if (f.buf.throw > 0 || (f.buf.light > 0 && f.buf.heavy > 0 && chordThrow(m, f))) return 'throw';
    if (f.buf.heavy > 0) return down ? 'crouch_heavy' : 'stand_heavy';
    if (f.buf.light > 0) return down ? 'crouch_light' : 'stand_light';
    return null;
  }
  if (f.buf.heavy > 0) return 'air_heavy';
  if (f.buf.light > 0) return 'air_light';
  return null;
}

function consume(f, id, mv) {
  if (mv.kind === 'super') f.buf.super = 0;
  else if (mv.kind === 'special') f.buf.special = 0;
  else if (mv.kind === 'throw') { f.buf.throw = 0; f.buf.light = 0; f.buf.heavy = 0; }
  else if (mv.kind === 'heavy') f.buf.heavy = 0;
  else if (mv.kind === 'light') f.buf.light = 0;
}

function startMove(m, f, id, isCancel = false) {
  const mv = def(f).moves[id];
  if (!mv) return false;
  consume(f, id, mv);
  if (mv.cost) f.meter = Math.max(0, f.meter - mv.cost);
  f.state = 'attack'; f.stateFrame = 0; f.move = id; f.moveFrame = 0; f.hitDone = []; f.moveHit = false;
  f.chain = isCancel ? (f.chain || 0) + 1 : 0;
  f.moveBlocked = false; f.locked = false; f.crouchMove = !!mv.crouch; f.airMove = f.y < 0; f.lag = 0;
  if (!f.airMove) f.vx = 0;
  emit(m, 'move', { slot: f.slot, id, kind: mv.kind, name: mv.name });
  if (mv.kind === 'super') {
    m.hitstop = Math.max(m.hitstop, mv.freeze || 40);
    m.superFreeze = mv.freeze || 40;
    m.stats[f.slot].supers++;
    emit(m, 'super', { slot: f.slot, name: mv.name, charId: f.charId });
  }
  return true;
}

// ---------------------------------------------------------------- per-fighter update
function faceOpponent(f, o) { if (o.x !== f.x) f.facing = o.x > f.x ? 1 : -1; }

function actionableGround(m, f, o) {
  const c = def(f), inp = f.inp, st = c.stats;
  faceOpponent(f, o);
  f.vx = 0;
  const cmd = chooseCommand(m, f, true);
  if (cmd) { startMove(m, f, cmd); return; }
  if (inp & BTN.UP) {
    let dir = 0;
    if (inp & fwd(f)) dir = 1; else if (inp & back(f)) dir = -1;
    f.state = 'air'; f.stateFrame = 0; f.vy = -st.jumpVy; f.vx = dir * f.facing * st.jumpVx;
    emit(m, 'jump', { slot: f.slot });
    return;
  }
  const down = !!(inp & BTN.DOWN);
  const holdBack = !!(inp & back(f)), holdFwd = !!(inp & fwd(f));
  f.guard = holdBack || !!(inp & BTN.BLOCK);
  f.guardCrouch = down;
  if (f.tauntT > 0) f.tauntT--;
  if (down) {
    if (f.state !== 'crouch') { f.state = 'crouch'; f.stateFrame = 0; }
    return;
  }
  const speedMul = f.buff > 0 ? 1.2 : 1;
  if (holdFwd && !(inp & BTN.BLOCK)) {
    f.state = 'walk'; f.vx = f.facing * st.walk * speedMul; f.walkDir = 1;
  } else if (holdBack) {
    f.state = 'walk'; f.vx = -f.facing * st.walkBack * speedMul; f.walkDir = -1;
  } else if (f.state !== 'idle') { f.state = 'idle'; f.stateFrame = 0; }
}

function updateAttack(m, f, o) {
  const mv = moveOf(f), fr = f.moveFrame;
  // chord conversion: Light+Heavy pressed a hair apart becomes a throw
  if (!f.airMove && (mv.kind === 'light' || mv.kind === 'heavy') && fr <= 3 && !f.moveHit && f.y === 0 && chordThrow(m, f)
      && f.lastPress.light !== f.lastPress.heavy) {
    startMove(m, f, 'throw');
    return updateAttack(m, f, o);
  }
  // motion
  for (const seg of mv.motion) {
    if (fr >= seg.from && fr <= seg.to) {
      if (seg.vx !== undefined) f.vx = f.facing * seg.vx * (f.buff > 0 ? 1.1 : 1);
      if (seg.vy !== undefined && fr === seg.from) { f.vy = seg.vy; }
    }
  }
  // events on this frame
  for (const s of mv.spawns) if (s.frame === fr) spawnProjectile(m, f, s.proj);
  for (const e of (mv.fx || [])) if (e.frame === fr) emit(m, 'fx', { slot: f.slot, name: e.name, x: f.x, y: f.y, facing: f.facing });
  if (mv.buff && mv.buff.frame === fr) { f.buff = mv.buff.frames; emit(m, 'buff', { slot: f.slot }); }
  // physics for airborne moves
  if (f.y < 0 || f.vy < 0) {
    f.vy += PHYS.gravity;
    f.y += f.vy;
    if (f.y >= 0) {
      f.y = 0; f.vy = 0;
      emit(m, 'land', { slot: f.slot, x: f.x });
      if (mv.endsOnLand) { f.state = 'land'; f.stateFrame = 0; f.lag = mv.landLag || 8; f.move = null; f.vx = 0; return; }
      if (f.airMove) { f.state = 'land'; f.stateFrame = 0; f.lag = 4; f.move = null; f.vx = 0; return; }
    }
  }
  if (f.y === 0 && f.vy === 0 && !f.airMove && !mv.motion.some(sg => fr >= sg.from && fr <= sg.to)) f.vx *= 0.7;
  // cancels
  if ((f.moveHit || f.moveBlocked) && fr >= (mv.hits[0] ? mv.hits[0].from : 0)) {
    const list = f.moveHit ? mv.cancel.onHit : mv.cancel.onBlock;
    if (list.length && !f.airMove) {
      const cmd = chooseCommand(m, f, true);
      if (cmd && (cmd !== f.move || (f.chain || 0) < 2)) {
        const next = def(f).moves[cmd];
        if (list.includes(next.kind) && (!next.cost || f.meter >= next.cost)) { startMove(m, f, cmd, true); return updateAttack(m, f, o); }
      }
    }
  }
  f.moveFrame++;
  if (f.moveFrame >= mv.total) {
    f.move = null; f.stateFrame = 0;
    if (f.y < 0) { f.state = 'air'; } else f.state = 'idle';
  }
}

function updateFighter(m, f, o) {
  f.stateFrame++;
  if (f.invuln > 0) f.invuln--;
  if (f.buff > 0) f.buff--;
  if (f.burn > 0) {
    f.burn--; f.burnTick++;
    const c = f.burnTick;
    if (c % Math.max(1, f.burnTickLen || 14) === 0 && f.hp > 1) { f.hp = Math.max(1, f.hp - f.burnDmg); emit(m, 'burn', { slot: f.slot, x: f.x, y: f.y }); }
  }
  switch (f.state) {
    case 'intro': case 'win': case 'dizzy': f.vx = 0; break;
    case 'idle': case 'walk': case 'crouch':
      actionableGround(m, f, o);
      if (f.state === 'attack' && f.moveFrame === 0) updateAttack(m, f, o);
      break;
    case 'land':
      f.vx = 0; faceOpponent(f, o);
      f.guard = !!(f.inp & (back(f) | BTN.BLOCK)); f.guardCrouch = !!(f.inp & BTN.DOWN);
      if (--f.lag <= 0) { f.state = 'idle'; f.stateFrame = 0; }
      break;
    case 'air': {
      f.vy += PHYS.gravity; f.y += f.vy;
      const cmd = chooseCommand(m, f, false);
      if (cmd && f.y < -30) { startMove(m, f, cmd); updateAttack(m, f, o); break; }
      if (f.y >= 0) {
        f.y = 0; f.vy = 0; f.vx = 0; f.state = 'land'; f.stateFrame = 0; f.lag = 2;
        faceOpponent(f, o);
        emit(m, 'land', { slot: f.slot, x: f.x });
      }
      break;
    }
    case 'attack': updateAttack(m, f, o); break;
    case 'hitstun': case 'blockstun':
      f.vx *= PHYS.friction;
      if (--f.stun <= 0) {
        f.state = 'idle'; f.stateFrame = 0; f.comboHits = 0; f.comboDmg = 0; f.juggle = 0; f.vx = 0;
      }
      break;
    case 'launch':
      f.vy += PHYS.launchGravity; f.y += f.vy;
      if (f.y >= 0) {
        f.y = 0; f.vy = 0; f.vx = 0; f.state = 'down'; f.stateFrame = 0; f.stun = 40;
        emit(m, 'knockdown', { slot: f.slot, x: f.x });
      }
      break;
    case 'down':
      f.vx *= PHYS.friction;
      if (--f.stun <= 0) { f.state = 'wakeup'; f.stateFrame = 0; f.stun = 14; f.invuln = 8; faceOpponent(f, o); }
      break;
    case 'wakeup':
      f.vx = 0;
      if (--f.stun <= 0) { f.state = 'idle'; f.stateFrame = 0; f.comboHits = 0; f.comboDmg = 0; f.juggle = 0; }
      break;
    case 'ko':
      f.vy += PHYS.launchGravity; f.y += f.vy;
      if (f.y >= 0) { f.y = 0; if (Math.abs(f.vy) > 5) { f.vy *= -0.35; emit(m, 'knockdown', { slot: f.slot, x: f.x }); } else { f.vy = 0; f.vx = 0; } }
      f.vx *= 0.985;
      break;
    default: break;
  }
  f.x += f.vx;
  if (f.state === 'idle') f.idleFrames++; else f.idleFrames = 0;
}

// ---------------------------------------------------------------- projectiles
function spawnProjectile(m, f, p) {
  m.projectiles.push({
    id: m.nextProjId++, owner: f.slot, kind: p.kind, x: f.x + f.facing * p.x, y: f.y + p.y,
    vx: f.facing * p.vx, vy: p.vy || 0, w: p.w, h: p.h, dmg: p.dmg * (f.buff > 0 ? 1.2 : 1), level: p.level,
    hitstun: p.hitstun, blockstun: p.blockstun, pushHit: p.pushHit, pushBlock: p.pushBlock, life: p.life,
    chip: p.chip || 0, hitstop: p.hitstop || 5, knock: p.knock || null, launch: p.launch || null,
    spark: p.spark || 'light', facing: f.facing, age: 0,
  });
  emit(m, 'projectile', { slot: f.slot, kind: p.kind, x: f.x + f.facing * p.x, y: f.y + p.y, facing: f.facing });
}

function updateProjectiles(m) {
  const ps = m.projectiles;
  for (const p of ps) { p.x += p.vx; p.y += p.vy; p.life--; p.age++; }
  // projectile vs projectile
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    if (a.owner !== b.owner && a.life > 0 && b.life > 0 && overlap(projBox(a), projBox(b))) {
      a.life = 0; b.life = 0;
      emit(m, 'clash', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }
  for (const p of ps) {
    if (p.life <= 0) continue;
    const d = m.fighters[1 - p.owner];
    if (Math.abs(p.x) > ARENA.half + 80) { p.life = 0; continue; }
    if (isVulnerable(d, null) && overlap(projBox(p), hurtbox(d))) {
      const a = m.fighters[p.owner];
      applyHit(m, a, d, { dmg: p.dmg, level: p.level, hitstun: p.hitstun, blockstun: p.blockstun, pushHit: p.pushHit,
        pushBlock: p.pushBlock, hitstop: p.hitstop, knock: p.knock, launch: p.launch, spark: p.spark, chip: p.chip },
      { proj: p, dir: p.vx >= 0 ? 1 : -1 });
      p.life = 0;
    }
  }
  m.projectiles = ps.filter(p => p.life > 0);
}

// ---------------------------------------------------------------- hits
function isVulnerable(d, mvAtk) {
  if (d.invuln > 0) return false;
  if (d.state === 'down' || d.state === 'ko' || d.state === 'dizzy' || d.state === 'intro' || d.state === 'win') return false;
  if (d.state === 'attack') {
    const mv = moveOf(d);
    if (mv && mv.invuln && d.moveFrame - 1 >= mv.invuln.from && d.moveFrame - 1 <= mv.invuln.to) return false;
  }
  if (d.state === 'launch' && d.juggle >= 3) return false;
  return true;
}

function canBlock(d, h) {
  if (h.level === 'throw') return false;
  const grounded = d.y === 0;
  if (!grounded) return false;
  if (!(d.state === 'idle' || d.state === 'walk' || d.state === 'crouch' || d.state === 'blockstun' || d.state === 'land')) return false;
  const wants = d.state === 'blockstun' ? true : d.guard;
  if (!wants) return false;
  const crouching = d.state === 'blockstun' ? d.guardCrouch : (d.guardCrouch);
  if (h.level === 'low' && !crouching) return false;
  if (h.level === 'high' && crouching) return false;
  return true;
}

function applyHit(m, a, d, h, ctx = {}) {
  const dir = ctx.dir || (a.x <= d.x ? 1 : -1);
  const throwing = h.level === 'throw';
  const buffA = a.buff > 0 ? 1.2 : 1;
  const blocked = !ctx.auto && canBlock(d, h);
  const cornered = Math.abs(d.x) > ARENA.half - ARENA.wall - 30;
  if (blocked) {
    const chip = Math.floor((h.chip || 0) * buffA);
    d.hp = Math.max(1, d.hp - chip);
    d.state = 'blockstun'; d.stateFrame = 0; d.stun = h.blockstun || 10; d.vx = dir * (h.pushBlock ?? 3);
    d.guardCrouch = d.guardCrouch;
    if (cornered && !ctx.proj) a.vx = -dir * (h.pushBlock ?? 3) * 0.8;
    if (!ctx.proj) a.moveBlocked = true;
    a.meter = Math.min(METER_MAX, a.meter + 2);
    d.meter = Math.min(METER_MAX, d.meter + 2);
    m.hitstop = Math.max(m.hitstop, Math.max(3, (h.hitstop || 5) - 2));
    emit(m, 'block', { x: d.x + dir * -26, y: d.y - 100, slot: d.slot, spark: h.spark, chip });
    return 'block';
  }
  // ---- clean hit
  const wasAir = d.y < 0 || d.state === 'launch';
  const scale = Math.max(0.4, Math.pow(0.9, d.comboHits)) * (h.superHit ? 1 : 1);
  const dmg = Math.round(h.dmg * buffA * (ctx.auto ? Math.max(0.6, scale) : scale));
  d.hp = Math.max(m.training ? 1 : 0, d.hp - dmg);
  d.crouchMove = false;
  if (d.state !== 'hitstun' && d.state !== 'launch') { d.comboHits = 0; d.comboDmg = 0; d.juggle = 0; }
  d.comboHits++; d.comboDmg += dmg;
  if (wasAir) d.juggle++;
  a.lastHitBy = a.slot;
  m.stats[a.slot].dmg += dmg;
  m.stats[a.slot].maxCombo = Math.max(m.stats[a.slot].maxCombo, d.comboHits);
  if (throwing) m.stats[a.slot].throws++;
  a.meter = Math.min(METER_MAX, a.meter + (ctx.auto ? 0 : (h.meter ?? dmg * 0.12) * (def(a).moves[a.move]?.meterGain ? 1.4 : 1)));
  d.meter = Math.min(METER_MAX, d.meter + dmg * 0.08);
  if (!ctx.proj) a.moveHit = true;
  if (h.burn) { d.burn = h.burn.frames; d.burnTick = 0; d.burnTickLen = h.burn.tick; d.burnDmg = h.burn.dmg; }
  m.hitstop = Math.max(m.hitstop, h.hitstop || 6);
  d.stateFrame = 0;
  d.move = null; d.locked = false;
  const knock = h.knock || (wasAir ? 'launch' : null);
  if (d.hp <= 0) {
    d.state = 'ko'; d.vx = dir * 7; d.vy = -12; d.stun = 0;
  } else if (knock === 'launch') {
    const l = h.launch || [3, -6];
    d.state = 'launch'; d.vx = dir * l[0]; d.vy = l[1];
    if (wasAir && !h.launch) d.vy = -5;
    if (d.juggle > 1) d.vy *= 0.8;
  } else {
    d.state = 'hitstun'; d.stun = h.hitstun || 14; d.vx = dir * (h.pushHit ?? 4);
    if (cornered && !ctx.proj) a.vx = -dir * (h.pushHit ?? 4) * 0.8;
  }
  if (throwing) {
    // attacker keeps facing; defender lands behind attacker
    d.vx = -a.facing * 5.5; d.vy = -9.5; d.state = d.hp <= 0 ? 'ko' : 'launch'; d.x = a.x + a.facing * 20; d.facing = -a.facing;
  }
  const hitPoint = ctx.proj ? { x: ctx.proj.x, y: ctx.proj.y } : { x: d.x - dir * 26, y: d.y - 100 };
  emit(m, 'hit', { x: hitPoint.x, y: hitPoint.y, slot: d.slot, by: a.slot, spark: h.spark, dmg, big: dmg >= 80 || h.knock === 'launch', combo: d.comboHits, dir, fx: h.fx });
  if (h.fx) emit(m, 'fx', { slot: a.slot, name: h.fx, x: d.x, y: d.y, facing: a.facing });
  if (d.hp <= 0) emit(m, 'ko', { slot: d.slot, x: d.x });
  return 'hit';
}

function resolveFighterHits(m) {
  const pending = [];
  for (const a of m.fighters) {
    if (a.state !== 'attack') continue;
    const mv = moveOf(a);
    if (!mv) continue;
    const fr = a.moveFrame - 1;
    const d = m.fighters[1 - a.slot];
    mv.hits.forEach((h, idx) => {
      if (a.hitDone[idx]) return;
      if (fr < h.from || fr > h.to) return;
      if (h.auto) {
        if (a.locked && (d.state === 'hitstun' || d.state === 'launch') && d.hp > 0) pending.push({ a, d, h, idx, mv, auto: true });
        else if (fr === h.from) a.hitDone[idx] = true;
        return;
      }
      if (!isVulnerable(d, mv)) return;
      if (h.level === 'throw' && !(d.y === 0 && ['idle', 'walk', 'crouch', 'blockstun', 'land', 'attack', 'hitstun'].includes(d.state))) return;
      if (overlap(hitboxWorld(a, h.box), hurtbox(d))) pending.push({ a, d, h, idx, mv });
    });
  }
  // Process. A trade (both hit same frame) is allowed; second fighter's hit uses their state at frame start.
  const snapshots = pending.map(p => ({ aMoveHit: p.a.moveHit }));
  for (const p of pending) {
    p.a.hitDone[p.idx] = true;
    if (p.d.hp <= 0 && p.d.state === 'ko') continue;
    const res = applyHit(m, p.a, p.d, p.h, { auto: p.auto });
    if (p.h.locksTarget && res === 'hit') p.a.locked = true;
    if (p.h.locksTarget && res === 'block') { p.a.locked = false; }
  }
  void snapshots;
}

// ---------------------------------------------------------------- collisions / bounds
function resolveBodies(m) {
  const [a, b] = m.fighters;
  const inBounds = (f) => { f.x = clamp(f.x, -ARENA.half + ARENA.wall, ARENA.half - ARENA.wall); };
  inBounds(a); inBounds(b);
  const standH = 150;
  const bothLow = !(a.y < -standH || b.y < -standH);
  const solid = (f) => f.state !== 'down' && f.state !== 'ko';
  if (bothLow && solid(a) && solid(b) && !(a.state === 'launch' || b.state === 'launch')) {
    const min = 44;
    const dx = b.x - a.x;
    if (Math.abs(dx) < min) {
      const push = (min - Math.abs(dx)) / 2;
      const dir = dx === 0 ? (a.facing > 0 ? 1 : -1) : Math.sign(dx);
      a.x -= dir * push; b.x += dir * push;
      const lA = a.x < -ARENA.half + ARENA.wall || a.x > ARENA.half - ARENA.wall;
      const lB = b.x < -ARENA.half + ARENA.wall || b.x > ARENA.half - ARENA.wall;
      inBounds(a); inBounds(b);
      if (lA && !lB) b.x += dir * push; else if (lB && !lA) a.x -= dir * push;
      inBounds(a); inBounds(b);
    }
  }
  const dist = Math.abs(a.x - b.x);
  if (dist > ARENA.maxDist) {
    const excess = (dist - ARENA.maxDist) / 2, dir = Math.sign(b.x - a.x);
    a.x += dir * excess; b.x -= dir * excess;
  }
}

// ---------------------------------------------------------------- round flow
function checkRoundEnd(m) {
  const [a, b] = m.fighters;
  if (m.training) {
    for (const f of m.fighters) {
      if (m.trainingOpts.infiniteMeter) f.meter = METER_MAX;
      if (m.trainingOpts.refill && f.hp < f.maxHp && f.idleFrames > 70 && f.state === 'idle') f.hp = f.maxHp;
      if (f.hp <= 0) f.hp = 1;
    }
    return;
  }
  let winner = null, byTime = false;
  if (a.hp <= 0 && b.hp <= 0) winner = -1;
  else if (a.hp <= 0) winner = 1;
  else if (b.hp <= 0) winner = 0;
  else if (m.timer <= 0) {
    byTime = true;
    const pa = a.hp / a.maxHp, pb = b.hp / b.maxHp;
    winner = pa === pb ? -1 : pa > pb ? 0 : 1;
  }
  if (winner === null) return;
  m.roundWinner = winner; m.byTime = byTime;
  if (winner === -1) { a.wins++; b.wins++; } else m.fighters[winner].wins++;
  for (const f of m.fighters) if (f.hp > 0) { f.move = null; f.locked = false; f.vx = f.y < 0 ? f.vx : 0; f.state = f.y < 0 ? 'air' : 'idle'; f.stateFrame = 0; f.guard = false; }
  m.phase = PHASE.KO; m.phaseFrame = 0;
  if (byTime) emit(m, 'timeover', {});
  const done = a.wins >= m.rounds || b.wins >= m.rounds;
  m.matchOver = done;
  if (done) {
    m.winner = a.wins === b.wins ? -1 : (a.wins > b.wins ? 0 : 1);
  }
  emit(m, 'roundover', { winner, round: m.round, matchOver: done });
}

function setWinPose(m) {
  const w = m.roundWinner;
  m.fighters.forEach((f) => {
    if (w === -1) return;
    if (f.slot === w) { f.state = 'win'; f.stateFrame = 0; f.vx = 0; f.y = 0; f.vy = 0; f.move = null; f.guard = false; }
  });
}

function stepPhase(m, inputs) {
  m.phaseFrame++;
  const [a, b] = m.fighters;
  switch (m.phase) {
    case PHASE.INTRO:
      if (m.phaseFrame === 1) { a.state = 'intro'; b.state = 'intro'; }
      if (m.phaseFrame === 70) emit(m, 'fight', {});
      if (m.phaseFrame >= 90) {
        for (const f of m.fighters) { f.state = 'idle'; f.stateFrame = 0; }
        m.phase = PHASE.FIGHT; m.phaseFrame = 0;
      }
      break;
    case PHASE.KO: {
      // slow motion for the first 70 frames: only every third frame steps physics
      const slow = m.phaseFrame < 70 && m.phaseFrame % 3 !== 0;
      if (!slow) for (const f of m.fighters) {
        if (f.state === 'ko' || f.state === 'launch' || f.state === 'down') updateFighter(m, f, m.fighters[1 - f.slot]);
        else if (f.y < 0) { f.vy += PHYS.gravity; f.y += f.vy; f.x += f.vx; if (f.y >= 0) { f.y = 0; f.vy = 0; f.vx = 0; } }
      }
      if (m.phaseFrame === 100) setWinPose(m);
      if (m.phaseFrame >= 160) {
        const w = m.roundWinner;
        const killedByAttack = !m.byTime && w !== -1;
        if (m.matchOver && m.finisherEnabled && killedByAttack) {
          const loser = m.fighters[1 - w];
          loser.state = 'dizzy'; loser.stateFrame = 0; loser.y = 0; loser.vx = 0; loser.vy = 0;
          m.fighters[w].state = 'idle'; m.fighters[w].stateFrame = 0; m.fighters[w].vx = 0;
          m.phase = PHASE.FINISH; m.phaseFrame = 0; m.finish = { winner: w, window: 300 };
          emit(m, 'finishhim', { winner: w });
        } else if (m.matchOver) {
          m.phase = PHASE.MATCH_END; m.phaseFrame = 0; emit(m, 'matchend', { winner: m.winner });
        } else { m.phase = PHASE.ROUND_END; m.phaseFrame = 0; }
      }
      break;
    }
    case PHASE.ROUND_END:
      if (m.phaseFrame >= 50) { m.round++; startRound(m); }
      break;
    case PHASE.FINISH: {
      const w = m.finish.winner, wf = m.fighters[w];
      wf.stateFrame++;
      if ((wf.pressed & BTN.SUPER) || (wf.autoFinish && m.phaseFrame > 50)) {
        m.phase = PHASE.FINISHER; m.phaseFrame = 0;
        const fin = def(wf).finisher;
        m.finisher = { by: w, id: fin.id, duration: fin.duration };
        wf.state = 'finisher'; wf.stateFrame = 0;
        emit(m, 'finisher', { by: w, id: fin.id, name: fin.name });
      } else if (m.phaseFrame >= m.finish.window) {
        setWinPose(m); m.fighters[w].state = 'win';
        m.phase = PHASE.MATCH_END; m.phaseFrame = 0; emit(m, 'matchend', { winner: m.winner });
      }
      break;
    }
    case PHASE.FINISHER:
      if (m.phaseFrame >= m.finisher.duration) {
        m.phase = PHASE.MATCH_END; m.phaseFrame = 0; m.fighters[m.finisher.by].state = 'win';
        emit(m, 'matchend', { winner: m.winner, finished: true });
      }
      break;
    default: break;
  }
}

// ---------------------------------------------------------------- the step
export function stepMatch(m, inputs) {
  m.frame++;
  const [a, b] = m.fighters;
  updateBuffers(m, a, inputs[0] | 0);
  updateBuffers(m, b, inputs[1] | 0);
  if (m.phase !== PHASE.FIGHT) { stepPhase(m, inputs); return m; }
  if (m.hitstop > 0) { m.hitstop--; if (m.superFreeze > 0) m.superFreeze--; return m; }
  updateFighter(m, a, b);
  updateFighter(m, b, a);
  resolveBodies(m);
  resolveFighterHits(m);
  updateProjectiles(m);
  resolveBodies(m);
  if (!m.training && ++m.timerFrames >= 60) { m.timerFrames = 0; if (m.timer > 0) m.timer--; }
  // combo bookkeeping for HUD
  for (const f of m.fighters) {
    const o = 1 - f.slot;
    if (f.comboHits > 1) m.lastCombo[o] = { hits: f.comboHits, dmg: f.comboDmg, t: m.frame };
  }
  checkRoundEnd(m);
  return m;
}

export function comboFor(m, attackerSlot) {
  const d = m.fighters[1 - attackerSlot];
  if (d.comboHits > 1 && (d.state === 'hitstun' || d.state === 'launch' || d.state === 'down')) return { hits: d.comboHits, dmg: d.comboDmg, live: true };
  const lc = m.lastCombo[attackerSlot];
  if (lc.hits > 1 && m.frame - lc.t < 70) return { hits: lc.hits, dmg: lc.dmg, live: false };
  return null;
}

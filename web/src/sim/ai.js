/* Computer opponents. The AI is a plain function of what is visible on screen (fighter and
   projectile state), plus its own seeded randomness and a reaction delay. It never reads the
   other player's raw inputs, so it cannot "see" a button press before the animation shows it.
   createAI({difficulty, seed}) -> {think(match, slot) -> inputMask}                         */
import { BTN, METER_MAX } from './constants.js';
import { getCharacter } from './registry.js';

export const DIFFICULTIES = {
  easy:      { name: 'EASY',      reaction: 24, block: 0.30, aggro: 0.45, mistakes: 0.30, chain: 0.25, special: 0.5, super: 0.4, tick: 16 },
  normal:    { name: 'NORMAL',    reaction: 15, block: 0.55, aggro: 0.60, mistakes: 0.15, chain: 0.50, special: 0.8, super: 0.7, tick: 12 },
  hard:      { name: 'HARD',      reaction: 9,  block: 0.78, aggro: 0.75, mistakes: 0.06, chain: 0.75, special: 1.0, super: 0.9, tick: 9 },
  nightmare: { name: 'NIGHTMARE', reaction: 6,  block: 0.88, aggro: 0.85, mistakes: 0.02, chain: 0.92, special: 1.1, super: 1.0, tick: 7 },
};

export function createAI({ difficulty = 'normal', seed = 1 } = {}) {
  const P = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
  let rng = seed | 0;
  const rand = () => {
    rng = (rng + 0x6D2B79F5) | 0; let t = rng;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const history = [];            // delayed observations of the opponent
  const queue = [];              // scripted input frames [{mask, n}]
  let plan = { kind: 'idle', until: 0, mask: 0 };
  let frame = 0;
  let reactedTo = null;          // key of the opponent attack we already decided about
  let blockThis = false;

  const fwdBit = (f) => (f.facing > 0 ? BTN.RIGHT : BTN.LEFT);
  const backBit = (f) => (f.facing > 0 ? BTN.LEFT : BTN.RIGHT);
  const push = (mask, n = 2) => queue.push({ mask, n });
  const tap = (f, btn, dirs = 0) => { push(btn | dirs, 2); push(dirs, 2); };

  function observe(o, me, m) {
    history.push({
      state: o.state, move: o.move, moveFrame: o.moveFrame, y: o.y, x: o.x, facing: o.facing, charId: o.charId,
      guard: o.guard, stun: o.stun,
    });
    while (history.length > 40) history.shift();
    void me; void m;
  }
  const delayed = () => history[Math.max(0, history.length - 1 - P.reaction)] || history[history.length - 1];

  function threatLevel(moveId, charId) {
    const mv = getCharacter(charId).moves[moveId];
    return mv ? (mv.hits[0] ? mv.hits[0].level : 'mid') : 'mid';
  }

  function think(m, slot) {
    frame++;
    const me = m.fighters[slot], o = m.fighters[1 - slot];
    observe(o, me, m);
    if (m.phase !== 'fight') { queue.length = 0; return 0; }
    // scripted frames first
    if (queue.length) {
      const q = queue[0]; const out = q.mask; if (--q.n <= 0) queue.shift();
      return out;
    }
    const c = getCharacter(me.charId), prof = c.ai;
    const dist = Math.abs(o.x - me.x);
    const fwd = fwdBit(me), back = backBit(me);
    const obs = delayed();
    const odist = Math.abs(obs.x - me.x);

    // ----- defensive reactions to what we SAW a moment ago
    if (me.state === 'blockstun') return back | (me.guardCrouch ? BTN.DOWN : 0) | BTN.BLOCK;
    if (me.state === 'attack') {
      if ((me.moveHit || me.moveBlocked) && rand() < P.chain * 0.12) {
        const kind = rand() < 0.5 ? 'special' : 'heavy';
        if (kind === 'special') tap(me, BTN.SPECIAL, rand() < 0.3 ? fwd : 0); else tap(me, BTN.HEAVY);
      }
      return 0;
    }
    if (!(me.state === 'idle' || me.state === 'walk' || me.state === 'crouch')) return 0;

    // incoming attack: decide once per attack whether we notice it in time
    if (obs.state === 'attack' && odist < 230) {
      const omove = getCharacter(obs.charId).moves[obs.move];
      const k = obs.move + '@' + Math.floor((frame - (o.moveFrame)) / 1);
      if (reactedTo !== k && omove && omove.kind !== 'super') {
        reactedTo = k; blockThis = rand() < P.block;
      }
      if (blockThis && odist < (omove?.kind === 'special' ? 260 : 150)) {
        const low = threatLevel(obs.move, obs.charId) === 'low';
        return back | BTN.BLOCK | (low ? BTN.DOWN : 0);
      }
    }
    // incoming projectile
    for (const p of m.projectiles) {
      if (p.owner === slot) continue;
      const pd = Math.abs(p.x - me.x);
      if (pd < 260 && Math.sign(p.vx) === Math.sign(me.x - p.x)) {
        if (rand() < P.block * 0.9) return back | BTN.BLOCK;
        if (rand() < 0.5 && pd < 160) { push(BTN.UP | fwd, 6); return 0; }
      }
    }
    // anti-air
    if (obs.y < -60 && odist < 140 && rand() < P.block) {
      if (c.moves.sp_u && rand() < 0.7) { tap(me, BTN.SPECIAL, BTN.UP); return 0; }
      tap(me, BTN.HEAVY); return 0;
    }

    // ----- re-plan on a timer
    if (frame >= plan.until) {
      if (rand() < P.mistakes) { plan = { kind: 'idle', until: frame + 10 + Math.floor(rand() * 20), mask: 0 }; }
      else plan = choosePlan(me, o, dist, c, prof);
    }
    return execute(me, o, dist, c, fwd, back);
  }

  function choosePlan(me, o, dist, c, prof) {
    const r = rand();
    const near = dist < 105, mid = dist < prof.range + 40;
    // Super
    if (me.meter >= METER_MAX && dist < 190 && rand() < 0.5 * P.super) return { kind: 'super', until: frame + 8 };
    // Pickle Protocol style buffs
    if (c.moves.sp_u && c.moves.sp_u.buff && me.meter >= (c.moves.sp_u.cost || 0) + 30 && me.buff <= 0 && dist > 260 && rand() < 0.6) return { kind: 'buff', until: frame + 10 };
    if (o.state === 'down' || o.state === 'wakeup') return { kind: near ? 'attack' : 'approach', until: frame + P.tick };
    if ((o.state === 'blockstun' || o.guard) && near && r < 0.35) return { kind: 'throw', until: frame + 8 };
    if (dist > prof.range + 90) {
      if (r < prof.zoner * P.special) return { kind: 'zone', until: frame + P.tick * 2 };
      if (r < prof.zoner + prof.rush * 0.4 && c.moves.sp_f) return { kind: 'rushspecial', until: frame + 20 };
      if (r < 0.15) return { kind: 'jumpin', until: frame + 40 };
      return { kind: 'approach', until: frame + P.tick };
    }
    if (near || (mid && r < P.aggro)) {
      const roll = rand();
      if (roll < 0.12 * P.special) return { kind: 'special', until: frame + P.tick };
      if (roll < 0.20) return { kind: 'crouchlow', until: frame + P.tick };
      return { kind: 'attack', until: frame + P.tick };
    }
    if (r < 0.2) return { kind: 'retreat', until: frame + P.tick };
    return { kind: 'approach', until: frame + P.tick };
  }

  function execute(me, o, dist, c, fwd, back) {
    switch (plan.kind) {
      case 'approach': return dist > 70 ? fwd : 0;
      case 'retreat': return back;
      case 'jumpin': { plan.until = frame; push(BTN.UP | fwd, 3); if (rand() < 0.7) { push(fwd, 14); tap(me, BTN.LIGHT); } return 0; }
      case 'zone': { plan.until = frame; tap(me, BTN.SPECIAL); push(0, 8); return 0; }
      case 'rushspecial': { plan.until = frame; tap(me, BTN.SPECIAL, fwd); return 0; }
      case 'super': { plan.until = frame; tap(me, BTN.SUPER); return 0; }
      case 'buff': { plan.until = frame; tap(me, BTN.SPECIAL, BTN.UP); return 0; }
      case 'throw': { plan.until = frame; tap(me, BTN.THROW); return 0; }
      case 'special': {
        plan.until = frame;
        const w = profOf(me).special; const keys = Object.keys(w); let tot = 0; for (const k of keys) tot += w[k];
        let x = rand() * tot, pick = keys[0]; for (const k of keys) { x -= w[k]; if (x <= 0) { pick = k; break; } }
        const dirs = pick === 'sp_f' ? fwd : pick === 'sp_d' ? BTN.DOWN : pick === 'sp_u' ? BTN.UP : 0;
        if (pick === 'sp_u' && dist > 120) { tap(me, BTN.SPECIAL); return 0; }
        tap(me, BTN.SPECIAL, dirs); return 0;
      }
      case 'crouchlow': { plan.until = frame; tap(me, rand() < 0.5 ? BTN.LIGHT : BTN.HEAVY, BTN.DOWN); return 0; }
      case 'attack': {
        plan.until = frame;
        if (dist < 100 && rand() < 0.5) { tap(me, BTN.LIGHT); if (rand() < P.chain) { push(0, 3); tap(me, BTN.LIGHT); if (rand() < P.chain) { push(0, 3); tap(me, BTN.HEAVY); } } }
        else tap(me, BTN.HEAVY);
        return 0;
      }
      default: return 0;
    }
  }
  const profOf = (me) => getCharacter(me.charId).ai;

  return { think, params: P, reset() { queue.length = 0; history.length = 0; plan = { kind: 'idle', until: 0, mask: 0 }; } };
}

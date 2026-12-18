/* Puppet rig: poses, interpolation and generic limb drawing. Characters are drawn from
   data (colors in character.art) plus a body painter (art-*.js). The pose library is shared;
   a character can override any pose in its own art module. To replace the temporary vector
   art with sprite sheets later, implement the same drawFighter(ctx, fighter, ...) signature.

   Angles are degrees. 0 = limb hangs straight down, +90 = points forward (+x).        */
import { drawDillin } from './art-dillin.js';
import { drawHabanero } from './art-habanero.js';
import { rad } from './draw-util.js';

const D = () => ({
  x: 0, y: 0, rot: 0, lean: 0, sy: 1, headTilt: 0,
  fa: [38, 75], ba: [18, 88], fl: [8, -4], bl: [-8, 4],
  mouth: 'grin', brow: 0.4, eyes: 'open', item: null, glow: 0,
});
export const mk = (o = {}) => Object.assign(D(), o);
const lerp = (a, b, t) => a + (b - a) * t;
export function lerpPose(a, b, t) {
  const r = {};
  for (const k of Object.keys(a)) {
    const av = a[k], bv = b[k];
    if (Array.isArray(av)) r[k] = [lerp(av[0], bv[0], t), lerp(av[1], bv[1], t)];
    else if (typeof av === 'number') r[k] = lerp(av, bv, t);
    else r[k] = t < 0.5 ? av : bv;
  }
  return r;
}
const ease = (t) => t * t * (3 - 2 * t);

const CROUCH = { y: 31, sy: 0.9, lean: 4, fl: [66, -120], bl: [40, -100], fa: [42, 85], ba: [20, 90] };

// Attack animations: wind = pose at ~60% of startup, strike = pose during active frames.
export const ATTACKS = {
  jab:         { wind: mk({ fa: [10, 110], lean: -4 }), strike: mk({ fa: [88, 4], lean: 8, mouth: 'shout', fl: [22, -4], bl: [-14, 6] }) },
  heavy:       { wind: mk({ fa: [-60, 70], lean: -14, ba: [30, 80], fl: [24, -6], bl: [-24, 8] }), strike: mk({ fa: [96, -6], lean: 20, mouth: 'shout', fl: [40, -10], bl: [-28, 10], x: 10 }) },
  crouch_jab:  { wind: mk({ ...CROUCH, fa: [20, 100] }), strike: mk({ ...CROUCH, fa: [92, 2], mouth: 'shout', lean: 12 }) },
  crouch_heavy: { wind: mk({ ...CROUCH, lean: -12, fl: [30, -60] }), strike: mk({ ...CROUCH, lean: -22, fl: [92, -2], bl: [-30, -90], fa: [-20, 80], ba: [-30, 60], mouth: 'shout', x: 6 }) },
  air_jab:     { wind: mk({ fl: [30, -70], bl: [-10, -60], fa: [30, 80] }), strike: mk({ fl: [84, -4], bl: [-6, -80], lean: -8, mouth: 'shout', fa: [-20, 70] }) },
  air_heavy:   { wind: mk({ fl: [30, -80], bl: [10, -80], fa: [-120, 40], lean: -10 }), strike: mk({ fl: [14, 0], bl: [4, -20], fa: [150, -10], ba: [140, -10], lean: 28, mouth: 'shout' }) },
  throw:       { wind: mk({ fa: [84, 6], ba: [78, 6], lean: 8 }), strike: mk({ fa: [50, -50], ba: [40, -50], lean: -16, mouth: 'shout', x: -6 }) },
  shoot:       { wind: mk({ fa: [60, 40], lean: -2, item: 'gun' }), strike: mk({ fa: [92, 2], ba: [20, 90], lean: -4, mouth: 'shout', item: 'gun', x: -6 }) },
  cannon:      { wind: mk({ fa: [-30, 70], ba: [-10, 70], lean: -14 }), strike: mk({ fa: [92, 0], ba: [86, 4], lean: 10, mouth: 'shout', x: -8 }) },
  spray:       { wind: mk({ fa: [50, 40], lean: -6, item: 'sprayer' }), strike: mk({ fa: [92, 0], ba: [60, 20], lean: 10, mouth: 'shout', item: 'sprayer', fl: [28, -4], bl: [-28, 6], x: -6 }) },
  pepper_spray: { wind: mk({ fa: [10, 80], ba: [10, 80], lean: -8 }), strike: mk({ fa: [94, 0], ba: [90, 4], lean: 6, mouth: 'shout', fl: [24, -4], bl: [-24, 6] }) },
  dive:        { wind: mk({ ...CROUCH, fa: [-40, 40] }), strike: mk({ lean: 38, fl: [100, -4], bl: [78, -4], fa: [-60, 30], ba: [-50, 30], mouth: 'shout', rot: 0 }) },
  surge:       { wind: mk({ lean: -10, fa: [-40, 50], ba: [-30, 50] }), strike: mk({ lean: 34, fl: [60, -20], bl: [-34, -10], fa: [-70, 30], ba: [-60, 30], mouth: 'shout', glow: 1 }) },
  uppercut:    { wind: mk({ ...CROUCH, fa: [-20, 40], lean: -8 }), strike: mk({ lean: -6, sy: 1.08, fa: [168, -4], ba: [20, 90], fl: [30, -40], bl: [-18, -50], mouth: 'shout', glow: 1 }) },
  protocol:    { wind: mk({ fa: [20, 130], ba: [10, 120], lean: -4 }), strike: mk({ fa: [10, 150], ba: [0, 150], lean: -2, mouth: 'smirk', glow: 1 }) },
  super:       { wind: mk({ fa: [150, 20], ba: [140, 20], lean: -10, glow: 1, mouth: 'shout' }), strike: mk({ fa: [92, 2], lean: 18, mouth: 'shout', glow: 1 }) },
};

export function walkPose(phase, dir) {
  const s = Math.sin(phase), c = Math.cos(phase);
  return mk({
    lean: dir > 0 ? 5 : -3,
    fl: [s * 30, -Math.max(0, c) * 38], bl: [-s * 30, -Math.max(0, -c) * 38],
    fa: [38 + s * -10, 75], ba: [18 + s * 10, 88], y: -Math.abs(c) * 2.5,
  });
}

// Super animations are scripted per move frame (the sim holds all the real timing).
function superPose(char, frame) {
  const w = ATTACKS.super;
  if (frame < 14) return lerpPose(w.wind, w.wind, 0);
  if (frame < 24) return lerpPose(w.wind, w.strike, ease((frame - 14) / 10));
  if (char === 'dillin') {
    if (frame < 34) return mk({ lean: 14, fl: [90, -4], bl: [-6, 6], fa: [-40, 60], mouth: 'shout', glow: 1 });
    if (frame < 44) return mk({ lean: 12, fl: [14, -4], bl: [92, -6], fa: [-30, 60], mouth: 'shout', glow: 1 });
    if (frame < 66) return mk({ lean: -4, fa: [92, 2], ba: [92, 2], item: 'gun', mouth: 'shout', glow: 1 });
    if (frame < 82) return mk({ lean: -12, fa: [150, 10], ba: [150, 10], mouth: 'shout', glow: 1, y: -2 });
    return mk({ lean: 24, fa: [96, 0], ba: [90, 0], mouth: 'shout', glow: 1 });
  }
  if (frame < 80) return mk({ lean: -6 + Math.sin(frame * 0.6) * 4, fa: [150 + Math.sin(frame * 0.8) * 15, 10], ba: [150 - Math.sin(frame * 0.8) * 15, 10], mouth: 'shout', glow: 1, y: -3 });
  return mk({ lean: 22, fa: [96, 0], ba: [92, 0], mouth: 'shout', glow: 1 });
}

export function attackPose(f, mv) {
  const key = mv.anim;
  if (key === 'super') return superPose(f.charId, f.moveFrame);
  const a = ATTACKS[key] || ATTACKS.jab;
  const rest = mv.crouch ? mk(CROUCH) : mk();
  const fr = f.moveFrame, su = mv.startup, act = mv.active;
  const strikeEnd = su + act;
  if (fr < su) {
    const t = fr / Math.max(1, su);
    return t < 0.6 ? lerpPose(rest, a.wind, ease(t / 0.6)) : lerpPose(a.wind, a.strike, ease((t - 0.6) / 0.4));
  }
  if (fr < strikeEnd) return a.strike;
  const t = (fr - strikeEnd) / Math.max(1, mv.total - strikeEnd);
  return lerpPose(a.strike, rest, ease(Math.min(1, t * 1.15)));
}

export function resolvePose(f, def, time) {
  const t = time;
  switch (f.state) {
    case 'intro': {
      const p = f.stateFrame;
      return mk({ fa: [28, 100 - Math.sin(p * 0.2) * 10], ba: [12, 90], y: Math.sin(p * 0.12) * 1.5, mouth: 'smirk', lean: Math.sin(p * 0.1) * 2 });
    }
    case 'idle': {
      const b = Math.sin(t * 0.11 + f.slot * 2);
      return mk({ y: b * 1.6, sy: 1 + b * 0.012, fa: [38 + b * 3, 75], ba: [18 + b * 2, 88], lean: b * 0.8 });
    }
    case 'walk': return walkPose(f.stateFrame * 0.32, f.walkDir || 1);
    case 'crouch': return mk({ ...CROUCH, y: CROUCH.y });
    case 'air': {
      const up = f.vy < 0;
      return mk({ y: 0, lean: up ? 6 : 12, fl: [up ? 30 : 18, up ? -60 : -30], bl: [up ? -10 : -4, -70], fa: [up ? 100 : 60, 60], ba: [up ? 70 : 40, 60], mouth: up ? 'shout' : 'grin' });
    }
    case 'land': return mk({ ...CROUCH, y: 18, sy: 0.93 });
    case 'attack': {
      const mv = def.moves[f.move];
      if (!mv) return mk();
      return attackPose(f, mv);
    }
    case 'blockstun': {
      const base = f.guardCrouch ? CROUCH : {};
      return mk({ ...base, fa: [62, 118], ba: [48, 112], lean: -6, mouth: 'ow', brow: 0.8, eyes: 'squint', x: -3 });
    }
    case 'hitstun': {
      const k = Math.min(1, f.stateFrame / 6);
      return mk({ lean: -18 - k * 6, headTilt: -14, fa: [-24, 40], ba: [-34, 50], fl: [10, -10], bl: [-16, 6], mouth: 'ow', brow: -0.6, eyes: 'squint', x: -4 });
    }
    case 'launch': {
      const k = Math.min(1, f.stateFrame / 10);
      return mk({ rot: -70 * k - (f.vy > 0 ? 25 : 0), y: -8, lean: -10, fa: [-60, 20], ba: [-80, 20], fl: [30, -40], bl: [-10, -50], mouth: 'ow', brow: -0.8, eyes: 'x' });
    }
    case 'down': return mk({ rot: -88, y: 18, fa: [-30, 40], ba: [-60, 20], fl: [10, -10], bl: [-6, -20], mouth: 'ow', eyes: 'x', brow: -0.5 });
    case 'wakeup': {
      const k = 1 - f.stun / 14;
      return lerpPose(mk({ rot: -88, y: 18, fa: [-30, 40], ba: [-60, 20], fl: [10, -10], bl: [-6, -20], mouth: 'ow', eyes: 'squint', brow: -0.3 }), mk({ ...CROUCH, mouth: 'shout' }), ease(Math.min(1, k * 1.2)));
    }
    case 'ko': {
      const down = f.y === 0 && Math.abs(f.vy) < 1;
      return mk({ rot: down ? -88 : -70 - f.stateFrame * 4, y: down ? 18 : -6, fa: [-40, 40], ba: [-70, 20], fl: [20, -30], bl: [-10, -40], mouth: 'ow', eyes: 'x', brow: -0.8 });
    }
    case 'dizzy': return mk({ lean: Math.sin(t * 0.12) * 8, headTilt: Math.sin(t * 0.12) * 10, y: 6, sy: 0.96, fa: [10, 50], ba: [6, 50], mouth: 'ow', eyes: 'spiral', brow: -0.5 });
    case 'win': {
      const b = Math.abs(Math.sin(f.stateFrame * 0.14));
      return mk({ fa: [165 + b * 8, 5], ba: [14, 88], y: -b * 5, mouth: 'grin', lean: -4 + Math.sin(f.stateFrame * 0.1) * 3 });
    }
    case 'finisher': return mk({ fa: [160, 8], ba: [150, 10], mouth: 'grin', lean: -4 });
    default: return mk();
  }
}

export function drawFighter(ctx, f, def, time, extra = {}) {
  const pose = extra.pose || resolvePose(f, def, time);
  const A = def.art;
  ctx.save();
  ctx.translate(f.x + (pose.x || 0) * f.facing, f.y);
  // contact shadow handled by the stage layer; here just the body
  ctx.scale(f.facing * (extra.flipX ? -1 : 1), 1);
  if (pose.rot) { ctx.translate(0, -66); ctx.rotate(rad(pose.rot)); ctx.translate(0, 66); }
  ctx.translate(0, pose.y);
  const art = f.charId === 'habanero' ? drawHabanero : drawDillin;
  art(ctx, f, pose, A, time, extra);
  ctx.restore();
  return pose;
}

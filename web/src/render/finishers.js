/* Finishing-move cinematics. Pure presentation: the sim only counts frames (match.finisher.duration).
   Each finisher is { cues, draw(ctx, S) } where S = {t, W, L, fx, time, def, drawFighter, mk, ...}.
   Everything here is cartoon comedy: no gore. To add a finisher for a new fighter, add an entry to
   FINISHERS keyed by the id in the character's `finisher.id`.                                    */
import { mk } from './rig.js';

const TAU = Math.PI * 2;
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const seg = (t, a, b) => clamp01((t - a) / (b - a));

export function drawBanner(ctx, b) {
  const { text, sub, tag, t, color } = b;
  const k = seg(t, 0, 10), pop = 1 + Math.max(0, 1 - k) * 1.2;
  ctx.save();
  ctx.translate(480, 150); ctx.rotate(-0.05); ctx.globalAlpha = Math.min(1, k * 2);
  ctx.font = '900 58px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  const fit = Math.min(1, 860 / (ctx.measureText(text).width + 30)); ctx.scale(pop * fit, pop * fit);
  ctx.lineWidth = 14; ctx.strokeStyle = '#0a0a0c'; ctx.strokeText(text, 0, 0);
  const g = ctx.createLinearGradient(0, -50, 0, 10); g.addColorStop(0, '#fff'); g.addColorStop(1, color); ctx.fillStyle = g; ctx.fillText(text, 0, 0);
  if (sub && t > 24) {
    ctx.globalAlpha = Math.min(1, (t - 24) / 12); ctx.font = 'italic 900 26px "Arial Black", sans-serif'; ctx.lineWidth = 8; ctx.strokeText(sub, 0, 46); ctx.fillStyle = '#fff'; ctx.fillText(sub, 0, 46);
  }
  if (tag && t > 50) { ctx.globalAlpha = Math.min(1, (t - 50) / 12); ctx.font = '700 18px "Arial Black", sans-serif'; ctx.lineWidth = 6; ctx.strokeText(tag, 0, 78); ctx.fillStyle = color; ctx.fillText(tag, 0, 78); }
  ctx.restore();
}

// ------------------------------------------------------------------- YOU'VE BEEN PICKLED
function jar(ctx, cx, w, h, lid, level, t) {
  ctx.save();
  // glass
  ctx.beginPath(); ctx.roundRect(cx - w / 2, -h, w, h, 26);
  ctx.fillStyle = 'rgba(190,235,255,.16)'; ctx.fill();
  if (level > 0) {
    ctx.save(); ctx.clip();
    const top = -h * 0.06 - level * h * 0.82;
    ctx.fillStyle = 'rgba(120,190,70,.5)'; ctx.beginPath(); ctx.moveTo(cx - w / 2, 0);
    for (let x = -w / 2; x <= w / 2; x += 6) ctx.lineTo(cx + x, top + Math.sin(t * 0.18 + x * 0.1) * 3);
    ctx.lineTo(cx + w / 2, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(235,250,255,.85)'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.roundRect(cx - w / 2 + 12, -h + 26, 10, h - 70, 5); ctx.fill();
  // lid
  if (lid !== null) {
    ctx.fillStyle = '#c9a227'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(cx - w / 2 - 6, -h - 26 + lid, w + 12, 30, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(cx - w / 2 + 6, -h - 20 + lid, w - 12, 5);
    for (let i = 0; i < 9; i++) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(cx - w / 2 + i * (w / 9) + 3, -h - 24 + lid, 3, 26); }
  }
  ctx.restore();
}

const PICKLED = {
  cues: [{ t: 2, sfx: 'tick' }, { t: 30, sfx: 'whoosh' }, { t: 90, sfx: 'clang' }, { t: 100, sfx: 'glug' }, { t: 126, sfx: 'glug' }, { t: 175, sfx: 'clang' }, { t: 196, say: true }],
  draw(ctx, S) {
    const { t, W, L, fx, time, def, fighters } = S;
    const jw = 190, jh = 270, jx = L.x;
    const drop = ease(seg(t, 30, 90));
    const jy = (1 - drop) * -820; // vertical offset of the jar
    const level = ease(seg(t, 95, 150)) * (t < 330 ? 1 : 1);
    const lidY = t < 150 ? -60 : t < 175 ? -60 - (1 - ease(seg(t, 150, 160))) * 0 : -60 * (1 - ease(seg(t, 165, 176)));
    const lidOff = t < 150 ? -70 : t < 165 ? -70 - 40 * ease(seg(t, 150, 160)) : -110 * (1 - ease(seg(t, 165, 176)));
    void lidY;
    // winner: pushes the remote, then straightens his tie
    const wPose = t < 30 ? mk({ fa: [20 + 140 * ease(seg(t, 0, 20)), 10], mouth: 'smirk' })
      : t < 176 ? mk({ fa: [150, 10], ba: [14, 88], mouth: 'smirk', lean: -3 })
        : mk({ fa: [14, 140 - 30 * Math.sin((t - 176) * 0.3 * (t < 210 ? 1 : 0)) ], ba: [18, 88], mouth: 'grin', lean: -2, y: 0 });
    const lBob = ease(seg(t, 100, 150));
    const lPose = t < 90 ? mk({ eyes: 'spiral', mouth: 'ow', fa: [10, 50], ba: [6, 50] })
      : mk({ eyes: 'spiral', mouth: 'ow', fa: [140 + Math.sin(t * 0.3) * 20, 20], ba: [-120 + Math.sin(t * 0.25) * 20, 20], fl: [20 + Math.sin(t * 0.3) * 10, -40], bl: [-10, -50], y: -lBob * 80 + Math.sin(t * 0.1) * 6, lean: Math.sin(t * 0.12) * 12 });
    ctx.save(); fighters(ctx, W, wPose, { x: W.x });
    ctx.restore();
    // loser clipped inside the jar
    ctx.save();
    ctx.translate(0, jy);
    ctx.save(); ctx.beginPath(); ctx.roundRect(jx - jw / 2, -jh, jw, jh, 26); ctx.clip();
    fighters(ctx, L, lPose, { x: jx });
    // swirling dill bits
    if (level > 0) { for (let i = 0; i < 16; i++) { const a = t * 0.05 + i * 0.7, rr = 20 + (i % 5) * 14; ctx.fillStyle = i % 3 ? '#4f8a1c' : '#e8d9a0'; ctx.beginPath(); ctx.ellipse(jx + Math.cos(a) * rr, -60 - ((i * 37 + t * 0.8) % 180) , 3, 1.6, a, 0, TAU); ctx.fill(); } }
    ctx.restore();
    // front glass tint over the loser
    jar(ctx, jx, jw, jh, t >= 150 || t < 90 ? lidOff + (t < 90 ? 0 : 0) : lidOff, level, time);
    if (t > 178) { ctx.fillStyle = '#f4efd8'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(jx - 62, -jh * 0.62, 124, 80, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2f6b12'; ctx.font = '900 24px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PICKLED', jx, -jh * 0.62 + 34); ctx.font = '700 11px Arial Black, sans-serif'; ctx.fillText('DILL INDUSTRIES', jx, -jh * 0.62 + 52); ctx.fillText('BEST BEFORE: NEVER', jx, -jh * 0.62 + 68); }
    ctx.restore();
    // one-shot effects
    S.once(90, () => { fx.addShake(16); fx.dust(jx, 0, 14); fx.ring(jx, -10, 30, '#fff', 20); });
    S.once(176, () => { fx.addShake(18); fx.star(jx, -jh - 30, 80, '#fff', '#ffd23a', 16); fx.burst(jx, -jh, 26, { c: '#9fe8ff', s0: 3, s1: 12, g: 0.4 }); });
    S.once(190, () => { for (let i = 0; i < 40; i++) fx.burst(jx + (Math.random() - 0.5) * 400, -400, 1, { c: i % 2 ? '#7fd13b' : '#e8d9a0', s0: 0, s1: 2, g: 0.15, r0: 3, r1: 6, l0: 70, l1: 110, shape: 'pickle' }); });
    if (t >= 190) S.setBanner({ text: def.finisher.name, sub: def.finisher.line, tag: def.finisher.tag, t: t - 190, color: '#7fd13b' });
  },
};

// ------------------------------------------------------------------- SALSA SUPREME
function blender(ctx, bx, t, lidOpen, fill, shake) {
  ctx.save(); ctx.translate(bx + Math.sin(t * 1.7) * shake, 0);
  // base
  ctx.fillStyle = '#2b2d36'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(-90, -90, 180, 90, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8b93a'; ctx.beginPath(); ctx.arc(-50, -45, 11, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(-18, -45, 11, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d8301b'; ctx.font = '900 18px Arial Black, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('S.P.I.C.E.', 38, -40);
  // glass jug
  ctx.beginPath(); ctx.moveTo(-80, -90); ctx.lineTo(-100, -330); ctx.lineTo(100, -330); ctx.lineTo(80, -90); ctx.closePath();
  ctx.fillStyle = 'rgba(190,230,255,.18)'; ctx.fill();
  if (fill > 0) {
    ctx.save(); ctx.clip();
    const top = -90 - fill * 210;
    const g = ctx.createLinearGradient(0, top, 0, -90); g.addColorStop(0, '#e83a22'); g.addColorStop(1, '#8f1409'); ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-100, -90); for (let x = -100; x <= 100; x += 8) ctx.lineTo(x, top + Math.sin(t * 0.5 + x * 0.12) * 6); ctx.lineTo(100, -90); ctx.fill();
    for (let i = 0; i < 18; i++) { const a = t * 0.5 + i * 1.1, rr = 14 + (i % 4) * 16; ctx.fillStyle = i % 3 ? '#ffcf4a' : '#3d7a1c'; ctx.beginPath(); ctx.rect(Math.cos(a) * rr - 4, -130 - ((i * 29 + t * 3) % 150), 8, 8); ctx.fill(); }
    ctx.restore();
  }
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(235,250,255,.85)'; ctx.beginPath(); ctx.moveTo(-80, -90); ctx.lineTo(-100, -330); ctx.lineTo(100, -330); ctx.lineTo(80, -90); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-84, -300, 8, 190);
  // lid
  const ly = lidOpen * -220;
  ctx.fillStyle = '#2b2d36'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(-106, -350 + ly, 212, 26, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8b93a'; ctx.beginPath(); ctx.arc(0, -362 + ly, 12, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}

const SALSA = {
  cues: [{ t: 4, say: 'MWAHAHAHA!' }, { t: 62, sfx: 'whoosh' }, { t: 96, sfx: 'clang' }, { t: 104, sfx: 'blender' }, { t: 206, sfx: 'explosion' }, { t: 222, say: true }],
  draw(ctx, S) {
    const { t, W, L, fx, time, def, fighters } = S;
    const dir = W.x < L.x ? 1 : -1;
    const bx = L.x + dir * 250;
    // winner
    const throwK = seg(t, 30, 62);
    const wPose = t < 30 ? mk({ fa: [105 + Math.sin(t * 0.5) * 12, 10], ba: [-30 - Math.sin(t * 0.5) * 12, 40], mouth: 'shout', lean: -8 + Math.sin(t * 0.6) * 4 })
      : t < 100 ? mk({ fa: [-60 + 170 * ease(throwK), -10], ba: [-40 + 150 * ease(throwK), -10], lean: -14 + 34 * ease(throwK), mouth: 'shout' })
        : t < 215 ? mk({ fa: [110, 8], ba: [-40, 30], mouth: 'shout', lean: -6 + Math.sin(t * 0.7) * 3, y: -Math.abs(Math.sin(t * 0.35)) * 8 })
          : mk({ fa: [112, 6], ba: [14, 88], mouth: 'grin', lean: -4, y: -Math.abs(Math.sin((t - 215) * 0.2)) * 4 });
    fighters(ctx, W, wPose, { x: W.x });
    // blender
    const lidOpen = t < 70 ? 1 : t < 96 ? 1 - ease(seg(t, 90, 96)) : t < 206 ? 0 : ease(seg(t, 206, 214));
    const fill = t < 100 ? 0 : t < 206 ? ease(seg(t, 104, 160)) * 0.8 : 0.8 * (1 - ease(seg(t, 206, 216)));
    // loser: sits, flies in an arc into the jug, then ejects onto a chip
    const throwT = seg(t, 56, 96);
    if (t < 56) fighters(ctx, L, mk({ eyes: 'spiral', mouth: 'ow', y: 6, fa: [10, 50], ba: [6, 50] }), { x: L.x });
    else if (t < 96) {
      const x = L.x + (bx - L.x) * throwT, y = -(Math.sin(throwT * Math.PI) * 230) - 80 * throwT + (throwT > 0.9 ? 0 : 0);
      ctx.save(); ctx.translate(x - L.x, y);
      fighters(ctx, L, mk({ rot: throwT * 420 * dir, eyes: 'spiral', mouth: 'ow', fa: [-60, 20], ba: [-80, 20], fl: [30, -40], bl: [-10, -50] }), { x: L.x, spin: true });
      ctx.restore();
    }
    blender(ctx, bx, time, lidOpen, fill, t >= 104 && t < 206 ? 4 : 0);
    // loser spat out onto a giant chip
    if (t >= 206) {
      const k = ease(seg(t, 206, 232)), cx = L.x - dir * 20;
      const x = bx + (cx - bx) * k, y = -Math.sin(k * Math.PI) * 240 - (1 - k) * 220;
      ctx.save();
      if (k >= 1) { // chip and salsa splat on the floor
        ctx.fillStyle = '#e8c068'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx - 60, 4); ctx.lineTo(cx + 60, 4); ctx.lineTo(cx, -86); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#d8301b'; ctx.beginPath(); ctx.ellipse(cx, 2, 72, 10, 0, 0, TAU); ctx.fill();
      }
      ctx.translate(x - L.x, y);
      const settle = k >= 1;
      fighters(ctx, L, mk({ rot: settle ? -18 : k * 500 * dir, y: settle ? 14 : 0, eyes: 'spiral', mouth: 'ow', fa: [30, 60], ba: [14, 60], lean: settle ? 10 : 0, sy: settle ? 0.92 : 1 }), { x: L.x, salsa: settle });
      ctx.restore();
      if (settle) { // salsa splatter and a tortilla chip hat
        ctx.fillStyle = 'rgba(216,48,27,.9)'; for (const [dx, dy, r] of [[-30, -76, 9], [20, -100, 7], [-6, -52, 10], [34, -60, 6], [-44, -40, 6]]) { ctx.beginPath(); ctx.arc(L.x + dx, dy, r, 0, TAU); ctx.fill(); }
      }
    }
    S.once(96, () => { fx.addShake(14); fx.star(bx, -340, 70, '#fff', '#ffd23a', 14); });
    S.once(104, () => { fx.addShake(6); });
    S.once(206, () => { fx.addShake(20); fx.flash = 0.8; fx.flashColor = '#ffd0a0'; fx.burst(bx, -340, 40, { c: '#d8301b', s0: 4, s1: 16, g: 0.4, r0: 3, r1: 7, l0: 40, l1: 70 }); fx.burst(bx, -340, 14, { c: '#ffcf4a', s0: 4, s1: 14, g: 0.4, shape: 'pepper' }); fx.word(bx, -420, 'POP!', '#ffd23a', 60); });
    if (t >= 104 && t < 206 && t % 4 === 0) fx.burst(bx, -200, 2, { c: '#d8301b', s0: 1, s1: 4, g: 0.4, r0: 2, r1: 4, l0: 14, l1: 24, a0: -3, a1: 0 });
    if (t >= 220) {
      // flame border around the title
      if (t % 2 === 0) fx.flame(bx - 240 + Math.random() * 480, -300, 1.4, 0, -4);
      S.setBanner({ text: def.finisher.name, sub: def.finisher.line, tag: def.finisher.tag, t: t - 220, color: '#ff7a1c' });
    }
    void time;
  },
};

export const FINISHERS = { pickle_jar: PICKLED, salsa_supreme: SALSA };

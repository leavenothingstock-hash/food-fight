/* Agent Dillin painter: a green, warty pickle in a tuxedo, bow tie and sunglasses.
   Matches the Double-O-Dill portrait (curled stem, shades, confident grin). */
import { DIM, rad, stroke, blob, drawLeg, drawArm, drawMouth, drawBrows, drawItem, OUT } from './draw-util.js';

const H = 120, W = 68;

function pickleShape(ctx) {
  ctx.beginPath();
  ctx.roundRect(-W / 2, -H, W, H + 10, 30);
}

const WARTS = [[-18, -92, 3], [-8, -108, 2.5], [20, -104, 2.5], [-22, -62, 3], [24, -70, 2.6], [-10, -40, 2.4], [16, -34, 2.8], [-24, -22, 2.6], [8, -14, 2.4], [26, -46, 2.2]];

export function drawDillin(ctx, f, pose, A, time) {
  // aura
  const aura = f.buff > 0 ? '#7fff3a' : pose.glow ? '#b6ff6a' : null;
  if (aura) {
    const g = ctx.createRadialGradient(0, -90, 10, 0, -90, 120);
    g.addColorStop(0, aura + 'aa'); g.addColorStop(1, aura + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -90, 120, 0, Math.PI * 2); ctx.fill();
  }
  drawLeg(ctx, pose, 'back', A);
  drawLeg(ctx, pose, 'front', A);

  ctx.save();
  ctx.translate(0, DIM.hipY); ctx.rotate(rad(pose.lean)); ctx.scale(1 + (1 - pose.sy) * 0.6, pose.sy);
  drawArm(ctx, pose, 'back', A);

  // stem (curled tendril, sways with lean and time)
  const sway = Math.sin(time * 0.1) * 3 - pose.lean * 0.6;
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const x = -4 + Math.sin(t * 3.6) * 14 - t * 16 + sway * t;
    const y = -H - 2 - t * 40 + Math.sin(t * 5) * 3;
    pts.push([x, y]);
  }
  stroke(ctx, pts, 9, A.stem, OUT, 3);
  ctx.beginPath(); ctx.arc(pts[12][0] - 2, pts[12][1] + 2, 5, 0, Math.PI * 2); ctx.fillStyle = A.stem; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();

  // body
  const grd = ctx.createLinearGradient(-W / 2, -H, W / 2, 0);
  grd.addColorStop(0, A.bodyLight); grd.addColorStop(0.45, A.body); grd.addColorStop(1, A.bodyDark);
  pickleShape(ctx); ctx.fillStyle = grd; ctx.fill();
  ctx.save(); pickleShape(ctx); ctx.clip();
  ctx.fillStyle = A.warts; for (const [x, y, r] of WARTS) { ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(-18, -78, 5, 26, 0.1, 0, Math.PI * 2); ctx.fill();
  // tuxedo jacket
  ctx.fillStyle = A.suit; ctx.beginPath();
  ctx.moveTo(-W / 2 - 2, -52); ctx.lineTo(-11, -52); ctx.lineTo(0, -24); ctx.lineTo(11, -52); ctx.lineTo(W / 2 + 2, -52); ctx.lineTo(W / 2 + 2, 14); ctx.lineTo(-W / 2 - 2, 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = A.suit2; ctx.beginPath(); ctx.moveTo(-W / 2 - 2, -52); ctx.lineTo(-11, -52); ctx.lineTo(-20, -30); ctx.lineTo(-18, 14); ctx.lineTo(-W / 2 - 2, 14); ctx.fill();
  ctx.fillStyle = A.shirt; ctx.beginPath(); ctx.moveTo(-11, -52); ctx.lineTo(11, -52); ctx.lineTo(0, -22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1b1b20'; for (const y of [-40, -28, -16]) { ctx.beginPath(); ctx.arc(14, y + 14, 2.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  pickleShape(ctx); ctx.lineWidth = 4; ctx.strokeStyle = OUT; ctx.stroke();
  // jacket outline accents
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-11, -52); ctx.lineTo(0, -24); ctx.lineTo(11, -52); ctx.stroke();
  // pocket square
  ctx.fillStyle = A.accent; ctx.beginPath(); ctx.moveTo(-26, -34); ctx.lineTo(-16, -38); ctx.lineTo(-14, -32); ctx.lineTo(-26, -30); ctx.fill();
  // bow tie
  ctx.fillStyle = '#0d0d10'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(-14, -60); ctx.lineTo(-14, -45); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(14, -60); ctx.lineTo(14, -45); ctx.closePath(); ctx.fill(); ctx.stroke();
  blob(ctx, 0, -52, 4.5, 5, '#1a1a1f', 0, OUT, 2);

  // face
  const fx = 6;
  const shades = pose.eyes === 'x' || pose.eyes === 'spiral';
  ctx.save(); ctx.translate(fx, -92); ctx.rotate(rad(pose.headTilt * 0.5));
  // glasses arm back to the edge of the head
  ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-30, -3); ctx.stroke();
  ctx.fillStyle = '#0c0c10'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-6, -9, 24, 20, [4, 4, 12, 12]); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(21, -9, 24, 20, [4, 4, 12, 12]); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(21, -4); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(-2, -4); ctx.lineTo(6, -4); ctx.lineTo(0, 4); ctx.lineTo(-4, 4); ctx.fill();
  ctx.beginPath(); ctx.moveTo(25, -4); ctx.lineTo(33, -4); ctx.lineTo(27, 4); ctx.lineTo(23, 4); ctx.fill();
  if (shades) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    for (const ex of [6, 33]) {
      if (pose.eyes === 'x') { ctx.beginPath(); ctx.moveTo(ex - 6, -4); ctx.lineTo(ex + 6, 7); ctx.moveTo(ex + 6, -4); ctx.lineTo(ex - 6, 7); ctx.stroke(); }
      else { ctx.beginPath(); for (let a = 0; a < 12; a += 0.3) { const rr = 1 + a * 0.55; ctx.lineTo(ex + Math.cos(a + time * 0.2) * rr, 1 + Math.sin(a + time * 0.2) * rr); } ctx.stroke(); }
    }
  }
  ctx.restore();
  drawBrows(ctx, fx - 4, -108 + (pose.eyes === 'squint' ? 3 : 0), pose.brow, 26, 18);
  // nose + mouth
  ctx.strokeStyle = 'rgba(40,70,10,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(fx + 22, -80); ctx.quadraticCurveTo(fx + 30, -72, fx + 20, -70); ctx.stroke();
  drawMouth(ctx, pose.mouth, fx + 20, -62, 1);

  const hand = drawArm(ctx, pose, 'front', A);
  drawItem(ctx, pose.item, hand, A);
  ctx.restore();
}

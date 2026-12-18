/* Herr Habanero painter: red pepper in a black officer's uniform with gold epaulettes, peaked
   cap with laurel badge, mustache and goatee, leather gloves and a flowing cape. */
import { DIM, rad, stroke, blob, drawLeg, drawArm, drawMouth, drawBrows, drawItem, OUT } from './draw-util.js';

const H = 118;

function pepperShape(ctx) {
  ctx.beginPath();
  ctx.moveTo(-22, 10);
  ctx.bezierCurveTo(-36, -24, -46, -70, -34, -102);
  ctx.quadraticCurveTo(-24, -122, 0, -122);
  ctx.quadraticCurveTo(26, -122, 36, -102);
  ctx.bezierCurveTo(48, -70, 36, -24, 22, 10);
  ctx.quadraticCurveTo(0, 20, -22, 10);
  ctx.closePath();
}

export function drawHabanero(ctx, f, pose, A, time) {
  const aura = pose.glow ? '#ff7a1c' : null;
  if (aura) {
    const g = ctx.createRadialGradient(0, -90, 10, 0, -90, 130);
    g.addColorStop(0, aura + 'bb'); g.addColorStop(1, aura + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -90, 130, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save();
  ctx.translate(0, DIM.hipY); ctx.rotate(rad(pose.lean)); ctx.scale(1 + (1 - pose.sy) * 0.6, pose.sy);
  // cape (behind everything), trails against motion
  const trail = Math.max(-26, Math.min(26, -f.vx * f.facing * 2.2)) + Math.sin(time * 0.12) * 4;
  ctx.beginPath();
  ctx.moveTo(-14, -56); ctx.lineTo(-36, -60);
  ctx.bezierCurveTo(-62 + trail, -30, -66 + trail, 20, -52 + trail * 1.3, 62 + Math.sin(time * 0.15) * 4);
  ctx.lineTo(-8 + trail * 0.4, 56); ctx.bezierCurveTo(-4, 20, 0, -20, -14, -56);
  ctx.fillStyle = '#7c0b12'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OUT; ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.moveTo(-14, -56); ctx.bezierCurveTo(-8, -20, -6, 20, -8 + trail * 0.4, 56); ctx.lineTo(-30 + trail, 56); ctx.bezierCurveTo(-30, 10, -26, -30, -14, -56); ctx.fill();
  ctx.restore();

  drawLeg(ctx, pose, 'back', A, 'boot');
  drawLeg(ctx, pose, 'front', A, 'boot');

  ctx.save();
  ctx.translate(0, DIM.hipY); ctx.rotate(rad(pose.lean)); ctx.scale(1 + (1 - pose.sy) * 0.6, pose.sy);
  drawArm(ctx, pose, 'back', A, { cuff: A.accent });

  // stem, curling out from behind the cap on the back side
  const sw = Math.sin(time * 0.09) * 2 - pose.lean * 0.5;
  stroke(ctx, [[-20, -112], [-34 + sw, -128], [-44 + sw, -144], [-36 + sw, -158], [-22 + sw, -160]], 9, A.stem, OUT, 3);

  // body
  const grd = ctx.createLinearGradient(-40, -120, 40, 10);
  grd.addColorStop(0, A.bodyLight); grd.addColorStop(0.4, A.body); grd.addColorStop(1, A.bodyDark);
  pepperShape(ctx); ctx.fillStyle = grd; ctx.fill();
  ctx.save(); pepperShape(ctx); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.ellipse(-24, -80, 5, 28, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = A.warts; for (const [x, y] of [[-18, -96], [20, -92], [-26, -70], [28, -64]]) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); }
  // uniform jacket
  ctx.fillStyle = A.suit; ctx.beginPath(); ctx.moveTo(-50, -54); ctx.lineTo(-14, -58); ctx.lineTo(0, -48); ctx.lineTo(14, -58); ctx.lineTo(50, -54); ctx.lineTo(50, 16); ctx.lineTo(-50, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = A.suit2; ctx.beginPath(); ctx.moveTo(-50, -54); ctx.lineTo(-14, -58); ctx.lineTo(-20, 16); ctx.lineTo(-50, 16); ctx.fill();
  // collar trim and belt
  ctx.strokeStyle = A.accent; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-14, -58); ctx.lineTo(0, -48); ctx.lineTo(14, -58); ctx.stroke();
  ctx.fillStyle = '#17171b'; ctx.fillRect(-50, -12, 100, 9);
  ctx.fillStyle = A.accent; ctx.fillRect(-7, -13, 14, 11);
  for (const y of [-42, -30, -20]) { ctx.beginPath(); ctx.arc(2, y, 2.4, 0, Math.PI * 2); ctx.fillStyle = A.accent; ctx.fill(); }
  // chest emblem: tiny red pepper in laurels
  ctx.strokeStyle = A.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-18, -30, 7, 0.6, 2.7); ctx.arc(-18, -30, 7, 3.6, 5.8); ctx.stroke();
  ctx.fillStyle = '#e83a22'; ctx.beginPath(); ctx.ellipse(-18, -30, 2.6, 5, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  pepperShape(ctx); ctx.lineWidth = 4; ctx.strokeStyle = OUT; ctx.stroke();

  // face
  const fx = 8;
  const eyeY = -90 + (pose.eyes === 'squint' ? 2 : 0);
  ctx.save(); ctx.translate(fx, 0); ctx.rotate(rad(pose.headTilt * 0.4));
  for (const ex of [4, 26]) {
    ctx.beginPath(); ctx.ellipse(ex, eyeY, 7.5, pose.eyes === 'squint' ? 3.5 : 6.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f6e7b0'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OUT; ctx.stroke();
    if (pose.eyes === 'x') { ctx.beginPath(); ctx.moveTo(ex - 5, eyeY - 4); ctx.lineTo(ex + 5, eyeY + 4); ctx.moveTo(ex + 5, eyeY - 4); ctx.lineTo(ex - 5, eyeY + 4); ctx.stroke(); }
    else if (pose.eyes === 'spiral') { ctx.beginPath(); for (let a = 0; a < 10; a += 0.3) { const rr = 0.5 + a * 0.5; ctx.lineTo(ex + Math.cos(a + time * 0.2) * rr, eyeY + Math.sin(a + time * 0.2) * rr); } ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(ex + 2.5, eyeY, 3, 0, Math.PI * 2); ctx.fillStyle = '#1a0a05'; ctx.fill(); }
  }
  ctx.restore();
  drawBrows(ctx, fx - 4, eyeY - 14, pose.brow + 0.3, 22, 18);
  // mouth then mustache and goatee over it
  drawMouth(ctx, pose.mouth, fx + 16, -66, 0.85);
  ctx.fillStyle = '#0d0d0f'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(fx + 16, -76); ctx.bezierCurveTo(fx + 30, -80, fx + 40, -74, fx + 42, -84); ctx.bezierCurveTo(fx + 36, -70, fx + 28, -70, fx + 16, -70); ctx.bezierCurveTo(fx + 4, -70, fx - 4, -70, fx - 8, -84); ctx.bezierCurveTo(fx - 6, -74, fx + 2, -80, fx + 16, -76); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx + 10, -56); ctx.lineTo(fx + 22, -56); ctx.lineTo(fx + 16, -42); ctx.closePath(); ctx.fill();
  // peaked cap
  ctx.save(); ctx.rotate(rad(pose.headTilt * 0.3 - 4));
  ctx.fillStyle = '#101013'; ctx.strokeStyle = OUT; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(-34, -102); ctx.bezierCurveTo(-34, -132, 30, -138, 40, -104); ctx.lineTo(40, -100); ctx.lineTo(-34, -98); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1b1b20'; ctx.beginPath(); ctx.moveTo(-34, -102); ctx.bezierCurveTo(-34, -126, -10, -132, 4, -128); ctx.lineTo(-34, -100); ctx.fill();
  ctx.fillStyle = A.accent; ctx.fillRect(-35, -106, 76, 6);
  ctx.fillStyle = '#0c0c0f'; ctx.beginPath(); ctx.moveTo(38, -101); ctx.quadraticCurveTo(66, -100, 62, -94); ctx.lineTo(36, -96); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = A.accent; ctx.beginPath(); ctx.arc(14, -118, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e83a22'; ctx.beginPath(); ctx.ellipse(14, -118, 2.8, 5.5, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  const hand = drawArm(ctx, pose, 'front', A, { cuff: A.accent });
  drawItem(ctx, pose.item, hand, A);
  // epaulette on the front shoulder
  ctx.save(); ctx.translate(10, DIM.shoulderY - 2); ctx.fillStyle = A.accent; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(-11, -6, 22, 8, 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.5; for (let i = -9; i <= 9; i += 3) { ctx.beginPath(); ctx.moveTo(i, 2); ctx.lineTo(i, 9); ctx.stroke(); }
  ctx.restore();
  ctx.restore();
}

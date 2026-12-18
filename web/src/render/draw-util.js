/* Shared drawing helpers for the puppet rig (legs, arms, outlines, mouths). */
export const DIM = { hipY: -64, thigh: 30, shin: 34, upper: 31, lower: 29, shoulderY: -52 };
export const rad = (d) => (d * Math.PI) / 180;
export const OUT = '#0a0a0c';

export function stroke(ctx, pts, width, color, outline = OUT, ow = 3.5) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = outline; ctx.lineWidth = width + ow * 2; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
export function limb(ox, oy, a1, len1, rel, len2) {
  const x1 = ox + Math.sin(rad(a1)) * len1, y1 = oy + Math.cos(rad(a1)) * len1;
  const a2 = a1 + rel;
  return { p0: [ox, oy], p1: [x1, y1], p2: [x1 + Math.sin(rad(a2)) * len2, y1 + Math.cos(rad(a2)) * len2], a2 };
}
export function blob(ctx, x, y, rx, ry, fill, rot = 0, outline = OUT, lw = 3.5) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.stroke();
}

// Legs hang from the hip (origin of the caller's transform is the floor, hip at DIM.hipY).
export function drawLeg(ctx, pose, which, A, kind = 'shoe') {
  const [hipA, rel] = which === 'front' ? pose.fl : pose.bl;
  const hx = which === 'front' ? 8 : -8;
  const L = limb(hx, DIM.hipY + 2, hipA, DIM.thigh, rel, DIM.shin);
  stroke(ctx, [L.p0, L.p1, L.p2], 17, which === 'front' ? A.suit2 : A.suit);
  const [fx, fy] = L.p2;
  // shoe, pointing forward, tilted with the shin
  ctx.save(); ctx.translate(fx, fy); ctx.rotate(rad(L.a2 * 0.6));
  blob(ctx, 8, -2, 14, 8, kind === 'boot' ? '#17171b' : '#0d0d10');
  if (kind === 'boot') { ctx.fillStyle = A.accent; ctx.fillRect(-4, -14, 10, 3); }
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(10, -6, 6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Arms attach to the torso frame (origin at the hip, rotated by lean). Shoulder at y = DIM.shoulderY.
export function drawArm(ctx, pose, which, A, opts = {}) {
  const [a1, rel] = which === 'front' ? pose.fa : pose.ba;
  const sx = which === 'front' ? 10 : -10;
  const L = limb(sx, DIM.shoulderY, a1, DIM.upper, rel, DIM.lower);
  stroke(ctx, [L.p0, L.p1, L.p2], 15, which === 'front' ? A.suit2 : A.suit);
  if (opts.cuff) { ctx.save(); ctx.translate(L.p2[0], L.p2[1]); ctx.rotate(-rad(L.a2) + Math.PI); ctx.fillStyle = opts.cuff; ctx.fillRect(-9, -2, 18, 5); ctx.restore(); }
  const [hx, hy] = L.p2;
  blob(ctx, hx, hy, 11, 10.5, A.glove);
  ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(hx - 3, hy - 4, 4, 2.4, -0.5, 0, Math.PI * 2); ctx.fill();
  return { hx, hy, ang: L.a2 };
}

export function drawMouth(ctx, kind, cx, cy, scale = 1) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(scale, scale);
  ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.lineJoin = 'round';
  if (kind === 'shout') {
    ctx.beginPath(); ctx.ellipse(0, 4, 13, 11, 0, 0, Math.PI * 2); ctx.fillStyle = '#3b0b12'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.rect(-10, -5, 20, 6); ctx.fill();
    ctx.fillStyle = '#e8566d'; ctx.beginPath(); ctx.ellipse(0, 11, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'ow') {
    ctx.beginPath(); ctx.moveTo(-10, 6); ctx.quadraticCurveTo(0, -6, 10, 6); ctx.quadraticCurveTo(0, 16, -10, 6); ctx.fillStyle = '#3b0b12'; ctx.fill(); ctx.stroke();
  } else if (kind === 'smirk') {
    ctx.beginPath(); ctx.moveTo(-12, 3); ctx.quadraticCurveTo(2, 10, 16, -4); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(4, 5); ctx.lineTo(14, -2); ctx.lineTo(9, 7); ctx.fill();
  } else { // grin
    ctx.beginPath(); ctx.moveTo(-15, -3); ctx.quadraticCurveTo(0, 18, 17, -5); ctx.quadraticCurveTo(2, 3, -15, -3);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-5, 1); ctx.lineTo(-4, 8); ctx.moveTo(4, 1); ctx.lineTo(5, 8); ctx.stroke();
  }
  ctx.restore();
}

export function drawBrows(ctx, x, y, brow, spread = 22, len = 16) {
  ctx.save(); ctx.strokeStyle = OUT; ctx.lineCap = 'round'; ctx.lineWidth = 5;
  const k = brow * 7;
  ctx.beginPath(); ctx.moveTo(x - 2, y - k * 0.6); ctx.lineTo(x + len, y + k); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + spread, y + k); ctx.lineTo(x + spread + len, y - k * 0.7); ctx.stroke();
  ctx.restore();
}

export function drawItem(ctx, item, hand, A) {
  if (!item) return;
  const { hx, hy, ang } = hand;
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(rad(90 - ang));
  if (item === 'gun') {
    ctx.fillStyle = '#25252b'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(4, -8, 32, 11, 3); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(2, 1, 9, 14, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7fd13b'; ctx.fillRect(14, -5, 10, 3);
  } else if (item === 'sprayer') {
    ctx.fillStyle = '#3f6a16'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(2, -10, 34, 16, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9fe5ff'; ctx.beginPath(); ctx.roundRect(8, -8, 14, 12, 3); ctx.fill();
    ctx.fillStyle = '#25252b'; ctx.beginPath(); ctx.roundRect(34, -6, 12, 8, 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

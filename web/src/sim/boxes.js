import { BODY } from './constants.js';

// Boxes are {x0,y0,x1,y1} in world space. World y is 0 at the floor and negative upward.
export function hurtbox(f) {
  const w = BODY.w / 2;
  switch (f.state) {
    case 'crouch': return { x0: f.x - w, x1: f.x + w, y0: f.y - BODY.crouchH, y1: f.y };
    case 'launch': case 'ko': return { x0: f.x - 40, x1: f.x + 40, y0: f.y - 100, y1: f.y - 10 };
    default: break;
  }
  if (f.state === 'attack' && f.crouchMove) return { x0: f.x - w, x1: f.x + w, y0: f.y - BODY.crouchH, y1: f.y };
  if (f.y < 0) return { x0: f.x - w, x1: f.x + w, y0: f.y - BODY.airH, y1: f.y };
  return { x0: f.x - w, x1: f.x + w, y0: f.y - BODY.standH, y1: f.y };
}

// box = [x, y, w, h]; x is distance forward of the fighter's center to the near edge.
export function hitboxWorld(f, box) {
  const [bx, by, bw, bh] = box;
  const x0 = f.facing > 0 ? f.x + bx : f.x - bx - bw;
  return { x0, x1: x0 + bw, y0: f.y + by, y1: f.y + by + bh };
}
export function projBox(p) {
  return { x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2 };
}
export function overlap(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

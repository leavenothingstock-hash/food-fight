import '../web/src/data/roster.js';
import { createMatch, stepMatch } from '../web/src/sim/match.js';
import { BTN, PHASE } from '../web/src/sim/constants.js';
export { BTN, PHASE, createMatch, stepMatch };

export function fightReady(opts = {}) {
  const m = createMatch(opts);
  for (let i = 0; i < 100 && m.phase !== PHASE.FIGHT; i++) stepMatch(m, [0, 0]);
  if (m.phase !== PHASE.FIGHT) throw new Error('never reached fight phase');
  return m;
}
// run n frames; a and b may be numbers or (m, i) => number
export function run(m, n, a = 0, b = 0) {
  for (let i = 0; i < n; i++) stepMatch(m, [typeof a === 'function' ? a(m, i) : a, typeof b === 'function' ? b(m, i) : b]);
  return m;
}
export function press(m, btn, hold = 1, dirs = 0, other = 0) {
  // press one frame then release for p1
  stepMatch(m, [btn | dirs, other]);
  for (let i = 1; i < hold; i++) stepMatch(m, [dirs, other]);
}
// Put fighters at a set distance, neutral
export function place(m, d, x = 0) {
  m.fighters[0].x = x - d / 2; m.fighters[1].x = x + d / 2;
}

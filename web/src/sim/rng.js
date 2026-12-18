// Tiny seeded PRNG (mulberry32). The state lives inside the match object so it
// snapshots and restores with everything else.
export function nextRand(holder) {
  holder.rng = (holder.rng + 0x6D2B79F5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

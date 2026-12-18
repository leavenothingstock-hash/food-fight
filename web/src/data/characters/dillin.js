/* Double-O-Dill (Agent Dillin): balanced fighter / secret agent.
   Canon (Double-O-Dill repo, docs/ART_BIBLE.md): textured green pickle, tuxedo, bow tie,
   sunglasses, expressive face; confident, occasionally inept, convinced he's the world's
   best spy. Catchphrases below come from that repo's dialogue table. */
import { registerCharacter } from '../../sim/registry.js';

const seed = (o = {}) => ({
  kind: 'seed', x: 62, y: -108, vx: 11.5, vy: 0, w: 26, h: 14, dmg: 28, level: 'mid',
  hitstun: 15, blockstun: 10, pushHit: 3, pushBlock: 2, life: 80, chip: 3, hitstop: 4,
  spark: 'seed', ...o,
});

export const dillin = registerCharacter({
  id: 'dillin',
  name: 'Double-O-Dill',
  short: 'DILLIN',
  title: 'Agent Dillin',
  role: 'Balanced / Secret Agent',
  blurb: 'A pickle superspy with ridiculous confidence and surprisingly effective combat skills.',
  portrait: 'assets/portraits/dillin.webp',
  tint: '#7fd13b',
  stats: { maxHp: 1000, walk: 4.2, walkBack: 3.4, jumpVy: 17.5, jumpVx: 5.2 },
  voice: { pitch: 0.85, rate: 1.05 },
  moves: {
    stand_light: {
      kind: 'light', anim: 'jab', name: 'Spy Jab', startup: 4, active: 3, recovery: 6,
      hits: [{ from: 4, to: 6, box: [18, -128, 58, 30], dmg: 42, level: 'mid', hitstun: 14, blockstun: 9, pushHit: 4, pushBlock: 3, hitstop: 5, spark: 'light' }],
      cancel: { onHit: ['light', 'heavy', 'special'], onBlock: ['light', 'heavy', 'special'] },
    },
    stand_heavy: {
      kind: 'heavy', anim: 'heavy', name: 'Attache Smash', startup: 11, active: 4, recovery: 17,
      motion: [{ from: 6, to: 12, vx: 2.5 }],
      hits: [{ from: 11, to: 14, box: [22, -138, 82, 46], dmg: 98, level: 'mid', hitstun: 24, blockstun: 15, pushHit: 6, pushBlock: 6, hitstop: 9, knock: 'launch', launch: [4.5, -9], spark: 'heavy' }],
      cancel: { onHit: ['special', 'super'], onBlock: ['special'] },
    },
    crouch_light: {
      kind: 'light', anim: 'crouch_jab', name: 'Low Poke', crouch: true, startup: 5, active: 3, recovery: 7,
      hits: [{ from: 5, to: 7, box: [16, -38, 66, 30], dmg: 34, level: 'low', hitstun: 14, blockstun: 9, pushHit: 4, pushBlock: 3, hitstop: 5, spark: 'light' }],
      cancel: { onHit: ['light', 'special'], onBlock: ['light', 'special'] },
    },
    crouch_heavy: {
      kind: 'heavy', anim: 'crouch_heavy', name: 'Martini Sweep', crouch: true, startup: 9, active: 4, recovery: 21,
      hits: [{ from: 9, to: 12, box: [10, -34, 108, 34], dmg: 78, level: 'low', hitstun: 26, blockstun: 14, pushHit: 5, pushBlock: 5, hitstop: 8, knock: 'launch', launch: [2.8, -7.5], spark: 'heavy' }],
      cancel: { onHit: ['special'], onBlock: [] },
    },
    air_light: {
      kind: 'light', anim: 'air_jab', name: 'Jump Kick', air: true, startup: 5, active: 7, recovery: 4,
      hits: [{ from: 5, to: 11, box: [12, -90, 62, 56], dmg: 40, level: 'high', hitstun: 16, blockstun: 11, pushHit: 4, pushBlock: 3, hitstop: 5, spark: 'light' }],
    },
    air_heavy: {
      kind: 'heavy', anim: 'air_heavy', name: 'Meteor Dill', air: true, startup: 9, active: 7, recovery: 5,
      hits: [{ from: 9, to: 15, box: [8, -84, 66, 84], dmg: 82, level: 'high', hitstun: 22, blockstun: 14, pushHit: 6, pushBlock: 5, hitstop: 8, knock: 'launch', launch: [3.5, -4], spark: 'heavy' }],
    },
    throw: {
      kind: 'throw', anim: 'throw', name: 'Tuxedo Toss', throw: true, startup: 4, active: 2, recovery: 26,
      hits: [{ from: 4, to: 5, box: [0, -120, 64, 100], dmg: 130, level: 'throw', hitstun: 30, hitstop: 10, knock: 'launch', launch: [-6.5, -10], spark: 'heavy', fx: 'throw' }],
    },
    sp_n: {
      kind: 'special', anim: 'shoot', name: 'Seed Shooter', startup: 12, active: 14, recovery: 16,
      spawns: [{ frame: 12, proj: seed() }, { frame: 18, proj: seed() }, { frame: 24, proj: seed({ dmg: 36, knock: 'launch', launch: [3.5, -6], hitstun: 22 }) }],
    },
    sp_d: {
      kind: 'special', anim: 'spray', name: 'Brine Blast', startup: 14, active: 10, recovery: 26, meterGain: 6,
      fx: [{ frame: 14, name: 'brineSpray' }],
      hits: [{ from: 14, to: 23, box: [28, -116, 170, 56], dmg: 84, level: 'mid', hitstun: 24, blockstun: 16, pushHit: 12, pushBlock: 11, hitstop: 8, knock: 'launch', launch: [9, -6], spark: 'brine', chip: 10 }],
    },
    sp_f: {
      kind: 'special', anim: 'dive', name: 'Dill Dive', startup: 10, active: 22, recovery: 16, endsOnLand: true, landLag: 12,
      motion: [{ from: 8, to: 8, vx: 6.5, vy: -13.5 }],
      hits: [{ from: 16, to: 40, box: [4, -92, 74, 96], dmg: 88, level: 'high', hitstun: 22, blockstun: 15, pushHit: 6, pushBlock: 6, hitstop: 8, knock: 'launch', launch: [4, -6], spark: 'heavy' }],
    },
    sp_u: {
      kind: 'special', anim: 'protocol', name: 'Pickle Protocol', startup: 16, active: 2, recovery: 14, cost: 25,
      buff: { frame: 16, frames: 360 },
      fx: [{ frame: 16, name: 'protocolOn' }],
    },
    super: {
      kind: 'super', anim: 'super', name: 'LICENSE TO DILL', cost: 100, startup: 14, active: 80, recovery: 22, freeze: 46,
      invuln: { from: 0, to: 20 },
      fx: [{ frame: 0, name: 'superFlash' }],
      motion: [{ from: 10, to: 22, vx: 9 }],
      hits: [
        { from: 14, to: 22, box: [10, -140, 130, 110], dmg: 58, level: 'mid', hitstun: 60, hitstop: 8, spark: 'heavy', locksTarget: true },
        { from: 36, to: 36, auto: true, pushHit: 0, dmg: 34, hitstun: 60, hitstop: 6, spark: 'light', fx: 'gadget' },
        { from: 44, to: 44, auto: true, pushHit: 0, dmg: 34, hitstun: 60, hitstop: 6, spark: 'light', fx: 'gadget' },
        { from: 52, to: 52, auto: true, pushHit: 0, dmg: 34, hitstun: 60, hitstop: 6, spark: 'seed', fx: 'seedVolley' },
        { from: 60, to: 60, auto: true, pushHit: 0, dmg: 34, hitstun: 60, hitstop: 6, spark: 'seed', fx: 'seedVolley' },
        { from: 82, to: 82, auto: true, pushHit: 0, dmg: 150, hitstun: 40, hitstop: 16, knock: 'launch', launch: [10, -14], spark: 'brine', fx: 'brineFinale' },
      ],
    },
  },
  moveList: [
    { name: 'Spy Jab', input: 'Light', note: 'Chains into Light, Heavy, Special' },
    { name: 'Attache Smash', input: 'Heavy', note: 'Launches. Cancel into Special' },
    { name: 'Martini Sweep', input: 'Down + Heavy', note: 'Low sweep, knocks down' },
    { name: 'Tuxedo Toss', input: 'Light + Heavy (or Throw)', note: 'Beats blocking' },
    { name: 'Seed Shooter', input: 'Special', note: 'Three pickle seeds' },
    { name: 'Brine Blast', input: 'Down + Special', note: 'Pressurized blast, big pushback' },
    { name: 'Dill Dive', input: 'Forward + Special', note: 'Overhead aerial dive' },
    { name: 'Pickle Protocol', input: 'Up + Special', note: 'Costs 25 meter. More damage and speed' },
    { name: 'LICENSE TO DILL', input: 'Super (full meter)', note: 'Gadgets, seeds, brine finale' },
  ],
  introLine: "I'm kind of a big dill.",
  taunts: ['Dill with it.', "You're about to get jarred.", 'Sounds like somebody needs to get pickled.', 'Brined, not fried.'],
  hurtLines: ['Ow! My tuxedo!', 'That was NOT in the briefing!'],
  victoryLines: ["You've just been preserved.", "I'm gonna make salsa out of you!", 'Dill with it.', "Pickle. We've been over this."],
  finisher: {
    id: 'pickle_jar', name: "YOU'VE BEEN PICKLED", duration: 330,
    line: "You've just been preserved.", tag: 'Shelf life: forever.',
  },
  ai: { range: 230, zoner: 0.5, rush: 0.2, anti: 0.4, special: { sp_n: 0.5, sp_d: 0.2, sp_f: 0.2, sp_u: 0.1 } },
  art: {
    body: '#86b52a', bodyDark: '#4f7d1c', bodyLight: '#c4e05a', warts: '#3f6a16',
    suit: '#17171b', suit2: '#3a3d4e', shirt: '#f3f3f0', accent: '#e8c53a', glove: '#101012', stem: '#6f9a22',
  },
});

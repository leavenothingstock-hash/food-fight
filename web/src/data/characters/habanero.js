/* Herr Habanero: main villain and theatrical mastermind (S.P.I.C.E.). Canon (Double-O-Dill
   repo, docs/ART_BIBLE.md): red pepper, cape, ornate uniform, black officer's cap with gold
   laurel emblem, gold epaulettes, mustache and goatee, leather gloves, plays every absurd
   speech with complete seriousness. Habanero calls Dillin a pathetic cucumber. */
import { registerCharacter } from '../../sim/registry.js';

export const habanero = registerCharacter({
  id: 'habanero',
  name: 'Herr Habanero',
  short: 'HABANERO',
  title: 'S.P.I.C.E. Mastermind',
  role: 'Aggressive Rushdown / Fire',
  blurb: 'A theatrical supervillain obsessed with conquering the food world. Monologues mid-combo.',
  portrait: 'assets/portraits/habanero.webp',
  tint: '#ff4a1c',
  stats: { maxHp: 960, walk: 4.9, walkBack: 3.8, jumpVy: 17, jumpVx: 5.8 },
  voice: { pitch: 0.55, rate: 0.95 },
  moves: {
    stand_light: {
      kind: 'light', anim: 'jab', name: 'Glove Slap', startup: 3, active: 3, recovery: 6,
      hits: [{ from: 3, to: 5, box: [18, -126, 56, 30], dmg: 40, level: 'mid', hitstun: 13, blockstun: 9, pushHit: 4, pushBlock: 3, hitstop: 5, spark: 'light' }],
      cancel: { onHit: ['light', 'heavy', 'special'], onBlock: ['light', 'heavy', 'special'] },
    },
    stand_heavy: {
      kind: 'heavy', anim: 'heavy', name: 'Flaming Fist', startup: 10, active: 4, recovery: 17,
      motion: [{ from: 5, to: 11, vx: 3.2 }],
      hits: [{ from: 10, to: 13, box: [22, -138, 80, 46], dmg: 104, level: 'mid', hitstun: 24, blockstun: 15, pushHit: 6, pushBlock: 6, hitstop: 9, knock: 'launch', launch: [4.5, -9], spark: 'fire' }],
      cancel: { onHit: ['special', 'super'], onBlock: ['special'] },
    },
    crouch_light: {
      kind: 'light', anim: 'crouch_jab', name: 'Boot Tap', crouch: true, startup: 5, active: 3, recovery: 6,
      hits: [{ from: 5, to: 7, box: [14, -36, 66, 30], dmg: 32, level: 'low', hitstun: 13, blockstun: 9, pushHit: 4, pushBlock: 3, hitstop: 5, spark: 'light' }],
      cancel: { onHit: ['light', 'special'], onBlock: ['light', 'special'] },
    },
    crouch_heavy: {
      kind: 'heavy', anim: 'crouch_heavy', name: 'Cape Sweep', crouch: true, startup: 9, active: 4, recovery: 20,
      hits: [{ from: 9, to: 12, box: [10, -34, 112, 34], dmg: 80, level: 'low', hitstun: 26, blockstun: 14, pushHit: 5, pushBlock: 5, hitstop: 8, knock: 'launch', launch: [2.8, -7.5], spark: 'heavy' }],
      cancel: { onHit: ['special'], onBlock: [] },
    },
    air_light: {
      kind: 'light', anim: 'air_jab', name: 'Spur Kick', air: true, startup: 4, active: 7, recovery: 4,
      hits: [{ from: 4, to: 10, box: [12, -90, 62, 56], dmg: 38, level: 'high', hitstun: 16, blockstun: 11, pushHit: 4, pushBlock: 3, hitstop: 5, spark: 'light' }],
    },
    air_heavy: {
      kind: 'heavy', anim: 'air_heavy', name: 'Hot Stomp', air: true, startup: 9, active: 7, recovery: 5,
      hits: [{ from: 9, to: 15, box: [8, -84, 66, 84], dmg: 84, level: 'high', hitstun: 22, blockstun: 14, pushHit: 6, pushBlock: 5, hitstop: 8, knock: 'launch', launch: [3.5, -4], spark: 'fire' }],
    },
    throw: {
      kind: 'throw', anim: 'throw', name: 'Villain Hug', throw: true, startup: 4, active: 2, recovery: 26,
      hits: [{ from: 4, to: 5, box: [0, -120, 64, 100], dmg: 135, level: 'throw', hitstun: 30, hitstop: 10, knock: 'launch', launch: [-6.5, -10], spark: 'fire', fx: 'throw' }],
    },
    sp_n: {
      kind: 'special', anim: 'cannon', name: 'Capsaicin Cannon', startup: 16, active: 4, recovery: 22,
      spawns: [{ frame: 16, proj: {
        kind: 'pepper', x: 66, y: -104, vx: 8.2, vy: 0, w: 46, h: 34, dmg: 88, level: 'mid',
        hitstun: 24, blockstun: 16, pushHit: 6, pushBlock: 5, life: 120, chip: 10, hitstop: 8,
        knock: 'launch', launch: [4.5, -7], spark: 'fire',
      } }],
    },
    sp_f: {
      kind: 'special', anim: 'surge', name: 'Scoville Surge', startup: 8, active: 20, recovery: 22,
      motion: [{ from: 8, to: 26, vx: 13 }],
      fx: [{ frame: 8, name: 'flameTrail' }],
      hits: [{ from: 9, to: 27, box: [6, -128, 76, 118], dmg: 78, level: 'mid', hitstun: 22, blockstun: 17, pushHit: 10, pushBlock: 9, hitstop: 8, knock: 'launch', launch: [6, -7], spark: 'fire', chip: 8 }],
    },
    sp_d: {
      kind: 'special', anim: 'pepper_spray', name: 'Pepper Spray', startup: 8, active: 14, recovery: 20,
      fx: [{ frame: 8, name: 'capsaicinCloud' }],
      hits: [{ from: 8, to: 21, box: [10, -122, 118, 88], dmg: 52, level: 'mid', hitstun: 22, blockstun: 14, pushHit: 4, pushBlock: 4, hitstop: 6, spark: 'fire', chip: 16, burn: { frames: 120, tick: 14, dmg: 6 } }],
    },
    sp_u: {
      kind: 'special', anim: 'uppercut', name: 'Inferno Uppercut', startup: 5, active: 9, recovery: 22, endsOnLand: true, landLag: 16,
      invuln: { from: 0, to: 11 },
      motion: [{ from: 5, to: 5, vx: 2.5, vy: -15 }],
      fx: [{ frame: 5, name: 'flameRise' }],
      hits: [{ from: 5, to: 15, box: [4, -170, 70, 150], dmg: 124, level: 'mid', hitstun: 40, blockstun: 20, pushHit: 4, pushBlock: 6, hitstop: 9, knock: 'launch', launch: [3, -14], spark: 'fire' }],
    },
    super: {
      kind: 'super', anim: 'super', name: 'ONE MILLION SCOVILLE', cost: 100, startup: 14, active: 84, recovery: 24, freeze: 46,
      invuln: { from: 0, to: 20 },
      fx: [{ frame: 0, name: 'superFlash' }],
      hits: [
        { from: 14, to: 22, box: [0, -150, 150, 140], dmg: 52, level: 'mid', hitstun: 70, hitstop: 8, spark: 'fire', locksTarget: true },
        { from: 34, to: 34, auto: true, pushHit: 0, dmg: 30, hitstun: 70, hitstop: 5, spark: 'fire', fx: 'firestorm' },
        { from: 42, to: 42, auto: true, pushHit: 0, dmg: 30, hitstun: 70, hitstop: 5, spark: 'fire', fx: 'firestorm' },
        { from: 50, to: 50, auto: true, pushHit: 0, dmg: 30, hitstun: 70, hitstop: 5, spark: 'fire', fx: 'firestorm' },
        { from: 58, to: 58, auto: true, pushHit: 0, dmg: 30, hitstun: 70, hitstop: 5, spark: 'fire', fx: 'firestorm' },
        { from: 66, to: 66, auto: true, pushHit: 0, dmg: 30, hitstun: 70, hitstop: 5, spark: 'fire', fx: 'firestorm' },
        { from: 88, to: 88, auto: true, pushHit: 0, dmg: 150, hitstun: 40, hitstop: 16, knock: 'launch', launch: [8, -16], spark: 'fire', fx: 'pepperBlast' },
      ],
    },
  },
  moveList: [
    { name: 'Glove Slap', input: 'Light', note: 'Fast. Chains into Light, Heavy, Special' },
    { name: 'Flaming Fist', input: 'Heavy', note: 'Launches. Cancel into Special' },
    { name: 'Cape Sweep', input: 'Down + Heavy', note: 'Low sweep, knocks down' },
    { name: 'Villain Hug', input: 'Light + Heavy (or Throw)', note: 'Beats blocking' },
    { name: 'Capsaicin Cannon', input: 'Special', note: 'Flaming pepper projectile' },
    { name: 'Scoville Surge', input: 'Forward + Special', note: 'Flaming charge' },
    { name: 'Pepper Spray', input: 'Down + Special', note: 'Burning cloud, burns for damage' },
    { name: 'Inferno Uppercut', input: 'Up + Special', note: 'Invincible rising anti-air' },
    { name: 'ONE MILLION SCOVILLE', input: 'Super (full meter)', note: 'Firestorm across the arena' },
  ],
  introLine: 'You cannot handle the heat!',
  taunts: ['Your reign of refrigeration is over!', 'I will make the entire world suffer the burn!', 'Pathetic cucumber!', 'MWAHAHAHA!'],
  hurtLines: ['Impossible!', 'My uniform!'],
  victoryLines: ["NOW THAT'S WHAT I CALL HOT!", 'You cannot handle the heat!', 'Behold, the spice of destiny!', 'Pathetic cucumber!'],
  finisher: {
    id: 'salsa_supreme', name: 'SALSA SUPREME', duration: 330,
    line: "NOW THAT'S WHAT I CALL HOT!", tag: 'Medium. Extra spicy.',
  },
  ai: { range: 120, zoner: 0.15, rush: 0.7, anti: 0.5, special: { sp_n: 0.25, sp_d: 0.15, sp_f: 0.3, sp_u: 0.1 } },
  art: {
    body: '#d8301b', bodyDark: '#8f1409', bodyLight: '#ff7b4f', warts: '#a01a0c',
    suit: '#141417', suit2: '#3b2f33', shirt: '#e9e2cf', accent: '#e8b93a', glove: '#0c0c0e', stem: '#5f8a25',
  },
});

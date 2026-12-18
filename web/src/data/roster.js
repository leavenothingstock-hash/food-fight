/* Roster. Playable fighters register themselves with the sim (see characters/*.js).
   Locked entries reserve a slot in the select screen: the roster grid supports 12 or more
   fighters without code changes. To add a fighter, create data/characters/<id>.js,
   import it here and replace its locked entry.  canon:true means the character is
   established in the Double-O-Dill repo (docs/ART_BIBLE.md); canon:false means proposed. */
import './characters/dillin.js';
import './characters/habanero.js';
import { getCharacter } from '../sim/registry.js';

const locked = (id, name, role, tint, canon = true, portrait = null) =>
  ({ id, name, role, tint, canon, portrait, locked: true });

export const ROSTER = [
  { id: 'dillin', locked: false },
  { id: 'habanero', locked: false },
  locked('brine', 'Brine', 'Intelligence and infiltration', '#5fbf6a', true, 'assets/portraits/brine.webp'),
  locked('tater', 'Tater', 'Heavy weapons and muscle', '#c99a5b', true, 'assets/portraits/tater.webp'),
  locked('garlic', 'Garlic', 'Tech, gadgets and drones', '#9fc6ff', true, 'assets/portraits/garlic.webp'),
  locked('tommy', 'Tommy', 'Transport and support', '#e0452f', true, 'assets/portraits/tommy.webp'),
  locked('scoville', 'Scoville', 'S.P.I.C.E. bruiser', '#ff8a1c'),
  locked('chippa', 'Chippa', 'S.P.I.C.E. sharpshooter', '#6fb04a'),
  locked('capsaicin', 'Prof. Capsaicin', 'S.P.I.C.E. mad scientist', '#ffc233'),
  locked('cayenne', 'Cayenne', 'S.P.I.C.E. infiltrator', '#d8301b'),
  locked('onion', 'Onion Ninja', 'Proposed: stealth', '#b58fd0', false),
  locked('corn', 'Corn Slinger', 'Proposed: gunslinger', '#f2d24a', false),
];

export function rosterEntry(slotIndex) {
  const r = ROSTER[slotIndex];
  if (!r) return null;
  if (r.locked) return r;
  const c = getCharacter(r.id);
  return { id: c.id, name: c.name, short: c.short, role: c.role, tint: c.tint, portrait: c.portrait, locked: false };
}
export function playableIds() { return ROSTER.filter(r => !r.locked).map(r => r.id); }

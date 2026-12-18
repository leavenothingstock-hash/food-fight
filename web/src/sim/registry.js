// Character registry. Characters are pure data (see data/characters/*.js).
const chars = new Map();

export function registerCharacter(def) {
  for (const [id, mv] of Object.entries(def.moves)) {
    mv.id = id;
    mv.total = mv.startup + mv.active + mv.recovery;
    mv.hits = mv.hits || [];
    mv.spawns = mv.spawns || [];
    mv.motion = mv.motion || [];
    mv.cancel = mv.cancel || { onHit: [], onBlock: [] };
    mv.cancel.onHit = mv.cancel.onHit || [];
    mv.cancel.onBlock = mv.cancel.onBlock || [];
  }
  chars.set(def.id, def);
  return def;
}
export function getCharacter(id) {
  const c = chars.get(id);
  if (!c) throw new Error('Unknown character: ' + id);
  return c;
}
export function hasCharacter(id) { return chars.has(id); }
export function allCharacters() { return [...chars.values()]; }

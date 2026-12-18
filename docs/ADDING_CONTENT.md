# Adding a fighter or a stage

## A fighter

1. Copy `web/src/data/characters/dillin.js` to `<id>.js`. Fill in: `id`, `name`, `short`, `role`, `tint`, `portrait`, `hp`, `walkSpeed` etc, `moves` (see below), `moveList` (text for the pause screen), `introLine`, `victoryLines`, `finisher`, `ai` tuning and `art` colors. Finish with `registerCharacter(def)`.
2. In `web/src/data/roster.js`, import the file and replace that fighter's `locked(...)` entry with `{ id: '<id>', locked: false }`.
3. Draw it: add `web/src/render/art-<id>.js` modelled on `art-dillin.js` and pick it in `drawFighter` (`render/rig.js`). Reuse the shared poses, or add character specific poses to `ATTACKS`.
4. Finisher: add an entry to `FINISHERS` in `render/finishers.js` keyed by `finisher.id`.
5. Add a few tests (see `tests/sim.test.mjs`) and run `npm test`. The AI stress test covers any registered fighter, so add it to the pairings in `tests/ai.test.mjs`.

### Move data

A move needs `kind` (light, heavy, special, super, throw), `anim`, `startup`, `active`, `recovery`, and `hits: [{ from, to, box:[x,y,w,h], dmg, hitstun, blockstun, kb, ... }]`. Look at the Dillin and Habanero files for projectiles (`spawns`), motion (`motion`), cancels, meter cost and scripted super chains (`locksTarget` plus `auto` hits). Everything is counted in frames at 60 Hz.

## A stage

1. Add an entry to `web/src/data/stages.js` (id, name, blurb, music track, accent).
2. Add a draw function in `web/src/render/stages.js`: `draw(ctx, camX, time)` for the background, `drawFloor`, and optional `drawFront` for foreground. Cache static layers in offscreen canvases.
3. It then appears in Stage Select automatically.

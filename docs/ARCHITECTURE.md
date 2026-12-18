# Architecture

## Engine choice: custom Canvas2D engine, no dependencies

The brief allows a game engine or web tech. This project uses plain ES modules and Canvas2D because:

- Zero install and one-file distribution: open a URL or double-click a single HTML file.
- A fighting game needs a bit-exact, fixed-step, deterministic simulation. Engines (Phaser, Godot) own the update loop and physics, which works against that. Here the simulation is ~1000 lines of plain functions we fully control.
- The brief asks for rollback-readiness; that needs the whole game state to be plain data that can be copied. Easy in plain JS, awkward inside a scene graph.

Trade-off: no editor, no built-in animation tools, and we write menus ourselves. If you later want Godot or a native build, the data files (`src/data/characters/*.js`) and the simulation logic are the part to port.

## Layers

```
input (devices) -> bitmask per player ->  sim.stepMatch(state, [p1, p2])  -> state + events
                                                    |                              |
                                          renderer reads state            audio / fx / hud read events
```

- `sim/` knows nothing about the browser. It runs under Node in the tests.
- Rendering, audio and FX only read state and events. They never write to the simulation.
- `main.js` owns time: a 60 Hz accumulator calls `stepMatch` zero or more times per display frame, then renders once.

## The simulation (`src/sim`)

- State is plain JSON-able data. RNG is a seeded mulberry32 stored in the state.
- Input is a bitmask (`BTN` in `constants.js`). Directions are absolute; the sim converts to forward/back by facing.
- Per frame: update buffers, update each fighter (state machine: idle, walk, crouch, jump, attack, hitstun, blockstun, down, wakeup, ko, win...), resolve body push, resolve hits (hitbox vs hurtbox), projectiles, round flow.
- Moves are data: startup/active/recovery, hitboxes per frame range, damage, hitstun/blockstun, knockback, launch, cancels (`cancel.onHit/onBlock`), meter gain, spawns, scripted super hits.
- Combat features: hit-stop, super freeze, combo damage scaling (0.9 per hit, floor 0.4), juggle limit, high/low/mid blocking, throws that ignore block, throw clash-free chord (Light+Heavy within 3 frames), 6-frame input buffer, knockdown and wakeup.
- Match flow: intro, fight, KO (slow-mo), round end, finish-him window, finisher, match end. Best of 3 by default.
- `snapshotMatch` / `restoreMatch` serialize the whole state. A test checks that restoring a snapshot and replaying the same inputs gives an identical state.

## Netcode plan (not implemented)

Rollback netcode fits this design directly:

1. Each client sends its input bitmask for each frame.
2. Keep a ring buffer of the last ~8 snapshots and all inputs.
3. Predict the remote input as "same as last frame". When the real input arrives and differs, `restoreMatch` the snapshot from that frame and re-run `stepMatch` up to now.
4. Events must be buffered per frame so that FX and sound are only played once the frame can no longer change (or de-duplicated by `frame` + `type`). The sim already stamps events with their frame.
5. The AI and the renderer are outside the simulation, so they do not affect sync.

Things still to do for real netplay: a transport (WebRTC data channel via a signalling server), input delay tuning, checksums every N frames to detect desync, and cheaper snapshots than JSON.

## AI (`sim/ai.js`)

`createAI({difficulty, seed}).think(match, slot)` returns a button mask. It is deterministic given the seed and reads only the public match state, never the opponent's pending input. Difficulty controls reaction delay, block probability, anti-air, projectile response, combo chaining and aggression. Nightmare beat Easy in at least 4 of 6 test matches.

## Rendering

- 960x540 logical canvas scaled to fit the window.
- Characters are a procedural puppet rig: `render/rig.js` blends poses (limb angles) per state and per move; `art-*.js` paint each character from shapes. This keeps the repo free of sprite files and makes every move readable. To switch to sprite sheets later, replace `drawFighter` per character.
- Stages (`render/stages.js`): parallax layers cached in offscreen canvases plus animated overlays.
- `render/fx.js` handles sparks, impact words, fire, brine, shake and flashes from sim events. `render/finishers.js` holds the finisher cinematics.

## Audio

Synthesized with Web Audio (no files): SFX, a small step-sequencer for three music tracks, and the browser speech synthesis for voice lines. `audio.js` documents which functions to replace with samples or recorded voices.

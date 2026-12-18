# Double-O-Dill: Food Fight — Claude Code Instructions

## Mission
Build a real, playable, browser-first, 1-on-1 arcade fighting game called **Double-O-Dill: Food Fight**, set in the same universe as the original Double-O-Dill FPS. **Code and test the game; do not stop at planning.**

## Canon and repositories
- **This repository is the ONLY destination for Food Fight code:** https://github.com/leavenothingstock-hash/food-fight
- **Read-only canon/reference repository:** https://github.com/leavenothingstock-hash/Double-O-Dill
- Inspect the original game's characters, story, artwork, weapons and assets before making creative decisions. Preserve established canon. Do not commit to or modify the original FPS repository. If assets need reuse, copy only when licensing and provenance permit; document their origin.
- The lead hero is **Dillin / Double-O-Dill**, a pickle secret agent with a team. **Herr Habanero** is a major villain. Food-themed weapons include seeds, brine, and capsaicin. Humor is over-the-top spy parody, including lines such as “I'm gonna make salsa out of you!”
- Treat suggestions below as provisional where the original repository has more specific canon.

## Game vision
A responsive **2D side-view 1v1 fighter** inspired by the combat feel of Street Fighter, Killer Instinct and Mortal Kombat, but with original gameplay, art, sounds, names and code. Vibrant, expressive anthropomorphic-food characters, animated themed stages, ridiculous non-gory finishers and comedic spy-movie dialogue. The core is skill-based combat, not a simple button-mashing animation.

## First playable vertical slice (highest priority)
Implement and actually run/test:
1. Dillin vs Herr Habanero on one arena.
2. Fixed 60 Hz combat simulation; left/right movement, facing, jump, crouch, light/heavy attacks, block, knockback, hitstun, recovery, health, timer, best-of-three rounds, win/lose/reset.
3. Correct hitboxes/hurtboxes, pushboxes (fighters cannot pass through each other), stage boundaries, frame-based move data, deterministic damage/state transitions.
4. Keyboard controls, configurable mapping, browser Gamepad API for two controllers; two-player local versus and solo versus basic AI. Never claim physical controller testing unless performed.
5. Hit sparks, impact effects, hit-stop, basic animation, readable HUD and audio placeholders.
6. Instructions to run locally, build for web and play. Automated tests for combat rules and a verified runnable build.

### Combat design
Accessible four-button scheme: light, heavy, special, block; directional combinations unlock advanced moves. Include jump/crouch and configurable controller mapping. Architecture should support throws, combos, special meter, ultimates, taunts, training mode, frame data and character-specific moves. Favor readable, balanced attacks with startup/active/recovery frames and distinct ranges.

### First two fighters
**Dillin (balanced spy):** Seed Shooter projectile, Brine Blast knockback, Dill Dive aerial attack, Pickle Protocol temporary buff. Ultimate: **LICENSE TO DILL**, a spectacular gadget/seed/brine sequence. Comedic finisher: **YOU'VE BEEN PICKLED**, sealing the rival in an enormous pickle jar.

**Herr Habanero (aggressive rushdown):** Capsaicin Cannon projectile, Scoville Surge dash, Pepper Spray close-range cloud, Inferno Uppercut anti-air. Ultimate: **ONE MILLION SCOVILLE**, a pepper firestorm. Comedic finisher: **SALSA SUPREME**, a cartoon salsa-blender gag, without gore.

Make these moves distinct in speed, range, risk and counterplay. Implement a functional subset first; add the rest iteratively.

## Story
Herr Habanero runs an underground international food-fighter tournament as cover for a world-domination scheme. Dillin infiltrates it, meets allies and rivals, and exposes the plot. Preserve original canon where it conflicts with this provisional premise. Support data-driven pre/post-fight dialogue, arcade progression, comic-book cutscenes, boss encounters and character endings later.

## Stages
- **Pickle Facility:** vats, conveyors, machinery, secret-agent equipment and warning lights.
- **Habanero Headquarters:** villainous pepper fortress, dramatic lighting, fire/lava motifs.
Start with one readable stage. Animated backgrounds must not obscure fighters.

## Roadmap
**Milestone 1:** Two-character playable vertical slice with keyboard, controllers, local versus, AI, combat, rounds and tests.
**Milestone 2:** Specials, combos, throws, meters, ultimates, stronger combat feedback and audio.
**Milestone 3:** Polished main menu, character/stage selection, HUD, animation, two stages, victory and comedic finishing moves.
**Milestone 4:** Additional canon fighters, up to a 12-character extensible roster, story, arcade, training and tournament modes. Possible *new* fighters only if consistent with canon: tomato assassin, armored potato, onion ninja, corn gunslinger, cheese wrestler, mushroom fighter, broccoli martial artist, hotdog mercenary.
**Milestone 5:** Native Android/iOS/desktop export evaluation and cross-platform online multiplayer.

## Engineering requirements
- Evaluate **Godot 4 vs Phaser** briefly, especially web performance, browser controller support, Android/iOS exports and maintainability. Prefer Godot 4 if its web export constraints are acceptable; otherwise explain the choice. Then start coding.
- Keep simulation, input, rendering, animations, audio, AI, UI, character definitions, story and future networking modular.
- Use data-driven character/move definitions; don't bake character logic into the engine.
- Fixed-timestep input abstraction and reproducible state updates so future rollback netcode is feasible. Document deterministic pitfalls (physics, RNG, floating point, engine behavior). **Do not build online servers yet.**
- Future online design should consider rollback, input prediction, desync detection, matchmaking, private rooms, dedicated-server vs peer-hosted cost, and cross-platform play.
- Target 60 FPS on ordinary desktops; plan browser, Android/iPhone with Bluetooth controllers and optional touch controls.
- Replaceable temporary art is acceptable, but avoid plain rectangles as final character art. No copyrighted assets from other fighting games.
- Tests: movement, hit detection, blocking, damage, state transitions, round reset, boundaries, and AI sanity. Clearly distinguish automated tests from manual playtests.
- Provide a concise README, controls, setup/build steps, architecture notes and milestones. Commit working changes in small, meaningful units. Do not force-push or overwrite existing work.

## Immediate execution order
1. Inspect this repository and the original Double-O-Dill repository.
2. Summarize verified canon/assets and note missing information.
3. Pick engine with a short rationale.
4. Scaffold **this repository** (root project, not a subfolder in the FPS repository).
5. Implement combat loop and two fighters; create first arena.
6. Implement keyboard, Gamepad API support, local versus and AI.
7. Build/run/tests; fix issues discovered.
8. Report exact play instructions, tested features and remaining gaps.
9. Continue toward the next milestone rather than producing only design documents.

**Success criterion:** a playable browser build where Double-O-Dill and Herr Habanero can fight and finish a match.

*The world is about to get itself into a pickle.*

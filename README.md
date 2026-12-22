# Double-O-Dill: Food Fight

## Illustrated arcade game

Open the **index.html at the repository root** to play Double-O-Dill against Herr Habanero. For a hosted copy, keep that file and the entire `playtest/` directory together. No build step, sign-in or network connection is required.

Start fight opens **Arcade**, a ladder of five fights across the three arenas. Each fight is harder than the last. After a loss, choose Continue to repeat the same fight. The clock adds up fighting time only. Each fighter keeps a separate place, best time and longest win streak in the browser. Nothing is sent anywhere.

Win a match by knockout and your fighter finishes it. Dillin seals Habanero in a pickle jar. Habanero spins Dillin through the salsa blender. It takes about two and a half seconds, and a press skips it. Visitors who ask for less motion see only the last picture. Draws and wins on the clock have no finisher.

Choose **vs Computer** in the Mode menu for one match at the level you pick, or **2 Players** to play together on one device. Pick your fighter in the You menu. You always use the first keyboard layout, touch or a controller. The first fighter to win two rounds takes the match. Each round lasts up to 99 seconds. The computer starts at **Normal**. Choose **Easy** for more reaction time, or **Hard** for tighter defense. You can change difficulty during play without restarting. After a match, choose Rematch or take the suggested next level.

Choose **Pickle Facility**, **Habanero HQ** or **Dam Good Pickle** in the arena menu next to Start. Preview a stage on the title screen, or change it during a match or drill without resetting the action. The floor and combat rules are the same in all three. Habanero HQ and Dam Good Pickle use original backgrounds generated with OpenAI ImageGen using the cabinet’s existing arena as a layout reference. The canvas adds embers and snowfall, which respect reduced motion.

| Action | Dillin | Herr Habanero | Standard controller |
|---|---|---|---|
| Move | A, D | Left, Right | Left stick or D-pad |
| Jump | W | Up | A / Cross |
| Crouch | S | Down | Left stick down or D-pad down |
| Punch | F | J | X / Square |
| Heavy | G | K | Y / Triangle |
| Special | H | L | B / Circle |
| Block | R | U | LB / L1 |
| Ultimate | T | I | RB / R1 |

Press Enter to start or rematch. P or Escape pauses and resumes. Restart appears while a fight is paused. On a controller, use Start or Menu. Switching away or unplugging the controller you are using pauses an active fight until you resume it.

Walking into a rival stops you at contact. Hold toward them and jump to escape a corner. Landing a hit interrupts an attack that's still winding up. Melee strikes and shots that land on the same tick count together. A simultaneous knockout draws the round.

| Move | How to use it | Counter |
|---|---|---|
| Duck | Hold Crouch on the ground to slip under a seed shot or fireball | A standing punch connects |
| Low jab | Crouch + Punch beats a standing guard | Crouch + Block |
| Sweep | Crouch + Heavy reaches farther but takes longer to recover | Crouch + Block or jump |
| Overhead | Jump and use Punch or Heavy against a low guard | Stand and Block |

### Signature moves and combos

| Action | Dillin | Herr Habanero |
|---|---|---|
| Special | Seed shot | Capsaicin Cannon |
| Crouch + Special on the ground | Brine Blast pushes your rival back | Inferno Uppercut catches a jump |
| Jump, then Special while airborne | Dill Dive | Scoville Surge |
| Ultimate with full power | License to Dill | One Million Scoville |

Stand and block to defend against the aerial specials or uppercut. Either guard stops the blast. Get close and tap **Punch**, then **Heavy** for two hits and 20 damage. For three hits and 27 damage, tap **Punch** twice, then **Heavy**. Release between punches and press the next button within a quarter second. A block or miss breaks the chain. The counter shows connected hits and actual damage.

### Power and Ultimates

Each round starts at zero power. Earn two points for every point of damage you land with regular attacks, one point for each point of damage you take from a clean hit, or five points for blocking a hit. At 100, tap **Ultimate** on the ground. You spend the full meter on startup, even if the rival dodges, interrupts or blocks. Ultimates cannot refill your own meter.

| Ultimate | Best range | Damage if all three hits land |
|---|---|---|
| Dillin’s License to Dill | Fire a seed volley and brine jet from up to half a stage away | 28 |
| Habanero’s One Million Scoville | Step in close for a faster firestorm | 32 |

Guard high or low to reduce the damage. Time a jump or get outside the attack’s range to dodge.

### Training

Choose **Training** on the title screen or in the Mode menu. Pick either fighter and control them with the first keyboard layout, a connected controller or the touch buttons. **Stand** gives you a stationary rival and five practice goals. Try the two-hit combo, both signature moves, the three-hit combo and your Ultimate. Training keeps your power full. An Ultimate can set your best hit count, but the combo drills require the actual punches. Change the rival to **Guard high**, **Guard low**, **Shoot** or **Jump** to practice counters.

The timer is off and health refills automatically. Check the readout for your last hit and damage, plus your best combo length. **Reset**, Enter or the controller's View / Select button immediately resets the drill at its starting distance. Resetting or changing the rival keeps your best and goals. Changing fighter or leaving training clears them.

The move name appears under your fighter’s name. A cyan arc marks a low guard. The computer reacts to visible moves after a delay and learns repeated attacks within the round. On Normal and Hard it also learns to stand and guard against jumping strikes, then punches back. Land first and sweep to beat that guard. Keep landing with a low jab and it learns to duck as well.

Choose **Sound off** in the header to turn effects on. The cabinet creates its own short sounds for movement, strikes, guards, projectiles, rounds and the match win. It starts silent on a first visit. If you left the sound on, it returns with the next Start.

The browser also remembers your fighter, level, arena and whether you last chose Arcade or vs Computer. The game plays the same with storage blocked.

A hit holds both fighters for a moment, flashes and shakes the arena. The view moves in while the fighters are close. Both happen only in `playtest/graphics.js`. The simulation, its clock and the inputs never wait, so the online rooms can share the renderer. Reduced motion turns off the shake and keeps the full view.

The touch controls operate your fighter. Slide your thumb between the arrows and Crouch, or from an arrow up to Jump to leap that way. The strike buttons name the move they will do while you crouch or jump. Use a second finger to strike or block. In 2 Players mode, Habanero uses the second keyboard layout or the second connected controller. Turn a phone sideways for the largest arena. The menus return when you pause.

Run `node --test tests/prototype.test.mjs tests/combat.test.mjs tests/audio.test.mjs tests/graphics.test.mjs` to check the illustrated game. These tests cover combat, input replay, simulated controllers and touch events. `npm test` runs both games’ tests.

### Replaying a fight

The illustrated game loads `playtest/combat.js` before the renderer and browser controls. The same classic script runs without a DOM. Call `createFight(difficulty, seed)` for a new match. The default is `normal` with a fixed seed. The levels are `easy`, `normal` and `hard`, plus `steady`, `sharp` and `tough` for the steps of the ladder. The cabinet supplies a fresh unsigned 32 bit seed on each start. Call `stepFight(state, first, second)` once per 60 Hz simulation tick, including during intros and round breaks. Each call updates the state in place.

Each seat uses nine bits. Combine the values for held buttons each tick. Zero releases all buttons. Use `null` for either seat to enable the computer there. The local controller also accepts nine values in the same order to preserve analog movement.

| Left | Right | Jump | Punch | Heavy | Special | Block | Crouch | Ultimate |
|---|---|---|---|---|---|---|---|---|
| 1 | 2 | 4 | 8 | 16 | 32 | 64 | 128 | 256 |

Save the state with `structuredClone` or JSON and record the next tick index alongside it. Restore that state and replay the same inputs from that tick using the same code revision. Record the starting seed, difficulty and any difficulty changes when replaying from inputs alone. Keep full numeric precision. The optional fourth argument `onBurst(x, y, color, count)` supplies cosmetic effects to the renderer. Omit it when replaying. Particle randomness and display timing stay outside combat.

## Alternate game in web/

The remaining sections cover the separate `web/` version, including its own controls, menus, fighters, training and portable build. `npm start` and `npm run build` target that version.

A 2D one-on-one arcade fighting game set in the Double-O-Dill universe. It runs in any modern desktop browser with no install and no runtime dependencies.

**Playable now:** Double-O-Dill (balanced spy pickle) vs Herr Habanero (rushdown fire pepper), on two animated stages, with Local Versus, Single Player (4 AI difficulties) and Training modes, super moves, and a finishing move for each fighter.

## Run it

```
npm start            # serves ./web on http://localhost:8080  (needs Node 20+, nothing to install)
```

Open the URL, press Enter. Or build one portable file you can double-click:

```
npm install          # one dev dependency (esbuild), only needed for the build
npm run build        # writes dist/Double-O-Dill-Food-Fight.html
npm test             # automated tests for both versions
```

## Controls (all remappable under Main Menu > Controls, saved in the browser)

| Action | Player 1 keyboard | Player 2 keyboard | Gamepad (standard layout) |
|---|---|---|---|
| Move / crouch / jump | W A S D | Arrow keys | D-pad or left stick |
| Light | J | , | X (button 2) |
| Heavy | K | . | Y (button 3) |
| Special | L | / | B (button 1) |
| Block | U | Right Shift | A or LT |
| Super | I | Enter | RB or RT |
| Throw | O | ' | LB |

- Light + Heavy together is also a throw. Throws beat blocking.
- Specials depend on direction: Special, Down+Special, Forward+Special, Up+Special. Directions are relative to the opponent. See the in-game Move List (Pause > Move List).
- Blocking: hold Block. Low attacks (sweeps) must be blocked crouching (Block + Down), overheads (like Dill Dive) must be blocked standing.
- Two controllers: pad 1 drives P1, pad 2 drives P2. In Single Player and Training every device drives your fighter.
- Menus: arrows or WASD, Enter/Space/J confirm, Esc/Backspace/K back, P pauses. Gamepad: D-pad, A confirm, B back, Start pause.
- On touch devices an on-screen button overlay appears (basic, P1 only, untested on real devices).

## Game modes

| Mode | Status |
|---|---|
| Local Versus | Done |
| Single Player vs CPU (Easy / Normal / Hard / Nightmare) | Done |
| Training (dummy: stand, crouch, jump, block, CPU; infinite meter; input display; combo damage readout) | Done |
| Arcade ladder, Story, Tournament | Menu entries reserved, not built |
| Online | Not built. The simulation is rollback-ready, see `docs/ARCHITECTURE.md` |

## The fighters

**Double-O-Dill** (HP 1000): Spy Jab, Attache Smash, Martini Sweep, Tuxedo Toss (throw), Seed Shooter, Brine Blast, Dill Dive, Pickle Protocol (damage and speed buff, costs 25 meter). Ultimate: **LICENSE TO DILL**. Finisher: **YOU'VE BEEN PICKLED** (a giant jar).

**Herr Habanero** (HP 960): Capsaicin Cannon, Scoville Surge, Pepper Spray, Inferno Uppercut, burn damage over time. Ultimate: **ONE MILLION SCOVILLE**. Finisher: **SALSA SUPREME** (a blender, "NOW THAT'S WHAT I CALL HOT!"). Both finishers are cartoon comedy, nothing graphic.

Win the final round by a KO and "FINISH HIM!" appears for five seconds. Press Super to trigger your finisher. The CPU triggers its own.

## Project layout

```
web/                  everything the browser loads
  index.html, style.css
  src/main.js         game shell: 60 Hz loop, screen state machine, modes, AI/dummy wiring
  src/sim/            deterministic simulation (no DOM, no audio, no devices)
  src/data/           characters, roster, stages: pure data
  src/input/          keyboard + Gamepad API + touch -> button bitmask, rebinding
  src/render/         canvas renderer, puppet rig, stages, FX, HUD, finisher cinematics
  src/audio/          synthesized sound, music sequencer, speech-synth voice lines
  src/ui/ui.js        all menu screens
  assets/portraits/   character portrait images (see Art credits)
tests/                node --test suites
tools/                serve.mjs (static server), build.mjs (single-file build)
docs/                 ARCHITECTURE.md, ADDING_CONTENT.md, ROADMAP.md, MASTER_PROMPT.md (original brief)
```

## Adding a fighter or a stage

See `docs/ADDING_CONTENT.md`. A fighter is one data file plus an art painter, and the character select grid already has 12 slots (10 are locked placeholders).

## What has and has not been tested

Tested by automated tests (`npm test`): the simulation (movement, hit/hurt boxes, blocking rules, throws, knockdowns, combo scaling, projectiles, supers, KO, rounds, timer, finisher window, training mode), determinism and snapshot/restore equality, a 20,000 frame random-input stress run, AI vs AI full matches, AI difficulty ordering, and input mapping (keyboard, simulated gamepads, rebinding, menu edges).

Tested by running the real page in headless Chrome and looking at screenshots: title, main menu, character select, stage select, a Single Player fight, Training, pause and move list, both finisher sequences end to end through the results screen, and the single-file build. No console errors in those runs.

**Not tested:** real gamepad hardware (only simulated pads), real touch devices, Firefox and Safari, sound quality (audio ran without errors but nobody has listened to it), speech-synthesis voices (they depend on the OS), 60 fps on low-end machines, and long play sessions by a human. Treat gameplay balance as untuned.

## Art credits and rights

Fighters and stages are drawn in code (procedural puppet rig), so there are no art files for them. The portraits in `web/assets/portraits/` were copied from the Double-O-Dill repository. That repository notes that no commercial-rights clearance was supplied for those images, so treat them as placeholders until you confirm the rights or replace them.

## License

Not chosen yet. Add one before publishing.

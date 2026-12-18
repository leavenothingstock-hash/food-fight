# PROJECT: DOUBLE-O-DILL — FOOD FIGHT
## Full Game Development Instructions for Claude Code

You are the lead game developer, game designer, and technical architect for a new video game called **Double-O-Dill: Food Fight**.

Your assignment is to build an actual, playable, polished 1-on-1 fighting game based on the existing Double-O-Dill universe.

**This is a development assignment, not simply a request for a game design document. I want you to write the code, implement the gameplay, create the project structure, and progressively build a functioning game.**

### 1. EXISTING UNIVERSE AND SOURCE MATERIAL

The game is a spin-off of our existing project:

**GitHub Repository:**
https://github.com/leavenothingstock-hash/Double-O-Dill

First, inspect the repository and identify all existing characters, lore, artwork, storylines, weapons, and other creative assets.

Preserve continuity with the existing Double-O-Dill universe.

Our established concepts include:

- **Double-O-Dill (Dillin):** The main protagonist, a secret-agent-style pickle.
- **Herr Habanero:** A major villain and antagonist.
- **Dillin's Team:** Supporting heroes and allies established in the original project.
- **Food-based weapons:** Seed projectiles, capsaicin attacks, spicy explosives, and other creative food-themed weaponry.
- **Humor:** Ridiculous spy-movie dialogue, food puns, over-the-top villains, and memorable catchphrases.

One established example of the humor:

"I'm gonna make salsa out of you!"

The game should feel like an absurd animated action movie that takes itself just seriously enough to be funny.

**Important:** The repository is the source of truth for established characters and lore. Do not overwrite existing canon or invent replacement backstories for established characters. Where information is missing, propose additions that fit the universe.

This is a separate game within the same franchise. Do not destroy, overwrite, or fundamentally restructure the existing FPS project.

---

# 2. GAME CONCEPT

## Double-O-Dill: Food Fight

**Genre:** 2D one-on-one arcade fighting game.

**Inspirations:**
- Street Fighter
- Mortal Kombat
- Killer Instinct
- Super Smash Bros. (personality and humor)
- Injustice

We are not copying any of these games. We are taking inspiration from their responsiveness, combat mechanics, presentation, and personality.

### Visual Direction

Create a vibrant, colorful, high-quality cartoon fighting game.

Desired aesthetic:

- Detailed 2D characters with expressive animations.
- Bold outlines and exaggerated facial expressions.
- Dynamic lighting and colorful environments.
- Visually impressive special attacks.
- Animated stage backgrounds.
- Comedic impact effects.
- Explosive, ridiculous finishing moves.

The characters should look like actual anthropomorphic food characters, not generic humans wearing food costumes.

For example, Dillin should clearly be a pickle secret agent, complete with his established personality and spy equipment.

Herr Habanero should be a menacing, theatrical habanero pepper villain.

The overall presentation should feel like a professionally produced indie fighting game.

---

# 3. CORE GAMEPLAY

The game must feature responsive, skill-based, one-on-one fighting.

### Basic Combat

Implement:

- Movement left and right.
- Jumping.
- Crouching.
- Light attacks.
- Heavy attacks.
- Blocking.
- Throws.
- Special attacks.
- Combos.
- Knockback.
- Hit reactions.
- Knockdowns.
- Recovery animations.
- Health bars.
- Round timer.
- Best-of-three-round matches.
- Victory and defeat animations.

### Combat Design

The controls should be approachable for casual players while allowing more advanced combinations.

Each fighter should have:

1. A unique fighting style.
2. Distinct movement characteristics.
3. Multiple normal attacks.
4. At least three special moves.
5. One ultimate attack.
6. A unique finishing move.
7. Personalized taunts.
8. Unique victory dialogue.

The game should feel responsive and satisfying rather than floaty or sluggish.

### Combat Feedback

Include:

- Hit sparks.
- Screen shake.
- Impact sounds.
- Brief hit-stop effects.
- Combo counters.
- Special-move visual effects.
- Character-specific attack effects.

All attacks must use properly synchronized hitboxes, hurtboxes, animations, and damage calculations.

---

# 4. CHARACTER ROSTER

Start with the established characters from the original Double-O-Dill universe.

At minimum, the first playable build should include:

## FIGHTER 1: DOUBLE-O-DILL

**Role:** Balanced fighter / secret agent.

Dillin is a pickle superspy with ridiculous confidence and surprisingly effective combat skills.

### Fighting Style

A combination of martial arts, spy gadgets, and pickle-themed attacks.

### Suggested Special Moves

**Seed Shooter**
Dillin fires rapid pickle seeds across the arena.

**Brine Blast**
A pressurized blast of pickle brine knocks opponents backward.

**Dill Dive**
An acrobatic aerial attack.

**Pickle Protocol**
A temporary defensive or offensive power-up.

### Ultimate Attack

**LICENSE TO DILL**

Dillin activates an elaborate secret-agent attack sequence involving gadgets, seed projectiles, and an explosive brine finale.

### Finishing Move

**YOU'VE BEEN PICKLED**

An absurd cinematic sequence in which the opponent gets trapped inside a giant pickle jar.

The jar lid slams shut.

Dillin straightens his tie and delivers a ridiculous one-liner.

---

## FIGHTER 2: HERR HABANERO

**Role:** Aggressive rushdown / fire-based fighter.

Herr Habanero is a theatrical supervillain obsessed with conquering the food world.

He should have an exaggerated villainous personality and a tendency to deliver absurd monologues.

### Suggested Special Moves

**Capsaicin Cannon**
Launches a flaming pepper projectile.

**Scoville Surge**
A fast charging attack surrounded by flames.

**Pepper Spray**
A short-range cloud of burning capsaicin.

**Inferno Uppercut**
A rising fiery attack.

### Ultimate Attack

**ONE MILLION SCOVILLE**

Herr Habanero unleashes a spectacular firestorm across the arena.

The opponent is launched into the air amid an explosion of peppers and flames.

### Finishing Move

**SALSA SUPREME**

The opponent is launched into an enormous cartoon salsa blender.

The sequence should be absurd and comedic rather than graphically violent.

Herr Habanero laughs maniacally and announces:

"NOW THAT'S WHAT I CALL HOT!"

---

# 5. EXPANDED ROSTER

After implementing the first two fighters, identify additional established characters from the original repository.

Build a roster system that supports at least 12 fighters without requiring major architectural changes.

If additional characters are needed, propose food-themed fighters that fit the existing universe.

Potential concepts include:

- A tomato assassin.
- A heavily armored potato.
- A stealthy onion ninja.
- A corn-themed gunslinger.
- A cheese-based wrestler.
- A mysterious mushroom fighter.
- A broccoli martial arts master.
- A hotdog mercenary.

These are suggestions, not established canon.

Give every character a unique silhouette, personality, fighting style, special moves, and comedic finishing sequence.

**Do not attempt to fully implement all 12 characters in the first milestone.**

Prioritize making the first two fighters genuinely fun to play.

---

# 6. STORY MODE

Create a story mode connected to the original Double-O-Dill storyline.

The premise:

Herr Habanero is expanding his plans for world domination.

Rather than relying exclusively on conventional weapons, he has organized an underground international fighting tournament.

The tournament is secretly being used to identify the world's strongest fighters and harness their abilities for his evil plans.

Double-O-Dill infiltrates the tournament to uncover the conspiracy.

Along the way, Dillin encounters allies, rivals, bizarre food-themed villains, and increasingly ridiculous situations.

### Story Presentation

Use:

- Animated comic-book-style cutscenes.
- Character dialogue.
- Pre-fight conversations.
- Post-fight banter.
- Rival encounters.
- Boss battles.
- Multiple character endings.

Story mode should eventually allow players to experience different perspectives by choosing different fighters.

### Story Structure

The initial campaign should follow Dillin.

Later expansions should provide alternate storylines for other fighters.

Keep story content data-driven so dialogue, encounters, and cutscenes can be added without rewriting the combat engine.

---

# 7. GAME MODES

Design the architecture to support the following modes.

### Phase 1 — Required

**Local Versus**
Two players fight on the same device.

**Single Player**
One human fights against a computer-controlled opponent.

**Training Mode**
Players practice moves and combos.

### Phase 2

**Arcade Mode**
Fight through a sequence of increasingly difficult opponents.

**Story Mode**
Progress through the Double-O-Dill narrative.

**Tournament Mode**
A bracket-based competition.

### Phase 3

**Online Multiplayer**
Players compete over the internet.

**Private Matches**
Friends can create private rooms.

**Ranked Matches**
Competitive matchmaking and rankings.

**Cross-Platform Multiplayer**
Browser, Android, and iPhone users can compete against each other.

Do not build the entire online infrastructure immediately, but make architectural decisions now that will support it later.

---

# 8. CONTROLLER SUPPORT

Controller support is a major requirement.

The game must support:

- Keyboard controls.
- Xbox-compatible controllers.
- PlayStation-compatible controllers where supported.
- Standard USB controllers.
- Bluetooth controllers.
- Two controllers simultaneously for local multiplayer.

Implement configurable controls and controller detection.

Provide sensible default button mappings.

The game must remain playable with a keyboard alone.

Support the browser Gamepad API.

For mobile platforms, plan for both Bluetooth controllers and optional touchscreen controls.

---

# 9. TECHNICAL ARCHITECTURE

Our initial target is a browser-based game.

However, we want the ability to release it on:

- Desktop browsers.
- Android.
- iPhone.
- Potentially Windows, Linux, and macOS.

### Engine Selection

Evaluate the best technical approach before implementation.

Consider:

**Godot 4**
A strong candidate for a full-featured 2D fighting game with desktop, web, and mobile export options.

**Phaser**
A strong candidate for a browser-first game using JavaScript or TypeScript.

**Other suitable engines**
Consider alternatives if they offer a meaningful advantage.

My preference is to use a mature, open-source engine without expensive licensing requirements.

Choose the engine based on:

1. Responsive fighting-game combat.
2. Browser performance.
3. Controller compatibility.
4. Mobile export capabilities.
5. Animation support.
6. Cross-platform multiplayer potential.
7. Ease of maintaining and expanding the game.
8. Development complexity.

Explain your selection briefly, then proceed with implementation.

Do not spend excessive time debating engines.

### Game Architecture

Separate the following systems:

- Combat simulation.
- Character definitions.
- Input handling.
- Animation.
- Rendering.
- Audio.
- AI opponents.
- Game modes.
- User interface.
- Story progression.
- Networking.

Character attributes and moves should be data-driven wherever practical.

Avoid hardcoding character-specific logic into the core engine.

### Multiplayer Considerations

Eventually, we want competitive online multiplayer.

Research and plan for:

- Deterministic combat simulation.
- Rollback netcode.
- Input prediction.
- State synchronization.
- Matchmaking.
- Dedicated servers or suitable alternatives.
- Cross-platform compatibility.
- Reasonable hosting costs.

Do not implement a simplistic networking architecture that would require rewriting the entire combat system later.

The initial version should use a fixed simulation timestep and an input abstraction that can eventually accommodate rollback networking.

---

# 10. ARTWORK AND ANIMATION

The game needs a cohesive visual identity.

Inspect the existing repository for reference artwork.

Use existing character designs when available.

Do not silently replace established designs.

If finished artwork is unavailable, create temporary assets that are visually coherent and easy to replace.

Do not rely on plain rectangles as the final presentation.

### Animation Requirements

Each initial fighter should have animations for:

- Idle.
- Walking.
- Jumping.
- Crouching.
- Light attack.
- Heavy attack.
- Special attacks.
- Blocking.
- Taking damage.
- Knockdown.
- Victory.
- Defeat.

Design the animation system so higher-quality sprite sheets or skeletal animations can replace temporary artwork later.

### Visual Effects

Implement effects for:

- Seeds.
- Brine.
- Capsaicin.
- Flames.
- Explosions.
- Hit impacts.
- Ultimate attacks.

Prioritize clear visual communication during combat.

---

# 11. STAGES

Create at least two playable stages initially.

### Stage 1: THE PICKLE FACILITY

A secret underground pickle-processing facility.

Background elements could include:

- Giant pickle vats.
- Conveyor belts.
- Industrial machinery.
- Secret-agent equipment.
- Animated warning lights.

### Stage 2: HABANERO HEADQUARTERS

Herr Habanero's villainous fortress.

Background elements could include:

- Lava.
- Giant pepper statues.
- Flaming machinery.
- Villainous propaganda.
- Dramatic lighting.

Stage backgrounds should be animated but must not interfere with combat readability.

Eventually, create additional stages tied to the characters and story.

---

# 12. AUDIO

Create an audio system supporting:

- Background music.
- Menu music.
- Character voice lines.
- Combat sound effects.
- Special-move sounds.
- Victory announcements.
- Environmental sounds.

Use temporary audio where necessary.

Keep the audio assets modular so we can later incorporate custom music and voice acting.

The overall soundtrack should be energetic, cinematic, and slightly ridiculous.

---

# 13. USER INTERFACE

Create a polished arcade-style interface.

Required screens:

1. Main menu.
2. Character selection.
3. Stage selection.
4. Versus match.
5. Pause menu.
6. Results screen.
7. Settings.
8. Controls configuration.

### Fighting HUD

Include:

- Character portraits.
- Character names.
- Health bars.
- Round timer.
- Round indicators.
- Special-meter indicators.
- Combo counter.

Use bold, colorful typography and animated transitions.

The interface should look like a real game rather than a developer testing environment.

---

# 14. AI OPPONENTS

Implement computer-controlled fighters.

The initial AI should:

- Approach opponents.
- Maintain appropriate fighting distance.
- Attack.
- Block.
- Jump.
- Use special moves.
- React to player behavior.

Provide adjustable difficulty.

Start with simple but functional AI.

Later, improve it with character-specific tactics.

The AI should not simply read player inputs and counter everything perfectly.

---

# 15. PERFORMANCE TARGETS

Target:

- 60 FPS gameplay on typical desktop hardware.
- Smooth controller input.
- Reasonable loading times.
- Efficient memory usage.
- Support for common browser resolutions.
- Responsive scaling to different screen sizes.

The simulation should operate at a fixed 60 Hz independent of rendering.

Use performance-friendly animation and particle systems.

Do not sacrifice combat responsiveness for unnecessary visual complexity.

---

# 16. DEVELOPMENT MILESTONES

Work incrementally.

## MILESTONE 1: PLAYABLE PROTOTYPE

Deliver a functioning game containing:

- Dillin.
- Herr Habanero.
- One playable arena.
- Character movement.
- Jumping.
- Light and heavy attacks.
- Blocking.
- Health bars.
- Collision detection.
- Win/loss conditions.
- Keyboard controls.
- Controller support.
- One-player versus AI.
- Local two-player mode.

**The game must actually run.**

Do not consider the milestone complete until you have tested it.

## MILESTONE 2: COMBAT EXPANSION

Implement:

- Character-specific special attacks.
- Combos.
- Throws.
- Special meters.
- Ultimate attacks.
- Improved hit reactions.
- Better combat effects.
- Improved animations.
- Sound effects.

## MILESTONE 3: PRESENTATION

Implement:

- Character selection.
- Stage selection.
- Main menu.
- Polished HUD.
- Animated backgrounds.
- Victory animations.
- Finishing moves.
- Improved character artwork.

## MILESTONE 4: CONTENT

Implement:

- Additional fighters.
- Additional stages.
- Arcade mode.
- Story mode.
- Dialogue.
- Cutscenes.

## MILESTONE 5: PLATFORM EXPANSION

Evaluate and prepare:

- Android release.
- iPhone release.
- Desktop packaging.
- Online multiplayer architecture.

---

# 17. TESTING AND QUALITY

Test the game regularly.

At minimum, verify:

- Both characters can move.
- Attacks connect correctly.
- Blocking reduces or prevents appropriate damage.
- Health decreases correctly.
- Characters cannot walk through one another.
- Characters cannot leave the arena.
- Players can win rounds.
- Matches reset properly.
- AI opponents function.
- Controllers work when available.
- Keyboard controls work.
- The game runs without fatal errors.

Implement automated tests for combat calculations and state transitions wherever practical.

Use manual gameplay testing for feel and responsiveness.

Do not claim that controller or visual behavior has been tested unless you actually performed those tests.

---

# 18. PROJECT ORGANIZATION

Keep this game separate from the original FPS.

Recommended structure:

Double-O-Dill/
- Original FPS project
- Food-Fight/
  - Game source
  - Character definitions
  - Assets
  - Audio
  - Stages
  - UI
  - Story
  - Tests
  - Documentation

Adapt this structure to the actual repository after inspecting it.

Do not assume the existing repository uses this layout.

Create a README explaining:

- How to install dependencies.
- How to run the game.
- How to build it.
- How to play.
- How to add new characters.
- How to add new stages.

Document the controls clearly.

Use Git commits to track meaningful development milestones.

Do not push changes or modify the original FPS project without authorization.

---

# 19. IMPORTANT DEVELOPMENT PHILOSOPHY

I want an actual game, not an endless series of planning documents.

Prioritize:

**Playable > Perfect**

Build a functioning vertical slice first.

Then improve it.

Avoid:

- Overengineering.
- Unnecessary dependencies.
- Excessive planning.
- Placeholder functions that never get implemented.
- Giant untested code dumps.
- Claiming features work without verification.

Make reasonable decisions independently.

If something is technically difficult, implement the simplest functional version first while preserving a path for improvement.

Be creative with the characters, humor, special moves, and animations.

This game should be fun, ridiculous, and surprisingly polished.

---

# 20. YOUR FIRST ASSIGNMENT

Begin development now.

Follow this sequence:

1. Inspect the existing Double-O-Dill GitHub repository.
2. Summarize the established characters, lore, and available assets.
3. Select the game engine and briefly explain why.
4. Create the separate Food Fight project structure.
5. Implement the initial combat system.
6. Implement Dillin and Herr Habanero.
7. Build the first playable arena.
8. Add keyboard and controller input.
9. Implement a basic AI opponent.
10. Run the game and verify functionality.
11. Document exactly how I can launch and play it.
12. Report what is complete and what remains.

Do not stop after creating the architecture.

**Your immediate objective is to deliver a playable browser-based fighting game featuring Double-O-Dill versus Herr Habanero.**

Once the first version is functional, we will begin improving the graphics, adding characters, implementing ridiculous finishing moves, and expanding the Double-O-Dill universe.

Let's make a fighting game worthy of the world's most dangerous pickle.

**DOUBLE-O-DILL: FOOD FIGHT**

*The world is about to get itself into a pickle.*
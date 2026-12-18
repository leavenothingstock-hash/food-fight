/* Shared constants for the combat simulation.
   The simulation is a pure function of (state, inputs): no Math.random, no Date.now,
   no DOM. That keeps it deterministic and ready for rollback netcode later. */
export const FPS = 60;

// Input bitmask. Directions are absolute (screen space); the sim converts to forward/back.
export const BTN = Object.freeze({
  LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8,
  LIGHT: 16, HEAVY: 32, SPECIAL: 64, BLOCK: 128, SUPER: 256, THROW: 512,
});

export const ARENA = Object.freeze({ half: 620, wall: 34, maxDist: 820 });
export const PHYS = Object.freeze({ gravity: 0.85, friction: 0.82, launchGravity: 0.78 });
export const BUFFER = 6;            // frames a button press stays "buffered"
export const METER_MAX = 100;
export const ROUND_SECONDS = 99;
export const ROUNDS_TO_WIN = 2;

export const BODY = Object.freeze({
  standH: 150, crouchH: 92, airH: 128, w: 56, pushW: 44,
});

export const PHASE = Object.freeze({
  INTRO: 'intro', FIGHT: 'fight', KO: 'ko', ROUND_END: 'roundEnd',
  FINISH: 'finish', FINISHER: 'finisher', MATCH_END: 'matchEnd',
});

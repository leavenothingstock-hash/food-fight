/* Short, original cabinet effects. No audio files, clock or randomness in combat.
 * Each layer is [start ms, length ms, Hz from, Hz to, gain, noise mix].
 */
function createFightAudio() {
  const effects = {
    on: [[0, 80, 660, 700, .15], [52, 115, 990, 1040, .12]],
    jump: [[0, 145, 180, 720, .09], [0, 90, 310, 490, .07, .6]],
    land: [[0, 90, 115, 34, .20, .22]],
    light: [[0, 85, 580, 155, .13, .88]],
    heavy: [[0, 160, 395, 52, .17, .65]],
    low: [[0, 62, 380, 94, .11, .73], [20, 75, 139, 48, .1]],
    sweep: [[0, 174, 240, 58, .14, .65], [24, 170, 137, 39, .12, .31]],
    overhead: [[0, 105, 910, 164, .14, .68], [54, 124, 240, 44, .16, .5]],
    // Pop and fizz for the brine wave, a falling whistle for the dive,
    // then the pepper's rising roar and the short crack of his dash.
    blast: [[0, 155, 265, 41, .19, .25], [0, 255, 746, 168, .16, .83],
      [29, 100, 410, 880, .09], [91, 96, 620, 1240, .075]],
    dive: [[0, 185, 1150, 128, .12, .28], [50, 156, 508, 40, .16, .81]],
    uppercut: [[0, 275, 99, 330, .18, .43], [4, 225, 284, 970, .12, .66], [46, 191, 105, 67, .1]],
    surge: [[0, 155, 117, 58, .19], [0, 194, 870, 188, .18, .88], [41, 120, 580, 231, .09, .33]],
    combo: [[15, 88, 740, 740, .10], [80, 160, 1110, 1110, .09]],
    triple: [[5, 122, 1110, 1110, .08], [68, 195, 1480, 1480, .08]],
    full: [[15, 119, 554, 554, .095], [75, 128, 831, 831, .09], [136, 285, 1109, 1115, .08]],
    // Cue each pulse separately. A counter-hit can interrupt a long move.
    sight: [[0, 242, 278, 1050, .085], [85, 120, 1600, 1660, .035]],
    lock: [[0, 92, 1760, 880, .11], [18, 117, 370, 90, .13, .4]],
    volley: [[0, 85, 1810, 391, .095, .22], [35, 86, 1650, 237, .11], [74, 81, 1730, 290, .09]],
    jet: [[0, 298, 179, 38, .18], [0, 327, 1890, 235, .2, .83],
      [58, 89, 639, 1290, .07], [135, 151, 530, 886, .065]],
    kindle: [[0, 232, 80, 365, .1], [32, 201, 341, 620, .12, .7]],
    ignite: [[0, 123, 183, 55, .18], [9, 170, 960, 280, .15, .7]],
    roar: [[0, 175, 402, 80, .18, .2], [5, 211, 803, 119, .2, .82]],
    eruption: [[0, 328, 117, 33, .19], [0, 355, 485, 65, .21, .8],
      [72, 159, 390, 320, .11, .7], [116, 188, 800, 132, .09, .87]],
    seed: [[0, 76, 1550, 430, .13], [13, 160, 810, 170, .13, .24]],
    fire: [[0, 215, 130, 48, .19], [0, 290, 560, 150, .20, .86]],
    hit: [[0, 70, 900, 180, .16, .95], [0, 135, 200, 42, .26]],
    crush: [[0, 120, 680, 130, .17, .94], [0, 205, 140, 32, .28], [49, 90, 220, 65, .13]],
    guard: [[0, 125, 1350, 1120, .11], [0, 160, 940, 810, .13], [0, 70, 200, 100, .12, .9]],
    round: [[0, 160, 520, 520, .12], [95, 240, 780, 780, .12]],
    bell: [[0, 355, 735, 732, .12], [0, 380, 1100, 1095, .09], [90, 280, 1468, 1464, .06]],
    win: [[0, 190, 392, 392, .15], [100, 200, 494, 494, .14],
      [200, 260, 587, 587, .15], [330, 440, 784, 788, .13], [330, 380, 1175, 1175, .07]],
  };
  const ultimateCues = {
    license: ['sight', 'lock', 'volley', 'jet'],
    scoville: ['kindle', 'ignite', 'roar', 'eruption'],
  };
  const buffers = new Map();
  const playing = new Set();
  let context = null;
  let previous = null;

  function render(layers) {
    const rate = 24000;
    const duration = Math.max(...layers.map(([delay, ms]) => delay + ms));
    const buffer = context.createBuffer(1, duration * 24, rate);
    const samples = buffer.getChannelData(0);
    let seed = 339, noise = 0;
    for (const [delay, ms, from, to, gain, mix = 0] of layers) {
      let phase = 0;
      for (let i = 0; i < ms * 24; i++) {
        const t = i / (ms * 24);
        const hz = from * Math.pow(to / from, t);
        phase += Math.PI * 2 * hz / rate;
        // A filtered burst of noise gives movement and impacts their texture.
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        noise += (seed / 2147483648 - 1 - noise) * .38;
        const wave = Math.sin(phase) * (1 - mix) + noise * mix;
        const envelope = Math.min(1, i / 60) * (1 - t) ** 2;
        samples[delay * 24 + i] += wave * envelope * gain;
      }
    }
    return buffer;
  }

  function play(name) {
    if (context?.state !== 'running' || document.hidden) return;
    if (!buffers.has(name)) buffers.set(name, render(effects[name]));
    const source = context.createBufferSource();
    source.buffer = buffers.get(name);
    source.connect(context.destination);
    source.onended = () => playing.delete(source);
    playing.add(source);
    source.start();
  }

  function silence() {
    previous = null;
    for (const source of playing) source.stop();
    playing.clear();
  }

  function disable() {
    silence();
    buffers.clear();
    if (context && context.state !== 'closed') context.close().catch(() => {});
    context = null;
  }

  async function enable() {
    if (context) return false;
    let requested;
    try {
      requested = context = new AudioContext();
      await requested.resume();
      if (context !== requested) return false;
      play('on');
      return true;
    } catch {
      if (context === requested) disable();
      return false;
    }
  }

  // A phone call, a lock screen or another app can suspend the sound. Resume
  // it on the next press. A muted cabinet has no context to wake.
  function wake() {
    if (!context || document.hidden || context.state === 'running' || context.state === 'closed') return;
    context.resume().catch(() => {});
  }

  // Read events from successive frames, including when a 20 Hz display
  // skips the exact 60 Hz impact tick. Never replay hits after reconnecting.
  function track(frame) {
    if (!context) return;
    if (frame.waiting || frame.countdown || document.hidden) return silence();
    const old = previous;
    previous = {
      round: frame.round,
      notice: frame.notice,
      fighters: frame.fighters.map(({ y, hp, score, attack, t, combo, meter }) => ({ y, hp, score, attack, t, combo, meter })),
    };
    if (!old) return;
    if (old.round !== frame.round) return play('round');
    for (const f of frame.fighters) {
      const last = old.fighters[f.id];
      const impact = FIGHT_ATTACK_IMPACT[f.attack];
      // Consecutive jabs share a name. Their attack clocks reset.
      const since = last.attack === f.attack && last.t <= f.t ? last.t : 0;
      const ultimate = FIGHT_ULTIMATES[f.attack];
      if (ultimate) {
        // A delayed frame plays only its latest phase, never an entire
        // backlog of sounds on one audio tick.
        let phase = ultimate.phases.length - 1;
        while (phase >= 0 && ultimate.phases[phase].t > f.t) phase--;
        if ((phase < 0 && !since) || (phase >= 0 && since < ultimate.phases[phase].t))
          play(ultimateCues[f.attack][phase + 1]);
      } else if (f.attack && f.t >= impact && since < impact) {
        play(f.attack === 'special' ? (f.id ? 'fire' : 'seed') : f.attack);
      }
      if (f.meter === 100 && last.meter < 100 && !frame.training) play('full');
      if (f.combo >= 2 && f.combo > last.combo) play(f.combo === 3 ? 'triple' : 'combo');
      if (f.hp < last.hp) play(f.block ? 'guard' : last.hp - f.hp > 10 ? 'crush' : 'hit');
      else if (f.y < 426 && last.y === 426 && !f.stun) play('jump');
      else if (f.y === 426 && last.y < 426) play('land');
    }
    if (frame.fighters.some(f => f.score > old.fighters[f.id].score)) play(frame.ended ? 'win' : 'bell');
    else if (frame.notice === 'DRAW!' && old.notice !== frame.notice) play('bell');
  }
  return { enable, disable, silence, wake, track, cue: play, start: () => { silence(); wake(); play('round'); } };
}

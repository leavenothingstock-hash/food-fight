// Browser shell for the illustrated cabinet. Shared rules are in combat.js.
(() => {
  'use strict';
  const cabinet = document.querySelector('.cabinet'),
    C = document.querySelector('#g'),
    c = C.getContext('2d'),
    S = document.querySelector('#status'),
    rivalNote = document.querySelector('#rival-note'),
    startOverlay = document.querySelector('#starting'),
    pauseButton = document.querySelector('#pause'),
    startButton = document.querySelector('#start'),
    audio = createFightAudio(),
    soundButton = document.querySelector('#sound'),
    playButton = document.querySelector('#play'),
    trainButton = document.querySelector('#train'),
    nextButton = document.querySelector('#next'),
    friendLink = document.querySelector('#friend'),
    modeSelect = document.querySelector('#mode'),
    arena = document.querySelector('#arena'),
    ultimateButton = document.querySelector('#ultimate'),
    strikes = [...document.querySelectorAll('.touch-fight [data-action]')]
      .filter(({ dataset }) => dataset.action >= 3 && dataset.action <= 5),
    trainee = document.querySelector('#trainee'),
    dummy = document.querySelector('#dummy'),
    fighterLabel = document.querySelector('.fighter'),
    rivalLabel = document.querySelector('.opponent'),
    feedback = document.querySelector('#feedback'),
    moveName = document.querySelector('#move-name'),
    damage = document.querySelector('#damage'),
    best = document.querySelector('#best'),
    difficulty = document.querySelector('#difficulty'),
    difficultyLabel = document.querySelector('.difficulty'),
    input = createFightInput({
      onStart: () => { if (!run || fight.ended || mode === 'training') start(); },
      onReset: () => { if (mode === 'training') start(); },
      onPause: togglePause,
      onBlur: () => { if (!pause) togglePause(); },
      onUnplug() {
        if (!run || pause || fight.ended) return;
        togglePause();
        noteRival(false);
        S.textContent = 'Controller disconnected. Reconnect it, or use the keyboard or touch controls.';
      },
    });
  let fight = createFight();
  const particles = [];
  let run = false,
    pause = false,
    mode = 'ai',
    last = 0,
    lastPaint = 0,
    needsPaint = true,
    seat = 0,
    width,
    rest = 0,
    ducking = false,
    stance = 0,
    typing = false;
  // Combat advances at 60 Hz. Start a quarter step in, so a 60 or 120 Hz
  // screen never lands on the edge where noise skips a step, then doubles one.
  const STEP = 1000 / 60, HEAD_START = STEP / 4;
  let acc = HEAD_START;
  // Leave the final blow on screen for a second before offering a rematch.
  const REST = 60;
  const levels = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Remember the menus for the next visit. Storage can be blocked, full or
  // hold anything at all, so check every value and play on without it.
  const STORE = 'dillin-food-fight';
  function recall() {
    try {
      const value = JSON.parse(localStorage.getItem(STORE));
      return value && typeof value === 'object' ? value : {};
    } catch {
      return {};
    }
  }
  function remember(change) {
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...recall(), ...change }));
    } catch {
      // This visit still keeps its choices in the menus.
    }
  }
  const saved = recall();
  if (['0', '1'].includes(saved.fighter)) trainee.value = saved.fighter;
  if (Object.hasOwn(levels, saved.level)) difficulty.value = saved.level;
  if (['facility', 'hq', 'dam'].includes(saved.arena)) arena.value = saved.arena;

  const techniques = [
    { ground: 'blast', air: 'dive', ultimate: 'license', shot: 'Seed shot' },
    { ground: 'uppercut', air: 'surge', ultimate: 'scoville', shot: 'Capsaicin Cannon' },
  ];
  const moveNames = {
    light: 'Punch', heavy: 'Heavy', sweep: 'Sweep', low: 'Low jab', overhead: 'Overhead',
    license: 'License to Dill', scoville: 'One Million Scoville',
    blast: 'Brine Blast', dive: 'Dill Dive', uppercut: 'Inferno Uppercut', surge: 'Scoville Surge',
  };
  const drills = {
    block: 'Break high guard with Crouch + Heavy.',
    low: 'Jump, then Punch to beat a low guard.',
    shoot: 'Hold Crouch to duck under the shot.',
    jump: 'Jump and strike your rival in the air.',
  };
  let practice;
  function coach() {
    const { seat, dummy, lastAttack, lastDamage } = fight.training;
    const { bestCombo } = fight.fighters[seat];
    const { ground, air, ultimate, shot } = techniques[seat];
    // A multi-hit Ultimate counts for Best, but cannot finish a jab drill.
    if (fight.training.pair) practice.pair = true;
    if (fight.training.triple) practice.triple = true;
    if (lastAttack === ultimate) practice.ultimate = true;
    if (lastAttack === ground) practice.ground = true;
    if (lastAttack === air) practice.air = true;
    practice.best = Math.max(practice.best, bestCombo);
    const label = lastAttack === 'special' ? shot : moveNames[lastAttack] || 'Ready';
    if (moveName.textContent !== label) moveName.textContent = label;
    if (damage.textContent !== String(lastDamage)) damage.textContent = String(lastDamage);
    if (best.textContent !== String(practice.best)) best.textContent = String(practice.best);
    const hint = drills[dummy] || (!practice.pair ? 'Get close. Tap Punch, then Heavy right away.' :
      !practice.ground ? 'Get close. Crouch + Special for ' + moveNames[ground] + '.' :
      !practice.air ? 'Get close. Jump + Special for ' + moveNames[air] + '.' :
      !practice.triple ? 'Get close. Tap Punch twice, then Heavy.' :
      !practice.ultimate ? 'Tap Ultimate for ' + moveNames[ultimate] + '.' :
      'All five drills complete! Try a guarding rival.');
    const text = pause ? 'Paused · Resume to practice.' : hint;
    if (S.textContent !== text) S.textContent = text;
  }

  function score() {
    const names = ['Dillin ', 'Habanero '];
    if (mode === 'ai') names[1 - seat] = 'CPU ';
    return fight.fighters.map((f, i) => names[i] + f.score).join(' · ');
  }
  // The styles use this to clear the menus away during a fight on a phone.
  function showState() {
    cabinet.dataset.mode = mode;
    cabinet.dataset.state = pause ? 'paused' : rest < REST ? 'fighting' : 'over';
  }
  // Two people need two sets of controls. A phone alone only has one.
  function noteRival(show) {
    rivalNote.hidden = !show;
    S.hidden = show;
  }
  const canUse = (query) => matchMedia(query).matches;
  function start() {
    if (startButton.disabled) return;
    input.newMatch();
    seat = mode === 'local' ? 0 : Number(trainee.value || 0);
    if (mode === 'training') {
      if (fight.training?.seat !== seat) practice = { best: 0, pair: false, triple: false, ground: false, air: false, ultimate: false };
      fight = createTraining(seat, dummy.value || 'idle');
    } else {
      fight = createFight(difficulty.value, Math.floor(Math.random() * 0x100000000));
    }
    acc = HEAD_START;
    rest = 0;
    openSound();
    audio.start();
    particles.length = 0;
    run = true;
    pause = false;
    needsPaint = true;
    startOverlay.hidden = true;
    pauseButton.disabled = false;
    pauseButton.textContent = 'Pause';
    startButton.textContent = fight.training ? 'Reset' : 'Restart';
    if (fight.training) coach();
    else S.textContent = 'First to two rounds wins!';
    noteRival(mode === 'local' && input.controllers() < 2 &&
      canUse('(any-pointer: coarse)') && !canUse('(any-pointer: fine)'));
    showState();
    C.focus({ preventScroll: true });
  }
  function togglePause() {
    if (!run || fight.ended) return;
    input.clearHeld();
    pause = !pause;
    if (pause) audio.silence();
    else audio.wake();
    needsPaint = true;
    pauseButton.textContent = pause ? 'Resume' : 'Pause';
    if (fight.training) coach();
    else S.textContent = (pause ? 'Paused · ' : '') + score();
    showState();
    if (!pause) C.focus({ preventScroll: true });
  }
  function burst(x, y, color, n = 16) {
    for (let i = 0; i < n; i++)
      particles.push({
        x,
        y,
        vx: rnd(-6, 6),
        vy: rnd(-8, 2),
        life: rnd(12, 28),
        color,
      });
  }
  function moveParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      let p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.3;
      if (--p.life <= 0) particles.splice(i, 1);
    }
  }
  function update() {
    if (!run || pause) return;
    if (fight.ended) {
      moveParticles();
      if (++rest === REST) offerRematch();
      return;
    }
    if (fight.delay) {
      input.clearTaps();
      const round = fight.round;
      stepFight(fight);
      audio.track(fight);
      moveParticles();
      if (fight.round !== round) {
        particles.length = 0;
        S.textContent = 'Round ' + fight.round + ' · ' + score();
      }
      return;
    }
    const single = mode !== 'local';
    const mine = input.read(0, single);
    ducking = !!mine[7];
    const rival = single ? null : input.read(1, false);
    if (rival?.some(Boolean)) noteRival(false);
    const swap = mode === 'ai' && seat === 1;
    stepFight(fight, swap ? null : mine, swap ? mine : rival, burst);
    audio.track(fight);
    if (fight.training) coach();
    if (fight.roundComplete) {
      const [a, b] = fight.fighters;
      const result = a.hp === b.hp ? 'Draw' : 'Round ' + fight.round;
      S.textContent = result + ' · ' + score();
      if (fight.ended) {
        noteRival(false);
        pauseButton.disabled = true;
        startButton.textContent = 'Rematch';
        S.textContent = (a.score === 2 ? 'Dillin wins!' : 'Habanero wins!') + ' · ' + score();
      }
    }
    moveParticles();
  }
  // Bring the overlay back with a rematch and one step up or down from here.
  function offerRematch() {
    const won = fight.fighters[seat].score === 2;
    const names = Object.keys(levels);
    const next = mode === 'ai' && names[names.indexOf(fight.difficulty) + (won ? 1 : -1)];
    playButton.textContent = 'Rematch';
    nextButton.hidden = !next;
    if (next) {
      nextButton.textContent = 'Try ' + levels[next];
      nextButton.onclick = () => {
        difficulty.value = next;
        remember({ level: next });
        start();
      };
    }
    friendLink.hidden = mode !== 'ai' || !!next || !won;
    trainButton.hidden = mode !== 'ai' || !!next || won;
    startOverlay.hidden = false;
    showState();
    if (typing) playButton.focus({ preventScroll: true });
  }
  // The same button does something else from a crouch or a jump. Say so while
  // it lasts. Standing keeps the plain names that the help and drills use.
  function nameStrikes(f) {
    const live = run && !pause && !fight.ended && !fight.delay && !f.stun;
    // Inferno Uppercut leaves the floor too, but it is not a jump.
    const next = !live ? 0 : f.y < FIGHT_FLOOR && f.attack !== 'uppercut' ? 2 : ducking ? 1 : 0;
    if (stance === next * 2 + seat) return;
    stance = next * 2 + seat;
    for (const button of strikes) {
      const move = fightAttack(seat, next === 2, (1 << button.dataset.action) | (next === 1 ? 128 : 0));
      const name = moveNames[move] || 'Special';
      if (button.textContent !== name) button.textContent = name;
    }
  }
  function draw() {
    const f = fight.fighters[seat];
    nameStrikes(f);
    const ready = run && !pause && !fight.ended && !fight.delay && f.meter === FULL_METER &&
      f.y === FIGHT_FLOOR && !f.attack && !f.stun && !f.cd && !f.block;
    const label = ready ? 'Ultimate · Ready' : 'Ultimate · ' + f.meter + '%';
    if (ultimateButton.textContent !== label) ultimateButton.textContent = label;
    if (ultimateButton.getAttribute('aria-disabled') !== String(!ready)) {
      ultimateButton.setAttribute('aria-disabled', String(!ready));
    }
    // The artwork is laid out on a 960 by 540 stage at any canvas size.
    c.setTransform(C.width / 960, 0, 0, C.width / 960, 0, 0);
    paintFoodFight(c, {
      ...fight, arena: arena.value || 'facility', particles, run, pause, width,
      you: mode === 'ai' ? seat : undefined,
      bell: fight.ended ? rest : fight.roundComplete ? 140 - fight.noticeTicks : undefined,
    });
  }
  // A timestamp can arrive a little early or late. Read it as the whole
  // screen refresh it stands for, so every frame moves the fight equally.
  function elapsed(ms) {
    const beat = 1000 / 120;
    const whole = Math.round(ms / beat) * beat;
    return Math.min(50, whole && Math.abs(ms - whole) < 1 ? whole : ms);
  }
  function loop(t) {
    if (input.poll(mode !== 'local')) {
      if (!run || fight.ended) start();
      else togglePause();
    }
    // Keep polling for controller input even on a frozen frame. Only redraw
    // combat on simulation steps, and animate the title at about 20 fps.
    if (run && !pause && (!fight.ended || rest < REST)) acc += elapsed(t - last || STEP);
    else acc = HEAD_START;
    last = t;
    let n = 0;
    while (acc >= STEP && n++ < 4) {
      update();
      acc -= STEP;
    }
    if (needsPaint || n || (!run && Math.round(t - lastPaint) >= 1000 / 20)) {
      draw();
      needsPaint = false;
      lastPaint = t;
    }
    requestAnimationFrame(loop);
  }
  if (window.self === window.top && window.location?.pathname.startsWith('/games-assets/food-fight/')) {
    document.querySelector('#arcade').hidden = false;
  }
  function showSound(on) {
    soundButton.setAttribute('aria-pressed', String(on));
    soundButton.textContent = on ? 'Sound on' : 'Sound off';
  }
  soundButton.onclick = async () => {
    const enabled = soundButton.getAttribute('aria-pressed') === 'true';
    soundOwed = false;
    if (enabled) audio.disable();
    else {
      soundButton.disabled = true;
      const ready = await audio.enable();
      soundButton.disabled = false;
      if (!ready) {
        soundButton.textContent = 'No audio';
        return;
      }
    }
    showSound(!enabled);
    remember({ sound: !enabled });
  };
  // Sound left on last time comes back with the first Start. A browser only
  // opens audio from a press, so the page cannot do it alone.
  let soundOwed = saved.sound === true;
  if (soundOwed) showSound(true);
  async function openSound() {
    if (!soundOwed) return;
    soundOwed = false;
    const ready = await audio.enable();
    // Ring the opening bell that a waiting speaker missed.
    if (ready && run && !pause && fight.delay && fight.round === 1) audio.start();
    if (!ready && soundButton.getAttribute('aria-pressed') === 'true') showSound(false);
  }
  window.addEventListener('pagehide', () => audio.silence());
  for (const type of ['pointerdown', 'pointerup', 'keydown']) {
    window.addEventListener(type, () => {
      typing = type === 'keydown';
      audio.wake();
    });
  }
  startButton.onclick = start;
  // Pause takes the place of Start. Ignore the second half of a double click.
  pauseButton.onclick = (event) => { if (!(event?.detail > 1)) togglePause(); };
  function showMode(next) {
    mode = next;
    difficultyLabel.hidden = mode !== 'ai';
    fighterLabel.hidden = mode === 'local';
    rivalLabel.hidden = feedback.hidden = mode !== 'training';
  }
  function chooseMode(next) {
    showMode(next);
    start();
  }
  // Back can bring the last choices back into the menus, sometimes only once
  // the page has loaded. Play what they say.
  function readMenus() {
    if (run) return;
    showMode(modeSelect.value || 'ai');
    seat = mode === 'local' ? 0 : Number(trainee.value || 0);
    needsPaint = true;
  }
  window.addEventListener('pageshow', readMenus);
  modeSelect.onchange = (e) => chooseMode(e.target.value);
  trainButton.onclick = () => {
    modeSelect.value = 'training';
    chooseMode('training');
  };
  dummy.onchange = start;
  trainee.onchange = () => {
    remember({ fighter: trainee.value });
    if (run) start();
    else readMenus();
  };
  arena.onchange = () => {
    remember({ arena: arena.value });
    needsPaint = true;
    C.focus({ preventScroll: true });
  };
  difficulty.onchange = () => {
    fight.difficulty = difficulty.value;
    remember({ level: difficulty.value });
    C.focus({ preventScroll: true });
  };
  // Start shortcuts must wait for the same fighter artwork as the buttons.
  const refresh = () => { needsPaint = true; };
  C.addEventListener('contextrestored', refresh);
  // Match the canvas to the pixels it covers. Phones stay at a size their
  // graphics can fill every frame. Resizing clears it, so repaint at once.
  new ResizeObserver(([{ contentRect }]) => {
    width = contentRect.width;
    const limit = canUse('(any-pointer: coarse)') ? 1280 : 1920;
    const pixels = 16 * Math.round(Math.min(limit, Math.max(960, width * devicePixelRatio)) / 16);
    if (C.width !== pixels) {
      C.width = pixels;
      C.height = pixels * 9 / 16;
    }
    draw();
  }).observe(C);
  const paintFoodFight = createFightRenderer({
    onRefresh: refresh,
    onReady() {
      refresh();
      readMenus();
      playButton.textContent = 'Start fight';
      playButton.onclick = start;
      playButton.disabled = trainButton.disabled = startButton.disabled = modeSelect.disabled = difficulty.disabled = false;
    },
    onError(retry) {
      S.textContent = 'Fighters could not load. Check your connection and retry.';
      playButton.textContent = 'Retry';
      playButton.disabled = false;
      playButton.onclick = () => {
        playButton.disabled = true;
        playButton.textContent = 'Loading…';
        S.textContent = 'First to two rounds wins!';
        retry();
      };
    },
  });
  requestAnimationFrame(loop);
})();

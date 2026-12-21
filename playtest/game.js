// Browser shell for the illustrated cabinet. Shared rules are in combat.js.
(() => {
  'use strict';
  const C = document.querySelector('#g'),
    c = C.getContext('2d'),
    S = document.querySelector('#status'),
    startOverlay = document.querySelector('#starting'),
    pauseButton = document.querySelector('#pause'),
    startButton = document.querySelector('#start'),
    audio = createFightAudio(),
    soundButton = document.querySelector('#sound'),
    playButton = document.querySelector('#play'),
    trainButton = document.querySelector('#train'),
    modeSelect = document.querySelector('#mode'),
    arena = document.querySelector('#arena'),
    ultimateButton = document.querySelector('#ultimate'),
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
    });
  let fight = createFight();
  const particles = [];
  let run = false,
    pause = false,
    mode = 'ai',
    last = 0,
    lastPaint = 0,
    needsPaint = true;
  // Combat advances at 60 Hz. Start a quarter step in, so a 60 or 120 Hz
  // screen never lands on the edge where noise skips a step, then doubles one.
  const STEP = 1000 / 60, HEAD_START = STEP / 4;
  let acc = HEAD_START;
  const rnd = (a, b) => a + Math.random() * (b - a);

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
    const [a, b] = fight.fighters;
    return 'Dillin ' + a.score + ' · ' + (mode === 'ai' ? 'CPU ' : 'Habanero ') + b.score;
  }
  function start() {
    if (startButton.disabled) return;
    input.clearHeld();
    if (mode === 'training') {
      const seat = Number(trainee.value || 0);
      if (fight.training?.seat !== seat) practice = { best: 0, pair: false, triple: false, ground: false, air: false, ultimate: false };
      fight = createTraining(seat, dummy.value || 'idle');
    } else {
      fight = createFight(difficulty.value, Math.floor(Math.random() * 0x100000000));
    }
    acc = HEAD_START;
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
    C.focus({ preventScroll: true });
  }
  function togglePause() {
    if (!run || fight.ended) return;
    input.clearHeld();
    pause = !pause;
    if (pause) audio.silence();
    needsPaint = true;
    pauseButton.textContent = pause ? 'Resume' : 'Pause';
    if (fight.training) coach();
    else S.textContent = (pause ? 'Paused · ' : '') + score();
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
  function update() {
    if (!run || pause || fight.ended) return;
    if (fight.delay) {
      input.clearTaps();
      const round = fight.round;
      stepFight(fight);
      audio.track(fight);
      if (fight.round !== round) {
        particles.length = 0;
        S.textContent = 'Round ' + fight.round + ' · ' + score();
      }
      return;
    }
    const single = mode !== 'local';
    stepFight(fight, input.read(0, single), single ? null : input.read(1, false), burst);
    audio.track(fight);
    if (fight.training) coach();
    if (fight.roundComplete) {
      const [a, b] = fight.fighters;
      const result = a.hp === b.hp ? 'Draw' : 'Round ' + fight.round;
      S.textContent = result + ' · ' + score();
      if (fight.ended) {
        pauseButton.disabled = true;
        startButton.textContent = 'Rematch';
        S.textContent = (a.score === 2 ? 'Dillin wins!' : 'Habanero wins!') + ' · ' + score();
      }
      if (fight.timer === 0) return;
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      let p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.3;
      if (--p.life <= 0) particles.splice(i, 1);
    }
  }
  function draw() {
    const f = fight.fighters[fight.training?.seat ?? 0];
    const ready = run && !pause && !fight.ended && !fight.delay && f.meter === FULL_METER &&
      f.y === FIGHT_FLOOR && !f.attack && !f.stun && !f.cd && !f.block;
    const label = ready ? 'Ultimate · Ready' : 'Ultimate · ' + f.meter + '%';
    if (ultimateButton.textContent !== label) ultimateButton.textContent = label;
    if (ultimateButton.getAttribute('aria-disabled') !== String(!ready)) {
      ultimateButton.setAttribute('aria-disabled', String(!ready));
    }
    paintFoodFight(c, { ...fight, arena: arena.value || 'facility', particles, run, pause });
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
    if (run && !pause && !fight.ended) acc += elapsed(t - last || STEP);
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
  soundButton.onclick = async () => {
    const enabled = soundButton.getAttribute('aria-pressed') === 'true';
    if (enabled) audio.disable();
    else {
      soundButton.disabled = true;
      if (!await audio.enable()) {
        soundButton.textContent = 'No audio';
        return;
      }
      soundButton.disabled = false;
    }
    soundButton.setAttribute('aria-pressed', String(!enabled));
    soundButton.textContent = enabled ? 'Sound off' : 'Sound on';
  };
  window.addEventListener('pagehide', () => audio.silence());
  startButton.onclick = start;
  pauseButton.onclick = togglePause;
  function chooseMode(next) {
    mode = next;
    difficultyLabel.hidden = mode !== 'ai';
    fighterLabel.hidden = rivalLabel.hidden = feedback.hidden = mode !== 'training';
    start();
  }
  modeSelect.onchange = (e) => chooseMode(e.target.value);
  trainButton.onclick = () => {
    modeSelect.value = 'training';
    chooseMode('training');
  };
  trainee.onchange = dummy.onchange = start;
  arena.onchange = () => {
    needsPaint = true;
    C.focus({ preventScroll: true });
  };
  difficulty.onchange = () => {
    fight.difficulty = difficulty.value;
    C.focus({ preventScroll: true });
  };
  // Start shortcuts must wait for the same fighter artwork as the buttons.
  const refresh = () => { needsPaint = true; };
  C.addEventListener('contextrestored', refresh);
  const paintFoodFight = createFightRenderer({
    onRefresh: refresh,
    onReady() {
      refresh();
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

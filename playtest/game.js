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
    modeSelect = document.querySelector('#mode'),
    difficulty = document.querySelector('#difficulty'),
    difficultyLabel = document.querySelector('.difficulty'),
    input = createFightInput({
      onStart: () => { if (!run || fight.ended) start(); },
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
    needsPaint = true,
    acc = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function score() {
    const [a, b] = fight.fighters;
    return 'Dillin ' + a.score + ' · ' + (mode === 'ai' ? 'CPU ' : 'Habanero ') + b.score;
  }
  function start() {
    if (startButton.disabled) return;
    input.clearHeld();
    fight = createFight(difficulty.value, Math.floor(Math.random() * 0x100000000));
    audio.start();
    particles.length = 0;
    run = true;
    pause = false;
    needsPaint = true;
    startOverlay.hidden = true;
    pauseButton.disabled = false;
    pauseButton.textContent = 'Pause';
    startButton.textContent = 'Restart';
    S.textContent = 'First to two rounds wins!';
    C.focus({ preventScroll: true });
  }
  function togglePause() {
    if (!run || fight.ended) return;
    input.clearHeld();
    pause = !pause;
    if (pause) audio.silence();
    needsPaint = true;
    pauseButton.textContent = pause ? 'Resume' : 'Pause';
    S.textContent = (pause ? 'Paused · ' : '') + score();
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
    const single = mode === 'ai';
    stepFight(fight, input.read(0, single), single ? null : input.read(1, false), burst);
    audio.track(fight);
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
    paintFoodFight(c, { ...fight, particles, run, pause });
  }
  function loop(t) {
    if (input.poll(mode === 'ai')) {
      if (!run || fight.ended) start();
      else togglePause();
    }
    // Keep polling for controller input even on a frozen frame. Only redraw
    // combat on simulation steps, and animate the title at about 20 fps.
    if (run && !pause && !fight.ended) acc += Math.min(50, t - last || 17);
    else acc = 0;
    last = t;
    let n = 0;
    while (acc >= 1000 / 60 && n++ < 4) {
      update();
      acc -= 1000 / 60;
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
  modeSelect.onchange = (e) => {
    mode = e.target.value;
    difficultyLabel.hidden = mode !== 'ai';
    start();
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
      playButton.disabled = startButton.disabled = modeSelect.disabled = difficulty.disabled = false;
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

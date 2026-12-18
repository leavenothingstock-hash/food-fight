const FIGHT_ATTACK_IMPACT = { light: 6, heavy: 13, special: 18 };

(() => {
  'use strict';
  const C = document.querySelector('#g'),
    c = C.getContext('2d'),
    S = document.querySelector('#status'),
    startOverlay = document.querySelector('#starting'),
    pauseButton = document.querySelector('#pause'),
    startButton = document.querySelector('#start'),
    playButton = document.querySelector('#play'),
    modeSelect = document.querySelector('#mode'),
    input = createFightInput({
      onStart: () => { if (!run || ended) start(); },
      onPause: togglePause,
      onBlur: () => { if (!pause) togglePause(); },
    }),
    F = [{}, {}],
    P = [],
    Q = [];
  let run = false,
    pause = false,
    mode = 'ai',
    timer = 99,
    round = 1,
    delay = 0,
    roundComplete = false,
    notice = '',
    noticeTicks = 0,
    clock = 0,
    last = 0,
    lastPaint = 0,
    needsPaint = true,
    acc = 0,
    ended = false;
  const GROUND = 426;
  const LEFT_EDGE = 48;
  const RIGHT_EDGE = 912;
  const WALK_SPEED = 4.5;
  const BODY_WIDTH = 75;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    rnd = (a, b) => a + Math.random() * (b - a);
  function reset() {
    F.forEach((f, i) =>
      Object.assign(f, {
        id: i,
        x: i ? 740 : 220,
        y: GROUND,
        vx: 0,
        vy: 0,
        walkDistance: 0,
        walking: false,
        jumpHeld: false,
        jumpBuffer: 0,
        hp: 100,
        face: i ? -1 : 1,
        attack: '',
        t: 0,
        stun: 0,
        block: false,
        cd: 0,
        score: f.score || 0,
        ai: 0,
      }),
    );
    Q.length = 0;
    P.length = 0;
    timer = 99;
    clock = 0;
    delay = 80;
    roundComplete = false;
    notice = 'ROUND ' + round;
    noticeTicks = 90;
    ended = false;
  }
  function score() {
    return 'Dillin ' + F[0].score + ' · ' + (mode === 'ai' ? 'CPU ' : 'Habanero ') + F[1].score;
  }
  function start() {
    if (startButton.disabled) return;
    input.clearHeld();
    F.forEach((f) => (f.score = 0));
    round = 1;
    reset();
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
    if (!run || ended) return;
    input.clearHeld();
    pause = !pause;
    needsPaint = true;
    pauseButton.textContent = pause ? 'Resume' : 'Pause';
    S.textContent = (pause ? 'Paused · ' : '') + score();
    if (!pause) C.focus({ preventScroll: true });
  }
  function burst(x, y, color, n = 16) {
    for (let i = 0; i < n; i++)
      P.push({
        x,
        y,
        vx: rnd(-6, 6),
        vy: rnd(-8, 2),
        life: rnd(12, 28),
        color,
      });
  }
  function hit(e, f, d) {
    let block = e.block && e.y === GROUND;
    e.hp = clamp(e.hp - (block ? Math.ceil(d / 5) : d), 0, 100);
    e.stun = block ? 7 : 15;
    e.vx = f.face * (block ? 3 : 8);
    if (!block && d > 10) e.vy = -4;
    burst(e.x, e.y - 104, block ? '#a4edff' : f.id ? '#ff824a' : '#e6ff82');
    if (!e.hp) finish();
  }
  function finish() {
    if (delay || ended) return;
    const w = F[0].hp === F[1].hp ? null : F[0].hp > F[1].hp ? F[0] : F[1];
    if (w) w.score++;
    notice = w
      ? (w.id ? 'HERR HABANERO' : 'DOUBLE-O-DILL') + ' WINS!'
      : 'DRAW!';
    noticeTicks = 140;
    delay = 150;
    roundComplete = true;
    ended = F.some((f) => f.score === 2);
    S.textContent = (w ? 'Round ' + round : 'Draw') + ' · ' + score();
    if (ended) {
      notice = w?.id ? 'HABANERO REIGNS!' : 'LICENSE TO DILL!';
      pauseButton.disabled = true;
      startButton.textContent = 'Rematch';
      S.textContent = (w.id ? 'Habanero wins!' : 'Dillin wins!') + ' · ' + score();
    }
  }
  function update() {
    if (!run || pause) return;
    if (noticeTicks) noticeTicks--;
    if (delay) {
      input.clearTaps();
      delay--;
      if (!delay && roundComplete && !ended) {
        round++;
        reset();
        S.textContent = 'Round ' + round + ' · ' + score();
      }
      return;
    }
    if (ended) return;
    if (++clock === 60) {
      clock = 0;
      if (--timer <= 0) return finish();
    }
    const order = F[1].x >= F[0].x ? [0, 1] : [1, 0];
    const previousX = F.map((f) => f.x);
    F.forEach((f, i) => {
      if (roundComplete) return;
      const e = F[1 - i];
      const grounded = f.y === GROUND;
      let a = input.read(i, mode === 'ai');
      if (!f.attack) f.face = order[0] === i ? 1 : -1;
      if (i === 1 && mode === 'ai') {
        f.ai++;
        const d = e.x - f.x,
          ad = Math.abs(d);
        a = [
          ad > 90 && d < 0,
          ad > 90 && d > 0,
          f.ai % 180 === 0,
          ad < 95 && f.ai % 26 === 0,
          ad < 95 && f.ai % 67 === 0,
          ad > 160 && f.ai % 90 === 0,
          ad < 95 && f.ai % 70 < 15,
        ];
      }
      if (f.stun) f.stun--;
      if (f.cd) f.cd--;
      f.jumpBuffer = a[2] && !f.jumpHeld ? 6 : Math.max(0, f.jumpBuffer - 1);
      f.jumpHeld = Boolean(a[2]);
      f.block = a[6] && !f.attack && !f.stun && grounded;
      if (!f.stun) {
        const target = f.attack || f.block ? 0 : (a[1] - a[0]) * WALK_SPEED;
        const acceleration = grounded ? (target ? 1.4 : 1.9) : 0.7;
        f.vx += clamp(target - f.vx, -acceleration, acceleration);
        if (f.jumpBuffer && grounded && !f.attack && !f.block) {
          f.vy = -13;
          f.jumpBuffer = 0;
        }
        if (!f.attack && !f.cd && !f.block) {
          const name = a[5]
            ? 'special'
            : a[4]
              ? 'heavy'
              : a[3]
                ? 'light'
                : null;
          if (name) {
            f.attack = name;
            f.t = 0;
          }
        }
      } else f.vx *= 0.82;
      if (f.attack) {
        f.t++;
        const impact = FIGHT_ATTACK_IMPACT[f.attack];
        if (f.t === impact) {
          if (f.attack === 'special') {
            Q.push({
              x: f.x + f.face * 44,
              y: f.y - 105,
              vx: f.face * 8,
              id: i,
              life: 85,
            });
            burst(f.x + f.face * 44, f.y - 105, i ? '#ff7842' : '#dfff75', 8);
          } else if (
            Math.abs(e.x - f.x) < (f.attack === 'light' ? 115 : 140) &&
            Math.abs(e.y - f.y) < 75
          )
            hit(e, f, f.attack === 'light' ? 7 : 13);
        }
        if (f.t > impact + 23) {
          f.attack = '';
          f.cd = 7;
        }
      }
      f.vy += 0.8;
      f.y = Math.min(GROUND, f.y + f.vy);
      if (f.y === GROUND && f.vy > 0) f.vy = 0;
      f.x = clamp(f.x + f.vx, LEFT_EDGE, RIGHT_EDGE);
    });
    const [left, right] = order.map((i) => F[i]);
    const overlap = BODY_WIDTH - (right.x - left.x);
    if (overlap > 0 && Math.abs(left.y - right.y) < 85) {
      left.x = clamp(left.x - overlap / 2, LEFT_EDGE, RIGHT_EDGE - BODY_WIDTH);
      right.x = left.x + BODY_WIDTH;
    }
    for (let i = Q.length - 1; i >= 0 && !roundComplete; i--) {
      let q = Q[i],
        e = F[1 - q.id];
      q.x += q.vx;
      q.life--;
      if (Math.abs(q.x - e.x) < 40 && Math.abs(q.y - (e.y - 100)) < 60) {
        hit(e, F[q.id], 10);
        Q.splice(i, 1);
      } else if (q.life <= 0 || q.x < 0 || q.x > 960) Q.splice(i, 1);
    }
    for (const f of F) {
      const travel = f.x - previousX[f.id];
      f.walking = f.y === GROUND && !f.stun && !f.attack && !f.block && travel * f.vx > 0;
      f.walkDistance = f.walking ? f.walkDistance + travel * f.face : 0;
    }
    for (let i = P.length - 1; i >= 0; i--) {
      let p = P[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.3;
      if (--p.life <= 0) P.splice(i, 1);
    }
  }
  function draw() {
    paintFoodFight(c, {
      fighters: F,
      projectiles: Q,
      particles: P,
      run,
      pause,
      timer,
      round,
      ended,
      notice,
      noticeTicks,
    });
  }
  function loop(t) {
    if (input.poll(mode === 'ai')) {
      if (!run || ended) start();
      else togglePause();
    }
    // Keep polling for controller input even on a frozen frame. Only redraw
    // combat on simulation steps, and animate the title at about 20 fps.
    if (run && !pause && !ended) acc += Math.min(50, t - last || 17);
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
  startButton.onclick = start;
  pauseButton.onclick = togglePause;
  modeSelect.onchange = (e) => {
    mode = e.target.value;
    start();
  };
  reset();
  run = false;
  // Start shortcuts must wait for the same fighter artwork as the buttons.
  const refresh = () => { needsPaint = true; };
  C.addEventListener('contextrestored', refresh);
  const paintFoodFight = createFightRenderer({
    onRefresh: refresh,
    onReady() {
      refresh();
      playButton.textContent = 'Start fight';
      playButton.onclick = start;
      playButton.disabled = startButton.disabled = modeSelect.disabled = false;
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

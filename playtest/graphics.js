/* Rendering for the standalone arcade prototype. Simulation lives in combat.js. */
function createFightRenderer({ onReady, onError, onRefresh }) {
  const W = 960;
  const H = 540;
  const GROUND = 426;
  const STEP = 1000 / 60;
  const palette = ['#d5ef82', '#ff9c6c'];
  const names = ['DOUBLE-O-DILL', 'HERR HABANERO'];

  // Decode each sheet as it arrives, so the first punch does not wait for it.
  function loadArt(filename, loaded = onRefresh) {
    const image = new Image();
    image.onload = () => image.decode ? image.decode().then(loaded, loaded) : loaded();
    image.start = () => { if (!image.src) image.src = 'playtest/' + filename; };
    return image;
  }
  // The stance sheet doubles as the fallback for all walk and attack poses.
  // It alone unlocks the Start button, so nothing else may slow it down.
  const fighters = loadArt('fighters.webp');
  fighters.onload = () => {
    onReady();
    for (const image of [...attacks, ...walks]) image.start();
  };
  fighters.start();
  let retries = 0;
  fighters.onerror = () => onError(() => {
    // WebKit can reuse a failed preload when assigned the same URL.
    fighters.src = 'playtest/fighters.webp?retry=' + ++retries;
  });
  // Each backdrop loads when it is first wanted. The last one drawn stays up
  // until the new one decodes, including on a frozen or paused frame.
  const facility = loadArt('arena.webp');
  const backdrops = { hq: loadArt('hq.webp'), dam: loadArt('dam.webp') };
  let backdrop = facility;
  backdrops.hq.onerror = backdrops.dam.onerror = facility.start;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const walks = [loadArt('dillin-walk.webp'), loadArt('habanero-walk.webp')];
  const attacks = [loadArt('dillin-attacks.webp'), loadArt('habanero-attacks.webp')];
  const FRAME_CELL = 320;
  const FRAME_BASELINE = 297;
  const FRAME_SCALE = 0.75;
  const WALK_COLUMNS = 3;
  const WALK_FRAMES = 6;
  const WALK_FRAME_DISTANCE = 29;
  const attackPoses = {
    light: { row: 0, impactHold: 3, settle: 10 },
    heavy: { row: 1, impactHold: 6, settle: 17 },
    special: { row: 2, impactHold: 5, settle: 15 },
  };

  // Coordinates in the compressed atlas. The stance anchors stay at the hips.
  const poses = [
    { left: 0, width: 384, anchor: 184 },
    { left: 384, width: 384, anchor: 169 },
    { left: 768, width: 384, anchor: 192 },
  ];
  const rows = [
    { top: 0, height: 375, baseline: 366, scale: .39 * 4 / 3 },
    { top: 375, height: 393, baseline: 388, scale: .37 * 4 / 3 },
  ];

  function oval(c, x, y, rx, ry, color, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  function text(c, value, x, y, size, color, align = 'center', family = 'system-ui, sans-serif') {
    c.font = '850 ' + size + 'px ' + family;
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(value, x, y);
  }

  const artFor = arena => arena === 'hq' || arena === 'dam' ? backdrops[arena] : facility;
  function stage(c, time, arena) {
    const wanted = artFor(arena);
    wanted.start();
    if (wanted.complete !== false && wanted.naturalWidth) backdrop = wanted;
    const image = backdrop;
    c.fillStyle = '#122824';
    c.fillRect(0, 0, W, H);
    c.save();
    follow(c);
    if (image.naturalWidth) c.drawImage(image, 0, 0, W, H);
    c.restore();
    // The shade stays with the bars, so their labels read at any zoom.
    const shade = c.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, '#030b0ee8');
    shade.addColorStop(.15, '#030b0e80');
    shade.addColorStop(.29, '#030b0e0a');
    shade.addColorStop(.75, '#030b0e00');
    shade.addColorStop(1, '#030b0e94');
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);
    if (reduced?.matches) return;
    const snow = image !== facility && arena === 'dam';
    const embers = image !== facility && arena === 'hq';
    c.save();
    follow(c);
    for (let i = 0; i < (snow ? 52 : 24); i++) {
      const depth = 1 + i % 4;
      c.globalAlpha = .15 + (snow || embers ? .53 : .16) * Math.sin(time * .9 + i) ** 2;
      if (snow) {
        const x = (i * 179.7 + time * (11 + depth * 5) + 6 * Math.sin(time + i)) % W;
        const y = (i * 61 + time * (19 + depth * 5)) % GROUND;
        oval(c, x, y, .8 + depth * .32, .8 + depth * .4, '#ebfcff', -.5);
      } else {
        const x = (i * 179.7 + time * (3 + depth)) % W;
        const y = 374 - (i * 61 + time * (6 + depth) * (embers ? 4 : 1)) % 282;
        oval(c, x, y, i % 3 ? 1 : 1.6, embers ? 3.5 : 1, embers ? '#ff8d30' : '#ffdb91', .22);
      }
    }
    c.restore();
  }

  // Weight for a hit, kept entirely in the picture. The fight and its clock
  // never wait for it, so an online match can show it and stay in step.
  // Everything here counts in ticks of the time between two paints.
  const CATCH_UP = 6;    // Ticks to slide from a held pose back to the live one.
  const KO_HOLD = 14;    // Ticks the knockout blow hangs before the fall.
  const HOLD = [2, 3, 5, 7]; // By power: guarded, jab, strike, heavy blow.
  const SHAKE = [0, 1.5, 3.5, 7];
  const shake = { size: 0, age: 16 };
  let painted = -Infinity, lastRound = 0;
  const marks = [0, 1].map(() => ({
    hp: 100, trail: 100, wait: 0,             // The health bar and what it just lost.
    age: Infinity, power: 0,                  // The last blow this fighter took.
    held: Infinity, hold: 0, x: 0, y: 0, attack: '', t: 0, crouch: false,
  }));
  const held = [{}, {}];

  function freeze(f, ticks) {
    const { x, y, attack, t, crouch } = f;
    Object.assign(marks[f.id], { held: 0, hold: ticks, x, y, attack, t, crouch });
  }

  // Compare health with the last picture, as the sounds do, so a screen that
  // skips the exact tick of a blow still shows it. Return true while moving.
  function react(state, now, ticks) {
    const gap = now - painted;
    // A new round, the title and a long silence start from a clean picture.
    const fresh = !state.run || state.round !== lastRound || gap > 500;
    painted = now;
    lastRound = state.round;
    shake.age += ticks;
    let busy = shake.age < 16;
    for (const f of state.fighters) {
      const mark = marks[f.id], lost = mark.hp - f.hp;
      mark.age += ticks;
      mark.held += ticks;
      mark.hp = f.hp;
      if (fresh || lost < 0) {
        mark.trail = f.hp;
        mark.age = mark.held = Infinity;
      } else if (lost) {
        const rival = state.fighters[1 - f.id];
        const power = f.block ? 0 : !f.hp || lost > 12 ? 3 : lost > 7 ? 2 : 1;
        mark.power = power;
        mark.age = 0;
        mark.wait = 26;
        freeze(f, HOLD[power]);
        // A fighter who threw a shot is free to move before it lands.
        if (rival.attack && rival.attack !== 'special') freeze(rival, HOLD[power]);
        const size = f.hp ? SHAKE[power] : 11;
        if (size > shake.size * (1 - shake.age / 16)) Object.assign(shake, { size, age: 0 });
      } else if (mark.trail > f.hp) {
        mark.wait -= ticks;
        if (mark.wait <= 0) mark.trail = Math.max(f.hp, mark.trail - Math.max(1.4, (mark.trail - f.hp) * .08) * ticks);
      }
      busy ||= mark.trail > f.hp || mark.held < mark.hold + CATCH_UP;
    }
    return busy;
  }

  // Hold both fighters where the blow met, then let them catch up.
  function posed(f) {
    const mark = marks[f.id];
    const rest = mark.held - mark.hold;
    if (!(rest < CATCH_UP)) return f;
    const pose = Object.assign(held[f.id], f);
    if (rest < 0) {
      const { x, y, attack, t, crouch } = mark;
      Object.assign(pose, { x, y, attack, t, crouch, walking: false });
      pose.x += rattle(f);
    } else {
      const left = (1 - rest / CATCH_UP) ** 2;
      pose.x += (mark.x - f.x) * left;
      pose.y += (mark.y - f.y) * left;
    }
    return pose;
  }

  function rattle(f) {
    const { age, power } = marks[f.id];
    return !reduced?.matches && age < KO_HOLD ? Math.sin(age * 2.6 + 1.2) * power * 1.7 * (1 - age / KO_HOLD) : 0;
  }

  function jolt(f) {
    const { age, power } = marks[f.id];
    return !reduced?.matches && age < 18 ? [.03, .13, .2, .29][power] * (1 - age / 18) ** 1.5 : 0;
  }

  function flash(f) {
    const { age, power } = marks[f.id], length = HOLD[power] + 5;
    return age < length ? [.2, .55, .7, .85][power] * (1 - age / length) ** 2 * (reduced?.matches ? .5 : 1) : 0;
  }

  // WebKit has no canvas filter. Keep one white copy of the stances instead.
  let white;
  function silhouette() {
    if (!white && fighters.naturalWidth && globalThis.document?.createElement) {
      white = document.createElement('canvas');
      white.width = fighters.naturalWidth;
      white.height = fighters.naturalHeight;
      const p = white.getContext('2d');
      p.drawImage(fighters, 0, 0);
      p.globalCompositeOperation = 'source-in';
      p.fillStyle = '#fffbe4';
      p.fillRect(0, 0, white.width, white.height);
    }
    return white;
  }

  function drawAtlasFrame(c, image, f, row, column) {
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    c.drawImage(image, column * FRAME_CELL, row * FRAME_CELL, FRAME_CELL, FRAME_CELL,
      -FRAME_CELL / 2 * FRAME_SCALE, -FRAME_BASELINE * FRAME_SCALE,
      FRAME_CELL * FRAME_SCALE, FRAME_CELL * FRAME_SCALE);
    c.restore();
  }

  function heavySweep(c, f, age, duration) {
    const downward = f.id === 0;
    const start = downward ? -1.2 : 0.55;
    const rotation = downward ? 1.7 : -1.85;
    const progress = (age + 1) / duration;
    const leading = start + rotation * progress;
    const trailing = start + rotation * Math.max(0, progress - 0.42);
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    c.lineCap = 'round';
    c.strokeStyle = palette[f.id];
    c.lineWidth = 7;
    c.globalAlpha = 0.45 * (1 - age / duration);
    c.beginPath();
    c.ellipse(15, downward ? -124 : -133, 84, 65, 0, trailing, leading, !downward);
    c.stroke();
    c.restore();
  }

  // Articulated knees and boots let the stance drop while the soles stay
  // planted. Draw in the fighter's local coordinates, facing right.
  function bentLeg(c, pepper, hipX, hipY, kneeX, kneeY, footX, shoeAngle) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(hipX, hipY);
    c.lineTo(kneeX, kneeY);
    c.lineTo(footX, -11);
    c.strokeStyle = '#070609';
    c.lineWidth = 25;
    c.stroke();
    c.lineWidth = 21;
    const fabric = c.createLinearGradient(kneeX, kneeY - 11, kneeX, -1);
    fabric.addColorStop(0, '#111014');
    fabric.addColorStop(.25, pepper ? '#574e51' : '#45313f');
    fabric.addColorStop(.47, pepper ? '#342b31' : '#2b202c');
    fabric.addColorStop(.85, '#140f13');
    c.strokeStyle = fabric;
    c.stroke();
    c.beginPath();
    c.moveTo(hipX, hipY - 5);
    c.lineTo(kneeX, kneeY - 6);
    c.lineTo(footX, -16);
    c.lineWidth = 2;
    c.strokeStyle = pepper ? '#b93627' : '#604554';
    c.stroke();
    c.save();
    c.translate(footX, -10);
    c.rotate(shoeAngle);
    // The boot and its highlights are taken from the planted stance.
    if (footX < 0) c.scale(-1, 1);
    if (pepper) c.drawImage(fighters, 234, 709, 80, 54, -12, -15, 38, 26);
    else c.drawImage(fighters, 222, 318, 91, 48, -12, -13, 44, 24);
    c.restore();
  }

  function duck(c, f) {
    const pepper = f.id === 1;
    const sweeping = f.attack === 'sweep';
    const age = f.t - FIGHT_ATTACK_IMPACT[f.attack];
    const jab = f.attack === 'low' && age >= -1 && age <= 5;
    // Uncoil into the sweep, hold contact four frames, then tuck the foot.
    const reach = sweeping ? Math.max(0, Math.min(1, (age + 5) / 5, (14 - age) / 10)) : 0;
    const brace = sweeping && age < -5;
    const x = jab ? 2 : brace ? -35 : -23 + reach * 14;
    const y = -20 + 2 * reach;
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    bentLeg(c, pepper, x + 9, y, 30 + reach * 24, -34 + reach * 21, 30 + reach * 74, -reach * .37);
    bentLeg(c, pepper, x - 8, y, -25, -13, -51, .13);

    // Pivot each painted torso at the belt. Keep the eyes and hands intact.
    const pose = poses[jab ? 1 : f.block || brace ? 2 : 0];
    const row = rows[f.id];
    const belt = pepper ? 281 : 249;
    const scale = pepper ? .32 : .355;
    c.save();
    c.translate(x, y);
    c.rotate(jab ? .32 : f.block ? .44 : .55 - reach * .36);
    c.drawImage(fighters, pose.left, row.top, pose.width, belt,
      -pose.anchor * scale, -belt * scale, pose.width * scale, belt * scale);
    c.restore();

    if (f.block || (sweeping && age < 14)) {
      c.beginPath();
      if (f.block) c.ellipse(13, -54, 52, 44, 0, -.93, .93);
      else c.ellipse(26, -16, 35 + reach * 77, 15, -.03, -.78, 1.68);
      c.strokeStyle = f.block ? '#95f1ff' : palette[f.id];
      c.lineWidth = f.block || reach ? 5 : 3;
      c.globalAlpha = f.block ? .85 : .36 + reach * .6;
      c.stroke();
    }
    c.restore();
  }

  function overhead(c, f) {
    // Bring the fist down in an arc. Angle is measured from the shoulder.
    const age = f.t - FIGHT_ATTACK_IMPACT.overhead;
    const drop = Math.max(0, Math.min(1, (age + 4) / 5, (12 - age) / 6));
    const pose = poses[age < -3 ? 2 : 1];
    const row = rows[f.id];
    c.save();
    c.translate(f.x, f.y - 99);
    c.scale(f.face, 1);
    c.lineCap = 'round';
    c.strokeStyle = palette[f.id];
    c.lineWidth = 6;
    c.globalAlpha = .5 + drop * .5;
    c.beginPath();
    c.ellipse(10, 8, 90, 100, 0, -1.4 + drop, -.65 + drop * 1.95);
    c.stroke();
    c.globalAlpha = 1;
    c.rotate(-.35 + 1.47 * drop);
    c.drawImage(fighters, pose.left, row.top, pose.width, row.height,
      -pose.anchor * row.scale, 99 - row.baseline * row.scale,
      pose.width * row.scale, row.height * row.scale);
    c.restore();
  }

  // All signature art is anchored to the current simulation tick. An online
  // player who misses the windup still sees the right stage of the move.
  const signature = {
    blast:    { name: 'BRINE BLAST', row: 2, hold: 7 },
    uppercut: { name: 'INFERNO UPPERCUT', row: 1, hold: 9 },
    dive:     { name: 'DILL DIVE', row: 1, hold: 6 },
    surge:    { name: 'SCOVILLE SURGE', row: 0, hold: 6 },
  };

  // Pressure wave from the palms, with a crest and spray at its leading edge.
  function brine(c, age) {
    const swell = Math.min(1, (age + 5) / 5);
    c.save();
    c.globalAlpha = Math.min(1, (12 - age) / 10);
    c.translate(68, -108);
    c.scale(.16 + .84 * swell, .22 + .78 * swell);
    const wash = c.createLinearGradient(0, 0, 110, 0);
    wash.addColorStop(0, '#77ebba00');
    wash.addColorStop(.67, '#5afebc88');
    wash.addColorStop(1, '#cdff76');
    c.beginPath();
    c.moveTo(-20, -18);
    c.quadraticCurveTo(29, -11, 42, -29);
    c.lineTo(29, -32);
    c.quadraticCurveTo(63, -20, 86, -53);
    c.quadraticCurveTo(137, -19, 89, 47);
    c.quadraticCurveTo(66, 29, 36, 44);
    c.quadraticCurveTo(62, 17, -20, 14);
    c.fillStyle = wash;
    c.fill();
    c.lineCap = 'round';
    c.strokeStyle = '#f3ffbf';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(55, -67);
    c.bezierCurveTo(99, -63, 143, 26, 63, 66);
    c.stroke();
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(22, -7);
    c.quadraticCurveTo(60, -25, 90, -23);
    c.moveTo(80, 23);
    c.quadraticCurveTo(39, 3, 0, 7);
    c.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i * 1.09, r = 52 + i * 4 + (age + 4) * 2.5;
      oval(c, 58 + r * Math.cos(a) * .7, r * Math.sin(a), 8 - i % 6, 2 + i % 3,
        i % 2 ? '#84f9df' : '#f2ffb8', a);
    }
    c.restore();
  }

  // A rising column follows Habanero's glove, leaving a hooked line of fire.
  function inferno(c, age) {
    c.save();
    c.translate(0, Math.max(0, -age) * 18);
    c.globalAlpha = Math.min(1, (13 - age) / 8);
    const fire = c.createLinearGradient(0, -218, 0, -22);
    fire.addColorStop(0, '#fff79b');
    fire.addColorStop(.37, '#ff8b24');
    fire.addColorStop(.69, '#ff431ad9');
    fire.addColorStop(1, '#dc132200');
    c.fillStyle = fire;
    c.beginPath();
    c.moveTo(22, -21);
    c.quadraticCurveTo(95, -83, 45, -182);
    c.lineTo(62, -162);
    c.quadraticCurveTo(62, -202, 33, -224);
    c.quadraticCurveTo(103, -209, 99, -128);
    c.lineTo(115, -156);
    c.quadraticCurveTo(120, -59, 22, -21);
    c.fill();
    c.fillStyle = '#ffed89';
    c.beginPath();
    c.moveTo(75, -69);
    c.quadraticCurveTo(103, -143, 59, -199);
    c.quadraticCurveTo(119, -143, 75, -69);
    c.fill();
    for (let i = 0; i < 9; i++) {
      const y = -86 - ((i * 61 + (age + 5) * 6) % 144);
      oval(c, 75 + i * 5 + Math.sin(i) * 14, y, 2.5, 3 + i % 5, i % 2 ? '#ff622a' : '#ffe594', -.28);
    }
    c.restore();
  }

  // Tapered ribbons run along the dive or across the horizontal rush.
  function slipstream(c, dive, age) {
    c.save();
    c.translate(0, -101);
    c.rotate(dive ? .72 : .07);
    c.globalAlpha = Math.min(1, (age + 10) / 5, (10 - age) / 8);
    const streak = c.createLinearGradient(-202, 0, 78, 0);
    streak.addColorStop(0, 'transparent');
    streak.addColorStop(.67, dive ? '#51faa4' : '#ff4d29');
    streak.addColorStop(1, dive ? '#f0ff79' : '#ffb926');
    for (let i = -3; i <= 3; i++) {
      const y = i * 17, start = -185 + ((age + 10) * 9 + i * i * 17) % 70;
      c.fillStyle = streak;
      c.beginPath();
      c.moveTo(start, y * 1.4);
      c.quadraticCurveTo(-44, y - 9, 74, y * .5);
      c.lineTo(-70, y + 6);
      c.fill();
    }
    c.lineWidth = 4;
    c.strokeStyle = dive ? '#e2ff92' : '#ffe896';
    c.beginPath();
    c.ellipse(20, 0, 81, 49, 0, -1.68, 1.68);
    c.stroke();
    c.restore();
  }

  // Ultimate visuals follow the same phase clocks and reach as combat.
  // Effects beyond the hands sit behind both fighters so guards stay visible.
  function sight(c, t, phase, range) {
    const age = t - phase.t;
    const charge = Math.min(1, t / phase.t);
    if (age > 8) return;
    const r = 72 - charge * 35 + Math.max(0, age) * 2;
    c.save();
    c.globalAlpha = Math.min(1, t / 5, (9 - age) / 6);
    c.translate(0, -108);
    c.strokeStyle = age < 0 ? '#9ee8a3' : '#e3ff7c';
    c.lineWidth = age < 0 ? 1 : 5;
    c.beginPath();
    c.moveTo(58, 0);
    c.lineTo(age < 0 ? range : phase.reach, 0);
    c.stroke();
    c.translate(range, 0);
    c.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.beginPath();
      c.arc(0, 0, r, .22, 1.35);
      c.moveTo(r - 9, 0);
      c.lineTo(r + 10, 0);
      c.stroke();
    }
    oval(c, 0, 0, 5, 5, '#f6ff88');
    c.restore();
  }

  function volley(c, age, reach) {
    if (age < -6 || age >= 9) return;
    c.save();
    c.translate(0, -109);
    c.globalAlpha = Math.min(1, (9 - age) / 4);
    for (let j = -2; j <= 2; j++) {
      const travel = Math.min(1, Math.max(0, (age + 7 - Math.abs(j)) / 6));
      const x = 65 + (reach - 65) * travel;
      const y = j * (6 + travel * 18);
      const trail = c.createLinearGradient(65, 0, x + 1, 0);
      trail.addColorStop(0, '#a0ff7900');
      trail.addColorStop(.7, '#9eee55b0');
      trail.addColorStop(1, '#f7ffc1');
      c.fillStyle = trail;
      c.beginPath();
      c.moveTo(65, j * 5);
      c.lineTo(x, y - 5);
      c.lineTo(x, y + 5);
      c.fill();
      oval(c, x, y, 15, 7, '#fafcca', j * .073);
      oval(c, x + 3, y + 2, 8, 2, '#aecc64', j * .073);
    }
    c.restore();
  }

  function brineJet(c, age, reach) {
    if (age < -6 || age >= 17) return;
    const pressure = Math.min(1, (age + 7) / 7, (17 - age) / 12);
    const width = 150 + (reach - 150) * Math.min(1, (age + 7) / 7);
    c.save();
    c.globalAlpha = Math.min(1, (17 - age) / 10);
    c.translate(0, -110);
    c.scale(1, pressure);
    const wave = c.createLinearGradient(0, -58, 0, 62);
    wave.addColorStop(0, '#e4ff8b');
    wave.addColorStop(.45, '#68f5c3');
    wave.addColorStop(1, '#00ae91b0');
    c.fillStyle = wave;
    c.beginPath();
    c.moveTo(52, -8);
    c.quadraticCurveTo(width * .65, -20, width - 39, -62);
    c.quadraticCurveTo(width + 34, 0, width - 46, 66);
    c.quadraticCurveTo(width * .73, 26, 52, 8);
    c.fill();
    c.lineCap = 'round';
    c.lineWidth = 5;
    c.strokeStyle = '#edffda';
    for (let i = -1; i <= 1; i++) {
      const wobble = 19 * Math.sin(age * .4 + i);
      c.beginPath();
      c.moveTo(66, i * 5);
      c.bezierCurveTo(width * .35, i * 12 + wobble, width * .67, i * 34 - wobble, width - 24, i * 36);
      c.stroke();
    }
    if (!reduced?.matches) for (let i = 0; i < 26; i++) {
      const k = ((age + 7) * 31 + i * 97) % width / width;
      const y = (i % 2 ? 1 : -1) * (8 + k * (38 + i % 7 * 7));
      oval(c, 66 + k * (width - 60), y, 4 + i % 6, 2 + i % 3, '#e3ffbc', y * .004);
    }
    c.restore();
  }

  // Eruptions spread away from Habanero. Each pulse fans the next one
  // higher, and the bright cores withdraw during the recovery window.
  function firestorm(c, t, phases) {
    const phase = t < phases[1].t - 5 ? 0 : t < phases[2].t - 5 ? 1 : 2;
    const { t: impact, reach } = phases[phase];
    const age = t - impact;
    if (age < -7 || age >= 20) return;
    c.save();
    c.globalAlpha = Math.min(1, (age + 8) / 6 + phase, (20 - age) / 14);
    const blaze = c.createLinearGradient(0, 0, 0, -230);
    blaze.addColorStop(0, '#eb311853');
    blaze.addColorStop(.34, '#fc3918e8');
    blaze.addColorStop(.72, '#ff8816');
    blaze.addColorStop(1, '#ffd365');
    const count = 9;
    for (let i = 0; i < count; i++) {
      const x = i / (count - 1);
      const life = Math.min(1, (age + 8 - x * 4) / 4 + (phase ? .6 : 0), (20 - age) / 16);
      if (life <= 0) continue;
      const h = (137 + phase * 36 + 36 * Math.sin(i * 3.9 + age * .32) + x * 20) * life;
      const gust = 22 * Math.cos(t * .27 + i) + 15;
      c.save();
      c.translate(52 + x * (reach - 84), -4);
      c.beginPath();
      c.moveTo(-40, 0);
      c.quadraticCurveTo(-54, -h * .46, -28, -h * .68);
      c.lineTo(-24, -h * .5);
      c.bezierCurveTo(18, -h * .77, -29, -h * .82, gust, -h);
      c.quadraticCurveTo(gust - 16, -h * .84, 23, -h * .5);
      c.lineTo(38, -h * .63);
      c.quadraticCurveTo(20, -h * .26, 42, 0);
      c.fillStyle = blaze;
      c.fill();
      c.beginPath();
      c.moveTo(-29, 0);
      c.quadraticCurveTo(14, -h * .27, gust * .3, -h * .63);
      c.quadraticCurveTo(35, -h * .32, 18, 0);
      c.fillStyle = '#ffe476';
      c.fill();
      c.restore();
    }
    if (!reduced?.matches) for (let i = 0; i < 25; i++) {
      const y = (t * 6 + i * 73) % 245;
      oval(c, 62 + (i * 141 + t * 2) % (reach - 58), -22 - y, 2, 3 + i % 6,
        i % 2 ? '#ffd747' : '#ff7625', .35);
    }
    c.restore();
  }

  function ultimateField(c, f, rival) {
    const move = FIGHT_ULTIMATES[f.attack];
    if (!move) return;
    const phases = move.phases;
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    if (f.attack === 'license') {
      const range = Math.max(76, Math.min(phases[0].reach, (rival.x - f.x) * f.face));
      sight(c, f.t, phases[0], range);
      volley(c, f.t - phases[1].t, phases[1].reach);
      brineJet(c, f.t - phases[2].t, phases[2].reach);
    } else firestorm(c, f.t, phases);
    c.restore();
  }

  function ultimatePose(c, f, move) {
    const [first, second, last] = move.phases;
    const art = attacks[f.id];
    const phase = f.t < first.t - 3 ? 0 : f.t < second.t - 3 ? 1 :
      f.t < last.t - 3 ? 2 : f.t < last.t + 11 ? 3 : 4;
    // Use the painted windup, jab, open palms and follow-through in turn.
    const row = phase === 1 ? 0 : phase === 2 && f.id ? 1 : 2;
    const col = phase === 0 ? 0 : phase === 4 ? 2 : 1;
    drawAtlasFrame(c, art, f, row, col);
    if (phase === 4) return;
    const charge = Math.min(1, f.t / first.t);
    const color = f.id ? '#ff661c' : '#9afb5a';
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    if (phase === 0) c.translate(34, -113);
    else if (phase === 1) c.translate(f.id ? 73 : 89, f.id ? -111 : -123);
    else if (phase === 2 && f.id) c.translate(37, -173);
    else c.translate(76, -116);
    const r = 8 + 13 * charge;
    oval(c, 0, 0, r * 1.24, r * 1.24, f.id ? '#fe430e68' : '#7ad42268');
    oval(c, 0, 0, r * .78, r * .78, color);
    oval(c, 0, 0, r * .49, r * .49, '#fffada');
    c.strokeStyle = f.id ? '#ffd467' : '#e7ff9e';
    c.lineWidth = 3;
    if (!reduced?.matches) c.rotate(f.t * .14);
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI * 2 / 3);
      c.beginPath();
      c.arc(0, 0, r * 1.42, 0, 1.4);
      c.stroke();
    }
    c.restore();
  }

  function technique(c, f, move) {
    const age = f.t - FIGHT_ATTACK_IMPACT[f.attack];
    const dive = f.attack === 'dive', air = dive || f.attack === 'surge';
    const impact = age >= -2 && age < move.hold;
    const column = age < -2 ? 0 : impact ? 1 : 2;
    const atlas = attacks[f.id];
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    if (air && age > -10 && age < 10) slipstream(c, dive, age);
    c.save();
    if (air && f.y < GROUND) {
      const turn = Math.min(1, (age + 8) / 6, (14 - age) / 8);
      c.translate(0, -95);
      c.rotate(Math.max(0, turn) * (dive ? .54 : .25));
      c.translate(0, 95);
    }
    if (atlas.naturalWidth) {
      c.drawImage(atlas, column * FRAME_CELL, move.row * FRAME_CELL, FRAME_CELL, FRAME_CELL,
        -FRAME_CELL / 2 * FRAME_SCALE, -FRAME_BASELINE * FRAME_SCALE,
        FRAME_CELL * FRAME_SCALE, FRAME_CELL * FRAME_SCALE);
    } else {
      const pose = poses[impact ? 1 : 2], row = rows[f.id];
      c.drawImage(fighters, pose.left, row.top, pose.width, row.height,
        -pose.anchor * row.scale, -row.baseline * row.scale, pose.width * row.scale, row.height * row.scale);
    }
    c.restore();
    if (age >= -5 && age < 12) {
      if (f.attack === 'blast') brine(c, age);
      if (f.attack === 'uppercut') inferno(c, age);
    }
    c.restore();
  }

  // Combat holds its final tick once a round is decided. Finish the winner's
  // swing and lay a fighter with no health on his back. Drawing only.
  const FALL = 25;
  function settle(f, ticks) {
    const y = Math.min(GROUND, f.y + .4 * ticks * ticks);
    const pose = { ...f, y, stun: 0, block: false, crouch: false, walking: false };
    if (!f.hp) return { ...pose, attack: '', fall: Math.min(1, ticks / FALL) };
    const t = f.t + ticks;
    const swinging = f.attack && t <= (FIGHT_ULTIMATES[f.attack]?.end ?? FIGHT_ATTACK_IMPACT[f.attack] + 23);
    return { ...pose, crouch: f.crouch && !!swinging, attack: swinging ? f.attack : '', t: swinging ? t : 0 };
  }

  // Tip over the back heel. Near a wall the boots skid forward to make room.
  function knockout(c, f) {
    const { left, width, anchor } = poses[0];
    const { top, height, baseline, scale } = rows[f.id];
    const edge = 30; // The painted heel and back start this far into the sheet.
    const heel = anchor * scale - edge;
    const drop = Math.min(1, f.fall / .8) ** 2;
    const bounce = Math.sin(Math.max(0, f.fall - .8) * 5 * Math.PI) * .07;
    const rest = Math.max(208, Math.min(W - 208, f.x - f.face * (heel + 24)));
    const start = f.x - f.face * heel;
    const x = start + (rest - start) * drop;
    oval(c, x - f.face * 95 * drop, GROUND + 5, 60 + 50 * drop, 9, '#05090bb0');
    if (!fighters.naturalWidth) return;
    c.save();
    c.translate(x, f.y + 5 * drop);
    c.scale(f.face, 1);
    c.rotate(-1.67 * (drop - bounce));
    c.drawImage(fighters, left, top, width, height, -edge, -baseline * scale, width * scale, height * scale);
    c.restore();
  }

  // Blake's two finishers, drawn over the painted fighters. A won match plays
  // one after the fall: Dillin seals Habanero in a pickle jar, or Habanero
  // spins Dillin through a salsa blender and out onto a tortilla chip.
  // Every pose comes from the tick, so any moment can be drawn on its own.
  const FINALE = 150;
  const part = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  const ease = v => v * v * (3 - 2 * v);
  const mix = (a, b, k) => a + (b - a) * k;
  const THUDS = [[34, 9], [96, 6]], SPINS = [[38, 5], [92, 9], [118, 7]];

  // Where the gag plays, clear of the walls, and where the winner makes room.
  function marksFor(fighters) {
    const loser = fighters[fighters[0].hp ? 1 : 0], winner = fighters[1 - loser.id];
    const heel = poses[0].anchor * rows[loser.id].scale - 30;
    const boots = Math.max(208, Math.min(W - 208, loser.x - loser.face * (heel + 24)));
    const from = boots - loser.face * 101;
    const at = Math.max(150, Math.min(W - 150, from));
    const side = winner.x < loser.x ? -1 : 1;
    const stand = side < 0 ? Math.min(winner.x, at - 205) : Math.max(winner.x, at + 205);
    return { loser, winner, from, at, side, stand };
  }

  // One painted fighter turning about his middle, 95 above his soles.
  function doll(c, id, pose, face, x, y, turn, size = 1, wide = 1) {
    const { left, width, anchor } = poses[pose];
    const { top, height, baseline, scale } = rows[id];
    const k = scale * size;
    c.save();
    c.translate(x, y);
    c.scale(face * wide, 1);
    c.rotate(turn);
    c.drawImage(fighters, left, top, width, height, -anchor * k, 95 * size - baseline * k, width * k, height * k);
    c.restore();
  }

  function dizzy(c, x, y, t) {
    for (let i = 0; i < 4; i++) {
      const a = t * .11 + i * Math.PI / 2;
      c.save();
      c.translate(x + Math.cos(a) * 46, y + Math.sin(a) * 11);
      c.scale(1 + Math.sin(a) * .25, 1 + Math.sin(a) * .25);
      c.beginPath();
      for (let j = 0; j < 10; j++) {
        const r = j % 2 ? 4 : 9, b = j * Math.PI / 5 - Math.PI / 2;
        c.lineTo(Math.cos(b) * r, Math.sin(b) * r);
      }
      c.closePath();
      c.fillStyle = '#ffe066';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#1a1208';
      c.stroke();
      c.restore();
    }
  }

  function puff(c, x, age) {
    if (age < 0 || age > 18) return;
    c.save();
    c.globalAlpha = .5 * (1 - age / 18);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      oval(c, x + side * (90 + age * (2 + i * 1.6)), GROUND - 4 - i * 5 - age * .8, 9 + age * .6, 7 + age * .4, '#cfd8c8');
    }
    c.restore();
  }

  // A filled shape waving along its top, for the brine and the salsa.
  function liquid(c, half, floor, top, t, color, chop) {
    c.beginPath();
    c.moveTo(-half, floor);
    for (let x = -half; x <= half; x += 8) c.lineTo(x, top + Math.sin(t * .2 + x * .07) * chop);
    c.lineTo(half, floor);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }

  function pickled(c, { loser, from, at }, t) {
    const up = ease(part(t, 0, 14));
    const fill = ease(part(t, 40, 82));
    const drop = -560 * (1 - part(t, 14, 34) ** 2);
    const lid = -330 * (1 - part(t, 78, 96) ** 2);
    const bob = fill * (12 + Math.sin(t * .13) * 5);
    const x = mix(from, at, up), y = mix(375, GROUND - 95, up) - Math.sin(up * Math.PI) * 34 - bob;
    oval(c, at, GROUND + 5, mix(60, 122, part(t, 14, 34)), 11, '#05090bb0');
    c.save();
    c.translate(at, GROUND + 2);
    // The far side of the glass, then the prisoner, then the brine over him.
    const glass = () => {
      c.beginPath();
      c.roundRect(-108, drop - 214, 216, 214, [44, 44, 22, 22]);
    };
    glass();
    c.fillStyle = '#d9f6ff26';
    c.fill();
    c.save();
    if (!drop) c.clip();
    c.translate(-at, -GROUND - 2);
    doll(c, loser.id, 2, loser.face, x, y, mix(-1.67, 0, up) + up * Math.sin(t * .17) * .1);
    c.translate(at, GROUND + 2);
    if (fill) {
      const top = -fill * 188;
      const brine = c.createLinearGradient(0, top, 0, 0);
      brine.addColorStop(0, '#d8f07a58');
      brine.addColorStop(1, '#6fa02c88');
      liquid(c, 112, 0, top, t, brine, 4);
      for (let i = 0; i < 12; i++) {
        const rise = (i * 47 + t * (1 + i % 3 * .5)) % 186;
        if (rise > -top - 8) continue;
        const px = Math.sin(i * 2.4 + t * .03) * 92;
        if (i % 3) oval(c, px, -rise, 2 + i % 3, 2 + i % 3, '#f3ffd0b0');
        else oval(c, px, -rise, 8, 2.5, '#3f6d1d', i + t * .02);
      }
    }
    c.restore();
    glass();
    c.lineWidth = 6;
    c.strokeStyle = '#10201cd0';
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = '#e8fbffd0';
    c.stroke();
    c.fillStyle = '#ffffff70';
    c.beginPath();
    c.roundRect(-92, drop - 176, 11, 128, 6);
    c.roundRect(-74, drop - 176, 4, 82, 3);
    c.fill();
    if (t > 34) {
      const y = -214 + lid;
      const tin = c.createLinearGradient(-96, 0, 96, 0);
      tin.addColorStop(0, '#8d6a14');
      tin.addColorStop(.3, '#ffe487');
      tin.addColorStop(.62, '#d3a52b');
      tin.addColorStop(1, '#80600f');
      c.fillStyle = tin;
      c.strokeStyle = '#17130a';
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(-96, y - 24, 192, 32, 8);
      c.fill();
      c.stroke();
      c.fillStyle = '#17130a40';
      for (let i = 1; i < 16; i++) c.fillRect(-96 + i * 12, y - 14, 3, 20);
    }
    const label = part(t, 98, 106);
    if (label) {
      c.translate(0, -84);
      c.rotate(-.05);
      const pop = label * (1.3 - .3 * label);
      c.scale(pop, pop);
      c.fillStyle = '#f7f1da';
      c.strokeStyle = '#17130a';
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(-78, -30, 156, 60, 6);
      c.fill();
      c.stroke();
      text(c, 'PICKLED', 0, 6, 33, '#2f6b12', 'center', 'Impact, Arial Black, sans-serif');
      text(c, 'BEST BEFORE: NEVER', 0, 22, 12, '#5a4a20');
    }
    c.restore();
    puff(c, at, t - 34);
    if (t < 36) dizzy(c, x, y - 112, t);
  }

  function blended(c, { loser, from, at, side }, t) {
    const away = -side; // The blender comes and goes on the far side.
    const slide = away * 640 * (1 - ease(part(t, 2, 20)) + ease(part(t, 100, 118)));
    const out = part(t, 92, 118), chip = part(t, 104, 112), landed = t >= 118;
    const spinning = t >= 40 && t < 92;
    const fill = .84 * ease(part(t, 40, 76)) * (1 - .8 * part(t, 92, 98));
    oval(c, at, GROUND + 5, 104, 10, '#05090bb0');
    if (chip) {
      c.save();
      c.translate(at, GROUND + 6);
      c.scale(chip * (1.2 - .2 * chip), chip);
      c.beginPath();
      c.moveTo(-126, -36);
      c.quadraticCurveTo(4, -58, 132, -34);
      c.quadraticCurveTo(152, -28, 136, -17);
      c.quadraticCurveTo(76, 14, 14, 30);
      c.quadraticCurveTo(2, 34, -10, 28);
      c.quadraticCurveTo(-74, 6, -132, -20);
      c.quadraticCurveTo(-146, -29, -126, -36);
      c.fillStyle = '#edc15b';
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = '#3a2408';
      c.stroke();
      for (let i = 0; i < 11; i++) oval(c, -104 + i * 21, -28 + Math.sin(i * 2.7) * 8 + (i % 2) * 8, 6, 2.5, '#b67d22');
      oval(c, -8, -15, 58, 12, '#cf2f1b');
      oval(c, 46, -23, 17, 5, '#cf2f1b');
      oval(c, -20, -18, 34, 5, '#f0593a');
      for (let i = 0; i < 5; i++) oval(c, -48 + i * 21, -15 + Math.sin(i * 4) * 5, 5, 3, i % 2 ? '#5d9c2c' : '#ffd35c');
      c.restore();
    }
    // In over the rim, round and round, then out through the lid.
    const toss = part(t, 0, 30), jug = GROUND - 150;
    let x = at, y = jug, turn = 0, size = .68, wide = 1;
    if (t < 30) {
      const k = ease(toss);
      x = mix(from, at, k);
      y = mix(375, jug, k) - Math.sin(toss * Math.PI) * 170;
      turn = -1.67 * (1 - k) - Math.PI * 2 * k;
      size = mix(1, .68, k);
    } else if (spinning) {
      wide = Math.cos((t - 40) * .55);
      y += Math.sin(t * .4) * 9;
      turn = Math.sin(t * .23) * .2;
    } else if (out) {
      size = mix(.68, 1, ease(out));
      y = mix(jug, GROUND - 107, out) - Math.sin(out * Math.PI) * 330;
      turn = landed ? Math.sin(t * .16) * .13 : Math.PI * 4 * out;
    }
    const inside = t >= 30 && t < 94;
    if (!inside && !landed && t < 30) doll(c, loser.id, 0, loser.face, x, y, turn, size);
    c.save();
    c.translate(at + slide + (spinning ? Math.sin(t * 2.3) * 3 : 0), GROUND + 2);
    const jar = () => {
      c.beginPath();
      c.moveTo(-70, -66);
      c.lineTo(-90, -248);
      c.lineTo(90, -248);
      c.lineTo(70, -66);
      c.closePath();
    };
    if (Math.abs(slide) < 620) {
      jar();
      c.fillStyle = '#d9f6ff30';
      c.fill();
      c.save();
      c.clip();
      if (inside) doll(c, loser.id, 2, loser.face, 0, y - GROUND - 2, turn, size, wide);
      if (fill) {
        const top = -66 - fill * 182;
        const salsa = c.createLinearGradient(0, top, 0, -66);
        salsa.addColorStop(0, '#ff5a38c8');
        salsa.addColorStop(1, '#a01608e8');
        liquid(c, 96, -60, top, t * 3, salsa, 7);
        for (let i = 0; i < 14; i++) {
          const px = Math.cos(t * .5 + i * 1.3) * (20 + i % 4 * 16), py = -78 - (i * 31 + t * 3) % 150;
          if (py > top + 6) oval(c, px, py, 6, 4, i % 3 ? '#ffd35c' : '#5d9c2c', i + t * .2);
        }
      }
      c.restore();
      jar();
      c.lineWidth = 6;
      c.strokeStyle = '#10201cd0';
      c.stroke();
      c.lineWidth = 3;
      c.strokeStyle = '#e8fbffd0';
      c.stroke();
      c.fillStyle = '#ffffff70';
      c.beginPath();
      c.moveTo(-76, -232);
      c.lineTo(-66, -232);
      c.lineTo(-56, -110);
      c.lineTo(-63, -110);
      c.fill();
      const base = c.createLinearGradient(0, -68, 0, 0);
      base.addColorStop(0, '#5a5f6b');
      base.addColorStop(1, '#1d2027');
      c.fillStyle = base;
      c.strokeStyle = '#0c0d10';
      c.lineWidth = 5;
      c.beginPath();
      c.roundRect(-82, -68, 164, 68, 12);
      c.fill();
      c.stroke();
      for (const px of [-52, -22]) {
        oval(c, px, -33, 11, 11, '#0c0d10');
        oval(c, px, -33, 8, 8, spinning && px < -40 ? '#ff5a38' : '#ffc94d');
      }
      text(c, 'SALSA', 32, -26, 21, '#ff7a55', 'center', 'Impact, Arial Black, sans-serif');
      // The lid drops on, then blows off with the passenger behind it.
      if (t > 24 && t < 118) {
        c.save();
        c.translate(away * -60 * out, -250 - 190 * (1 - part(t, 26, 38) ** 2) - Math.sin(Math.min(1, out * 1.3) * Math.PI) * 330);
        c.rotate(out * 7);
        c.fillStyle = '#343842';
        c.beginPath();
        c.roundRect(-96, -12, 192, 22, 7);
        c.roundRect(-20, -26, 40, 16, 6);
        c.fill();
        c.stroke();
        c.restore();
      }
    }
    c.restore();
    if (t >= 94) {
      doll(c, loser.id, landed ? 0 : 2, loser.face, x, y, turn, size);
      if (landed) {
        for (let i = 0; i < 6; i++) oval(c, x + Math.sin(i * 2.2 + 1) * 34, y - 58 + i * 24, 8 - i % 3 * 2, 6 - i % 3, '#dd3a22');
        dizzy(c, x, y - 108, t);
      }
      for (let i = 0; i < 16; i++) {
        const age = t - 92;
        if (age > 26) break;
        oval(c, at + Math.sin(i * 1.9) * age * 8, GROUND - 250 - Math.cos(i * 1.3) * age * 7 - age * 5 + age * age * .55, 7 - i % 3, 5, i % 4 ? '#e8432a' : '#ffd35c');
      }
    }
    puff(c, at, t - 118);
  }

  // The result moves up out of the way, and the gag gets its name.
  function finale(c, state, t) {
    const pickle = state.fighters[1].hp === 0;
    const shade = c.createLinearGradient(0, 0, 0, 150);
    shade.addColorStop(0, '#050a0be8');
    shade.addColorStop(1, '#050a0b00');
    c.fillStyle = shade;
    c.fillRect(0, 0, W, 150);
    const from = pickle ? 98 : 118, up = ease(part(t, from - 10, from)), pop = part(t, from, from + 8);
    text(c, state.finale || state.notice, W / 2, mix(74, 42, up), mix(44, 27, up), '#e1f39d', 'center', 'Impact, Arial Black, sans-serif');
    if (!pop) return;
    c.save();
    c.translate(W / 2, 98);
    c.scale(1.5 - .5 * ease(pop), 1.5 - .5 * ease(pop));
    c.globalAlpha = pop;
    text(c, pickle ? 'YOU’VE BEEN PICKLED!' : 'SALSA SUPREME!', 0, 0, 56, pickle ? '#d5ef82' : '#ff9c6c', 'center', 'Impact, Arial Black, sans-serif');
    c.restore();
  }

  function fighter(c, f, time, paused) {
    if (f.fall !== undefined) return knockout(c, f);
    const airborne = GROUND - f.y;
    oval(c, f.x, GROUND + 4, Math.max(26, 61 - airborne * .24), 8, airborne ? '#05090b64' : '#05090bb0');
    const ultimate = FIGHT_ULTIMATES[f.attack];
    if (ultimate && attacks[f.id].naturalWidth && f.t < ultimate.phases[2].t + 23) {
      return ultimatePose(c, f, ultimate);
    }
    if (signature[f.attack] && fighters.naturalWidth && f.t < FIGHT_ATTACK_IMPACT[f.attack] + 15) {
      return technique(c, f, signature[f.attack]);
    }
    if (f.crouch && fighters.naturalWidth) return duck(c, f);
    if (f.attack === 'overhead' && f.t <= FIGHT_ATTACK_IMPACT.overhead + 11 && fighters.naturalWidth) {
      return overhead(c, f);
    }
    const walk = walks[f.id];
    if (f.walking && walk.naturalWidth) {
      // Travel is signed relative to facing so retreating runs the steps in reverse.
      const phase = Math.floor(f.walkDistance / WALK_FRAME_DISTANCE);
      const frame = ((phase % WALK_FRAMES) + WALK_FRAMES) % WALK_FRAMES;
      drawAtlasFrame(c, walk, f, Math.floor(frame / WALK_COLUMNS), frame % WALK_COLUMNS);
      return;
    }
    const attack = attackPoses[f.attack];
    const sinceImpact = attack ? f.t - FIGHT_ATTACK_IMPACT[f.attack] : 0;
    const attackArt = attacks[f.id];
    if (attack && attackArt.naturalWidth && sinceImpact < attack.settle) {
      const column = sinceImpact < 0 ? 0 : sinceImpact < attack.impactHold ? 1 : 2;
      if (f.attack === 'heavy' && column === 1) heavySweep(c, f, sinceImpact, attack.impactHold);
      drawAtlasFrame(c, attackArt, f, attack.row, column);
      return;
    }
    if (!fighters.naturalWidth) return;
    const t = paused ? 0 : time;
    const striking = attack && !attackArt.naturalWidth && sinceImpact >= -2 && sinceImpact <= 8;
    const pose = poses[striking ? 1 : f.block || f.attack || airborne > 24 ? 2 : 0];
    const { top, height, baseline, scale } = rows[f.id];
    const recoil = f.stun ? -Math.max(Math.min(f.stun * .004, .065), jolt(f)) : 0;
    const lunge = striking ? (f.attack === 'heavy' ? 8 : 4) : 0;
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    const lean = f.stun ? 0 : f.vx * f.face * .012;
    c.rotate(recoil + lean + (striking ? .035 : 0));
    const stretch = 1 + Math.sin(t * 4 + f.id) * .009;
    const left = -pose.anchor * scale + lunge, up = -baseline * scale * stretch;
    c.drawImage(fighters, pose.left, top, pose.width, height, left, up, pose.width * scale, height * scale * stretch);
    const glare = flash(f), ghost = glare > 0 && silhouette();
    if (ghost) {
      c.globalAlpha = glare;
      c.drawImage(ghost, pose.left, top, pose.width, height, left, up, pose.width * scale, height * scale * stretch);
    }
    c.restore();
  }

  function projectiles(c, shots) {
    for (const { id, x, y, vx } of shots) {
      c.save();
      c.translate(x, y);
      c.scale(Math.sign(vx), 1);
      const trail = c.createLinearGradient(-64, 0, 20, 0);
      trail.addColorStop(0, 'transparent');
      trail.addColorStop(1, palette[id]);
      c.beginPath();
      c.moveTo(-66, 0);
      c.quadraticCurveTo(10, -30, 23, 0);
      c.quadraticCurveTo(10, 30, -66, 0);
      c.fillStyle = trail;
      c.fill();
      oval(c, 6, 0, 14, 7, '#fff9cd');
      oval(c, -10, -5, 10, 2, '#fff9cd', -.17);
      c.restore();
    }
  }

  function particles(c, sparks) {
    c.save();
    c.lineCap = 'round';
    for (const p of sparks) {
      c.globalAlpha = Math.min(p.life / 10, 1);
      c.strokeStyle = p.color;
      c.lineWidth = 1.5 + p.life * .075;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x - p.vx * 2.35, p.y - p.vy * 2.35);
      c.stroke();
    }
    c.restore();
  }

  // Come in close while the fighters trade blows, most of all on a phone,
  // and ease back out as they separate. Only the picture moves. The bars,
  // the clock and everything the fight measures stay where they are.
  const camera = { zoom: 1, x: W / 2 };
  function aim(state, ticks) {
    const { width, bell } = state;
    const closest = !state.run || !width || reduced?.matches ? 1 : width < 700 ? 1.35 : 1.1;
    let left = W, right = 0;
    const gag = state.finisher >= 0 && marksFor(state.fighters);
    for (const f of state.fighters) {
      if (gag) {
        left = Math.max(0, Math.min(left, gag.at - 190, gag.stand - 120));
        right = Math.min(W, Math.max(right, gag.at + 190, gag.stand + 120));
        continue;
      }
      // Keep a full Ultimate in view, and a fallen fighter down to his hat.
      const reach = FIGHT_ULTIMATES[f.attack]?.phases[2].reach;
      const end = f.x + f.face * (reach ? reach + 50 : bell !== undefined && !f.hp ? -290 : 0);
      left = Math.max(0, Math.min(left, f.x - 210, end));
      right = Math.min(W, Math.max(right, f.x + 210, end));
    }
    const zoom = Math.max(1, Math.min(closest, W / (right - left)));
    const x = (left + right) / 2;
    // Start every round in place. Pull back faster than it moves in.
    const opening = state.delay && !state.training && bell === undefined;
    camera.zoom += (zoom - camera.zoom) * (opening ? 1 : 1 - (zoom > camera.zoom ? .95 : .86) ** ticks);
    camera.x += (x - camera.x) * (opening ? 1 : 1 - .88 ** ticks);
    return Math.abs(zoom - camera.zoom) > .002 || Math.abs(x - camera.x) > .5;
  }

  // Apply the camera and the shake together. Zooming in a touch while it
  // shakes, and stopping at the walls, keeps the backdrop's edge out of view.
  function follow(c) {
    const size = reduced?.matches ? 0 : shake.size * Math.max(0, 1 - shake.age / 16) ** 1.5;
    const zoom = Math.max(camera.zoom, 1 + size * .0035);
    if (zoom < 1.001) return;
    const wide = W / zoom, tall = H / zoom;
    const x = camera.x - wide / 2 + Math.sin(shake.age * 2.1 + 1) * size;
    // The floor stays put as the view closes in, with headroom for a jump.
    const y = (H - tall) * .64 + Math.cos(shake.age * 2.7) * size * .6;
    c.scale(zoom, zoom);
    c.translate(-Math.max(0, Math.min(W - wide, x)), -Math.max(0, Math.min(H - tall, y)));
  }

  function barPath(c) {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(386, 0);
    c.lineTo(374, 20);
    c.lineTo(0, 20);
    c.closePath();
  }

  // Keep the play area clear, even when the fighters jump into a corner.
  function comboBadge(c, f, zoom) {
    if (!(f.combo >= 2 && f.comboTicks > 0)) return;
    const size = Math.min(1.35, zoom);
    const scale = size * (1 + Math.max(0, f.comboTicks - 52) * .013);
    c.save();
    c.translate(f.id ? W - 147 * size : 147 * size, 482 + 40 * (camera.zoom - 1));
    c.scale(scale, scale);
    c.globalAlpha = Math.min(1, f.comboTicks / 9);
    c.save();
    c.transform(1, 0, -.23, 1, 0, 0);
    c.fillStyle = '#081419eb';
    c.fillRect(-106, -30, 205, 60);
    c.fillStyle = palette[f.id];
    c.fillRect(-106, -30, 74, 60);
    c.fillRect(-116, -30, 5, 60);
    c.fillRect(-124, -30, 2, 60);
    c.restore();
    text(c, f.combo, -69, 18, f.combo < 10 ? 53 : 39, '#0d1717');
    text(c, 'HITS', -16, -2, 26, palette[f.id], 'left');
    text(c, f.comboDamage + ' DMG', -16, 20, 19, '#fff9e1', 'left');
    c.restore();
  }

  // A separate track stays readable as health falls. The notches mark
  // tenths; the label and bright full bar also signal readiness by shape.
  function power(c, f, edge, state, zoom) {
    const height = 20 * Math.min(1.4, zoom);
    const amount = Math.max(0, Math.min(100, f.meter || 0));
    const full = amount === 100;
    const ready = full && state.run && !state.delay && !state.pause && !state.ended &&
      f.y === GROUND && !f.stun && !f.attack && !f.cd && !f.block;
    const color = full ? '#ffe66d' : palette[f.id];
    c.save();
    c.translate(edge, 39);
    c.scale(f.id ? -1 : 1, 1);
    c.fillStyle = ready ? color : '#071016ee';
    c.fillRect(0, 0, 102, height);
    c.transform(1, 0, -.52, 1, 115, 3);
    c.fillStyle = '#071016ed';
    c.fillRect(-2, -2, 262, 18);
    c.fillStyle = '#526267';
    c.fillRect(0, 0, 258, 14);
    c.fillStyle = color;
    c.fillRect(0, 0, amount * 2.58, 14);
    c.fillStyle = '#ffffff5e';
    c.fillRect(0, 0, amount * 2.58, 3);
    c.fillStyle = '#071016';
    for (let i = 1; i < 10; i++) c.fillRect(i * 26 - 2, 0, 2, 14);
    c.restore();
    const label = zoom > 1.1 ? full ? 'ULT' : amount :
      ready ? 'ULT READY' : full ? 'ULT FULL' : 'POWER ' + amount;
    text(c, label, edge + (f.id ? -51 : 51), 39 + height * .8, 16 * zoom, ready ? '#151c1c' : '#fff9df');
  }

  // The canvas shrinks to fit a phone. Enlarge its labels to compensate, and
  // let the move name take the fighter's line so it never hides a jump.
  function hud(c, state, zoom) {
    const { fighters: players, timer, round, training, you } = state;
    const small = zoom > 1.1;
    const line = 39 + 20 * Math.min(1.4, zoom);
    for (const [i, f] of players.entries()) {
      const edge = i === 0 ? 27 : W - 27;
      c.save();
      c.translate(edge, 14);
      c.scale(i === 0 ? 1 : -1, 1);
      barPath(c);
      c.fillStyle = '#221d1cf0';
      c.fill();
      c.save();
      c.clip();
      // Health that just went stays pale for a moment, then drains away.
      if (marks[i].trail > f.hp) {
        c.fillStyle = '#fff0b8';
        c.fillRect(386 * f.hp / 100, 0, 386 * (marks[i].trail - f.hp) / 100, 20);
      }
      const fill = c.createLinearGradient(0, 0, 0, 20);
      fill.addColorStop(0, palette[i]);
      fill.addColorStop(1, i ? '#cf4928' : '#728b37');
      c.fillStyle = fill;
      c.fillRect(0, 0, 386 * f.hp / 100, 20);
      c.fillStyle = '#fff9dc63';
      c.fillRect(0, 0, 386 * f.hp / 100, 3);
      c.restore();
      c.lineWidth = 1.5;
      c.strokeStyle = '#eee7ce65';
      c.stroke();

      for (let j = 0; !training && j < 2; j++) {
        // Beside the clock, or under it where larger names need the room.
        const size = small ? 1.6 : 1;
        const x = small ? 434 - j * 23 : 350 - j * 17, y = small ? 91 : 55;
        c.beginPath();
        c.moveTo(x, y - 6 * size);
        c.lineTo(x + 5 * size, y);
        c.lineTo(x, y + 6 * size);
        c.lineTo(x - 5 * size, y);
        c.closePath();
        c.fillStyle = j < f.score ? palette[i] : '#131c1d';
        c.fill();
        c.stroke();
      }
      c.restore();
      const align = i === 0 ? 'left' : 'right';
      power(c, f, edge, state, zoom);
      const ultimate = f.attack === 'license' ? 'LICENSE TO DILL' : f.attack === 'scoville' ? 'ONE MILLION SCOVILLE' : '';
      const cue = ultimate || signature[f.attack]?.name || (f.attack === 'special' ? (i ? 'CAPSAICIN CANNON' : 'SEED SHOT') :
        training && f.attack === 'light' ? 'PUNCH' : training && f.attack === 'heavy' ? 'HEAVY' :
        f.attack === 'overhead' ? 'OVERHEAD' : f.attack === 'low' ? 'LOW JAB' :
        f.attack === 'sweep' ? 'SWEEP' : f.block ? (f.crouch ? 'LOW BLOCK' : 'BLOCK') :
        f.crouch ? 'DUCK' : '');
      const replace = small && cue;
      const base = line + 6 + 14 * zoom;
      if (!replace) text(c, names[i], edge, base, 17 * zoom, palette[i], align);
      const tag = training ? (training.seat === i ? 'YOU' : 'DUMMY') : you === undefined ? '' : you === i ? 'YOU' : 'CPU';
      if (tag && !replace) {
        // Training's wider plate sits by the clock, where the round marks go.
        const plate = training && !small;
        const start = plate ? 284 : 35 + c.measureText(names[i]).width;
        const own = tag === 'YOU';
        const size = (training ? 16 : 14) * zoom, height = plate ? 22 : size * 1.5;
        c.font = '850 ' + size + 'px system-ui, sans-serif';
        const width = plate ? 92 : c.measureText(tag).width + 12;
        const left = i ? W - start - width : start, top = base - 6 * zoom - height / 2;
        c.fillStyle = own ? palette[i] : '#132125';
        c.fillRect(left, top, width, height);
        text(c, tag, left + width / 2, top + height / 2 + size * .36, size, own ? '#081418' : '#ffe9cd');
      }
      comboBadge(c, f, zoom);
      if (cue) {
        const size = small ? 17 * zoom : 20;
        c.font = '850 ' + size + 'px system-ui, sans-serif';
        const width = c.measureText(cue).width + 16;
        const top = small ? line + 2 : 89;
        c.fillStyle = ultimate ? palette[i] : '#060c0de8';
        c.fillRect(i ? edge - width + 8 : edge - 8, top, width, size * 1.2 + 6);
        text(c, cue, edge, top + size + 2, size, ultimate ? '#071016' : f.block ? '#a4edff' : signature[f.attack] ? palette[i] : '#fff4d6', align);
      }
    }
    c.fillStyle = '#10191de8';
    c.strokeStyle = '#e7d7ac90';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(435, 18, 90, 57, 5);
    c.fill();
    c.stroke();
    if (small) {
      text(c, training ? '\u221e' : String(timer).padStart(2, '0'), 480, 63, 46, timer <= 10 && !training ? '#ff9c6c' : '#fff4d6');
    } else if (training) {
      text(c, '\u221e', 480, 54, 42, '#fff4d6');
      text(c, 'TRAINING', 480, 68, 12, '#d5ef82');
    } else {
      text(c, String(timer).padStart(2, '0'), 480, 54, 35, timer <= 10 ? '#ff9c6c' : '#fff4d6');
      text(c, 'ROUND ' + round, 480, 68, 10, '#bfc9b7');
    }
  }

  function banner(c, title, note, zoom = 1) {
    const shade = c.createLinearGradient(0, 0, W, 0);
    shade.addColorStop(0, '#09101000');
    shade.addColorStop(.24, '#091010df');
    shade.addColorStop(.76, '#091010df');
    shade.addColorStop(1, '#09101000');
    c.fillStyle = shade;
    c.fillRect(0, 180, W, 102);
    const size = title.length > 17 ? 42 : 58;
    text(c, title, W / 2, note ? 268 : 250, size, '#fff4d6', 'center', 'Impact, Arial Black, sans-serif');
    if (note) text(c, note, W / 2, 211, 26 * Math.min(1.25, zoom), '#e1f39d');
  }

  // Pass note for a line above the round number, and soon for the arena that
  // comes next. Pass width, the canvas width on screen, to keep labels readable on a
  // phone. Pass bell, the ticks since a round was decided, to play a fall.
  // Returns true while a hit or the camera is still settling.
  return function paint(c, state) {
    const now = performance.now(), time = now / 1000;
    const zoom = state.width ? Math.max(1, Math.min(1.7, 620 / state.width)) : 1;
    const { bell } = state;
    const over = bell !== undefined;
    const beat = state.pause ? 0 : Math.min(3, (now - painted) / STEP);
    const settling = react(state, now, beat), moving = aim(state, beat);
    // Let a knockout blow hang for a moment before the fall.
    const hang = !reduced?.matches && state.fighters.some(f => !f.hp) ? KO_HOLD : 0;
    const ticks = over && reduced?.matches ? FALL : bell - hang;
    // Pass finisher, the ticks since a finisher began, to play one.
    const scene = !(state.finisher >= 0) ? undefined : reduced?.matches ? FINALE : Math.min(FINALE, state.finisher);
    if (scene !== undefined) for (const [at, size] of state.fighters[1].hp ? SPINS : THUDS) {
      if (scene >= at && scene - beat < at) Object.assign(shake, { size, age: 0 });
    }
    const players = state.fighters.map(f => !over ? posed(f) : ticks < 0 ? { ...f, x: f.x + rattle(f) } : settle(f, ticks));
    // Make the flash ready while both fighters wait for the bell.
    if (state.run && state.delay) silhouette();
    stage(c, time, state.arena);
    if (state.soon) artFor(state.soon).start();
    c.save();
    follow(c);
    // Keep a diving or dashing fighter's hand visible at close quarters.
    const [a, b] = players;
    if (scene === undefined) {
      ultimateField(c, a, b);
      ultimateField(c, b, a);
      const above = ((a.attack === 'dive' || a.attack === 'surge') && !b.attack) || b.fall !== undefined;
      fighter(c, above ? b : a, time, state.pause);
      fighter(c, above ? a : b, time, state.pause);
    } else {
      const gag = marksFor(state.fighters), { winner, stand } = gag;
      const back = ease(part(scene, 0, 24)), x = mix(winner.x, stand, back);
      const cheer = scene > 100 && scene < FINALE ? Math.abs(Math.sin((scene - 100) * .2)) * 14 : 0;
      fighter(c, { ...players[winner.id], x, y: GROUND - cheer, vx: 0,
        face: gag.at > x ? 1 : -1, walking: x !== winner.x && back < 1, walkDistance: -Math.abs(x - winner.x) }, time, state.pause);
      (gag.loser.id ? pickled : blended)(c, gag, scene);
    }
    projectiles(c, over ? state.projectiles.map(q => ({ ...q, x: q.x + q.vx * bell })) : state.projectiles);
    particles(c, state.particles);
    c.restore();
    if (scene !== undefined) {
      finale(c, state, scene);
      return true;
    }
    hud(c, over && ticks >= 0 ? { ...state, fighters: players } : state, zoom);
    if (state.pause) banner(c, 'PAUSED');
    else if (state.run && (state.ended || state.noticeTicks) && !(ticks < 0)) {
      banner(c, state.notice, over ? (state.ended && state.finale) || (state.fighters.some(f => !f.hp) ? 'K.O.' : 'TIME!') : state.note, zoom);
    }
    return settling || moving;
  };
}

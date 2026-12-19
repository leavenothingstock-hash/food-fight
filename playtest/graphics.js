/* Rendering for the standalone arcade prototype. Simulation lives in combat.js. */
function createFightRenderer({ onReady, onError, onRefresh }) {
  const W = 960;
  const H = 540;
  const GROUND = 426;
  const palette = ['#d5ef82', '#ff9c6c'];
  const names = ['DOUBLE-O-DILL', 'HERR HABANERO'];

  function loadArt(filename, loaded = onRefresh) {
    const image = new Image();
    image.onload = loaded;
    image.src = 'playtest/' + filename;
    return image;
  }
  // The stance sheet doubles as the fallback for all walk and attack poses.
  const fighters = loadArt('fighters.webp', onReady);
  let retries = 0;
  fighters.onerror = () => onError(() => {
    // WebKit can reuse a failed preload when assigned the same URL.
    fighters.src = 'playtest/fighters.webp?retry=' + ++retries;
  });
  const arena = loadArt('arena.webp');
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

  function stage(c, time) {
    c.fillStyle = '#122824';
    c.fillRect(0, 0, W, H);
    if (arena.naturalWidth) c.drawImage(arena, 0, 0, W, H);
    const shade = c.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, '#030b0ee8');
    shade.addColorStop(.22, '#030b0e12');
    shade.addColorStop(.75, '#030b0e00');
    shade.addColorStop(1, '#030b0e94');
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 24; i++) {
      const x = (i * 179.7 + time * (4 + i % 4)) % W;
      const y = 356 - (i * 61 + time * (7 + i % 4)) % 248;
      const alpha = .12 + .16 * Math.sin(time * .9 + i) ** 2;
      oval(c, x, y, i % 3 ? 1 : 1.6, 1, 'rgba(255,219,145,' + alpha + ')');
    }
  }

  function drawAtlasFrame(c, image, f, row, column) {
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    if (f.stun > 10) c.filter = 'brightness(1.22)';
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
    if (f.stun > 10) c.filter = 'brightness(1.22)';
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

  function fighter(c, f, time, paused) {
    const airborne = GROUND - f.y;
    oval(c, f.x, GROUND + 4, Math.max(26, 61 - airborne * .24), 8, airborne ? '#05090b64' : '#05090bb0');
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
    const recoil = f.stun ? -Math.min(f.stun * .004, .065) : 0;
    const lunge = striking ? (f.attack === 'heavy' ? 8 : 4) : 0;
    c.save();
    c.translate(f.x, f.y);
    c.scale(f.face, 1);
    const lean = f.stun ? 0 : f.vx * f.face * .012;
    c.rotate(recoil + lean + (striking ? .035 : 0));
    if (f.stun > 10) c.filter = 'brightness(1.22)';
    const stretch = 1 + Math.sin(t * 4 + f.id) * .009;
    c.drawImage(fighters, pose.left, top, pose.width, height,
      -pose.anchor * scale + lunge, -baseline * scale * stretch,
      pose.width * scale, height * scale * stretch);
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

  function barPath(c) {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(386, 0);
    c.lineTo(374, 20);
    c.lineTo(0, 20);
    c.closePath();
  }

  // Keep the play area clear, even when the fighters jump into a corner.
  function comboBadge(c, f) {
    if (!(f.combo >= 2 && f.comboTicks > 0)) return;
    const scale = 1 + Math.max(0, f.comboTicks - 52) * .013;
    c.save();
    c.translate(f.id ? W - 147 : 147, 482);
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

  function hud(c, state) {
    const { fighters: players, timer, round, training } = state;
    for (const [i, f] of players.entries()) {
      const edge = i === 0 ? 27 : W - 27;
      c.save();
      c.translate(edge, 27);
      c.scale(i === 0 ? 1 : -1, 1);
      barPath(c);
      c.fillStyle = '#221d1cf0';
      c.fill();
      c.save();
      c.clip();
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
        const x = 350 - j * 17;
        c.beginPath();
        c.moveTo(x, 31);
        c.lineTo(x + 5, 36);
        c.lineTo(x, 41);
        c.lineTo(x - 5, 36);
        c.closePath();
        c.fillStyle = j < f.score ? palette[i] : '#131c1d';
        c.fill();
        c.stroke();
      }
      c.restore();
      const align = i === 0 ? 'left' : 'right';
      text(c, names[i], edge, 68, 17, palette[i], align);
      if (training) {
        const trainee = training.seat === i;
        const x = i ? W - 330 : 330;
        c.fillStyle = trainee ? palette[i] : '#132125';
        c.fillRect(x - 46, 51, 92, 23);
        text(c, trainee ? 'YOU' : 'DUMMY', x, 69, 16, trainee ? '#081418' : '#ffe9cd');
      }
      const cue = signature[f.attack]?.name || (f.attack === 'special' ? (i ? 'CAPSAICIN CANNON' : 'SEED SHOT') :
        training && f.attack === 'light' ? 'PUNCH' : training && f.attack === 'heavy' ? 'HEAVY' :
        f.attack === 'overhead' ? 'OVERHEAD' : f.attack === 'low' ? 'LOW JAB' :
        f.attack === 'sweep' ? 'SWEEP' : f.block ? (f.crouch ? 'LOW BLOCK' : 'BLOCK') :
        f.crouch ? 'DUCK' : '');
      comboBadge(c, f);
      if (cue) {
        c.font = '850 20px system-ui, sans-serif';
        const width = c.measureText(cue).width + 16;
        c.fillStyle = '#060c0de8';
        c.fillRect(i ? edge - width + 8 : edge - 8, 79, width, 30);
        text(c, cue, edge, 101, 20, f.block ? '#a4edff' : signature[f.attack] ? palette[i] : '#fff4d6', align);
      }
    }
    c.fillStyle = '#10191de8';
    c.strokeStyle = '#e7d7ac90';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(435, 18, 90, 57, 5);
    c.fill();
    c.stroke();
    if (training) {
      text(c, '\u221e', 480, 54, 42, '#fff4d6');
      text(c, 'TRAINING', 480, 68, 12, '#d5ef82');
    } else {
      text(c, String(timer).padStart(2, '0'), 480, 54, 35, timer <= 10 ? '#ff9c6c' : '#fff4d6');
      text(c, 'ROUND ' + round, 480, 68, 10, '#bfc9b7');
    }
  }

  function banner(c, title, note) {
    const shade = c.createLinearGradient(0, 0, W, 0);
    shade.addColorStop(0, '#09101000');
    shade.addColorStop(.24, '#091010df');
    shade.addColorStop(.76, '#091010df');
    shade.addColorStop(1, '#09101000');
    c.fillStyle = shade;
    c.fillRect(0, 180, W, 102);
    const size = title.length > 17 ? 42 : 58;
    text(c, title, W / 2, note ? 234 : 250, size, '#fff4d6', 'center', 'Impact, Arial Black, sans-serif');
    if (note) text(c, note, W / 2, 259, 14, '#e1f39d');
  }

  return function paint(c, state) {
    const time = performance.now() / 1000;
    stage(c, time);
    // Keep a diving or dashing fighter's hand visible at close quarters.
    const [a, b] = state.fighters;
    const above = (a.attack === 'dive' || a.attack === 'surge') && !b.attack;
    fighter(c, above ? b : a, time, state.pause);
    fighter(c, above ? a : b, time, state.pause);
    projectiles(c, state.projectiles);
    particles(c, state.particles);
    hud(c, state);
    if (state.pause) banner(c, 'PAUSED');
    else if (state.run && state.ended) banner(c, state.notice, 'START / REMATCH TO PLAY AGAIN');
    else if (state.run && state.noticeTicks) banner(c, state.notice);
  };
}

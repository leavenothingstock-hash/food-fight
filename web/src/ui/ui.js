/* Menu screens, drawn on the same 960x540 canvas so keyboard and gamepad navigation share one path.
   Each screen: { enter(g, args), update(g, intents), draw(ctx, g) }. `g` is the Game (main.js).
   Intents come from InputManager.menu(): up down left right confirm back pause.                  */
import { ROSTER, rosterEntry } from '../data/roster.js';
import { STAGES } from '../data/stages.js';
import { getCharacter } from '../sim/registry.js';
import { ACTIONS, ACTION_LABELS, keyLabel, padLabel, DEFAULT_BINDINGS } from '../input/bindings.js';
import { saveSettings } from '../audio/audio.js';
import { DIFFICULTIES } from '../sim/ai.js';

const W = 960, H = 540, TAU = Math.PI * 2;
const FONT = '"Arial Black", Impact, sans-serif';
const img = {};
const getImg = (src) => { if (!src) return null; if (!img[src]) { const i = new Image(); i.src = src; img[src] = i; } return img[src]; };

// ---------------------------------------------------------------- drawing helpers
function text(ctx, s, x, y, { size = 24, color = '#fff', align = 'left', stroke = '#0a0a0c', sw = 6, italic = false, alpha = 1 } = {}) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = `${italic ? 'italic ' : ''}900 ${size}px ${FONT}`; ctx.textAlign = align; ctx.lineJoin = 'round';
  if (stroke) { ctx.lineWidth = sw; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y); }
  ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
}
function panel(ctx, x, y, w, h, { fill = 'rgba(14,10,22,.82)', border = '#ffd23a', skew = 0 } = {}) {
  ctx.save(); ctx.beginPath(); ctx.moveTo(x + skew, y); ctx.lineTo(x + w + skew, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#0a0a0c'; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = border; ctx.stroke(); ctx.restore();
}
function titleText(ctx, s, x, y, size, c1, c2, rot = -0.04) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.font = `900 ${size}px Impact, ${FONT}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.22; ctx.strokeStyle = '#0a0a0c'; ctx.strokeText(s, 0, 0);
  const g = ctx.createLinearGradient(0, -size, 0, size * 0.1); g.addColorStop(0, '#fff'); g.addColorStop(0.35, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillText(s, 0, 0); ctx.restore();
}
function wrap(ctx, s, maxW) {
  const words = s.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
// menu list helper
class List {
  constructor(items) { this.items = items; this.i = 0; }
  move(d) { const n = this.items.length; let k = 0; do { this.i = (this.i + d + n) % n; k++; } while (this.items[this.i].disabled && k < n); }
  handle(intents) { if (intents.has('up')) this.move(-1); if (intents.has('down')) this.move(1); }
  cur() { return this.items[this.i]; }
}
function drawList(ctx, list, x, y, step = 44, size = 28, t = 0) {
  list.items.forEach((it, i) => {
    const sel = i === list.i, yy = y + i * step;
    if (sel) { panel(ctx, x - 24, yy - size - 2, 360, size + 18, { fill: 'rgba(255,210,58,.95)', border: '#fff', skew: 14 }); }
    const label = typeof it.label === 'function' ? it.label() : it.label;
    text(ctx, label, x + (sel ? 6 + Math.sin(t * 0.2) * 2 : 0), yy, { size, color: it.disabled ? '#8a8494' : sel ? '#16121c' : '#fff', stroke: sel ? null : '#0a0a0c', sw: 6 });
    if (it.tag) text(ctx, it.tag, x + 330, yy - 4, { size: 12, color: '#ffd23a', align: 'right', sw: 4 });
  });
}

// ---------------------------------------------------------------- shared animated backdrop
export function drawBackdrop(ctx, g, dim = 0.55) {
  const t = g.uiTime;
  g.menuStage(ctx, t);
  ctx.fillStyle = `rgba(8,6,14,${dim})`; ctx.fillRect(0, 0, W, H);
  // sweeping diagonal stripes
  ctx.save(); ctx.globalAlpha = 0.08; ctx.fillStyle = '#fff';
  for (let i = -2; i < 14; i++) { const x = ((i * 90 + t * 0.6) % 1260) - 150; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 30, 0); ctx.lineTo(x - 130, H); ctx.lineTo(x - 160, H); ctx.fill(); }
  ctx.restore();
}
function drawHeader(ctx, title, sub) {
  panel(ctx, -20, 18, 520, 56, { fill: 'rgba(14,10,22,.9)', skew: 24 });
  text(ctx, title, 30, 58, { size: 32, italic: true });
  if (sub) text(ctx, sub, 40, 96, { size: 14, color: '#ffd23a', sw: 4 });
}
function drawFooter(ctx, parts) {
  let s = parts.join('    |    ');
  text(ctx, s, W / 2, H - 16, { size: 13, align: 'center', color: '#d8d2e6', sw: 4 });
}

// ================================================================= SCREENS
export const SCREENS = {};

// ---------------------------------------------------------------- TITLE
SCREENS.title = {
  enter(g) { g.audio.music('menu'); this.t = 0; },
  update(g, it) { this.t++; if (it.has('confirm') || it.has('pause')) { g.audio.unlock(); g.audio.sfx('select'); g.go('main'); } },
  draw(ctx, g) {
    drawBackdrop(ctx, g, 0.35);
    g.drawMenuFighters(ctx, 'versus');
    const t = this.t, bob = Math.sin(t * 0.05) * 4;
    titleText(ctx, 'DOUBLE-O-DILL', W / 2, 150 + bob, 92, '#9be84a', '#2f6b12', -0.03);
    titleText(ctx, 'FOOD FIGHT', W / 2, 250 + bob, 112, '#ffb43a', '#d8301b', -0.03);
    text(ctx, 'THE CONDIMENT-FUELED ARCADE FIGHTER', W / 2, 288, { size: 15, align: 'center', color: '#ffd23a', sw: 5 });
    if (((t / 30) | 0) % 2 === 0) text(ctx, 'PRESS START  (Enter / A button)', W / 2, 470, { size: 26, align: 'center' });
    text(ctx, 'Original parody fighter. Characters from the Double-O-Dill universe.', W / 2, H - 14, { size: 11, align: 'center', color: '#bdb6cc', sw: 3 });
  },
};

// ---------------------------------------------------------------- MAIN MENU
SCREENS.main = {
  enter(g) {
    g.audio.music('menu');
    const soon = 'COMING SOON';
    this.list = this.list || new List([
      { label: 'LOCAL VERSUS', desc: 'Two players, one screen. Keyboard or two controllers.', go: () => g.startFlow('versus') },
      { label: 'SINGLE PLAYER', desc: 'Fight the CPU. Four difficulty levels.', go: () => g.go('difficulty') },
      { label: 'TRAINING', desc: 'Practice combos against a dummy. Infinite meter, input display.', go: () => g.startFlow('training') },
      { label: 'ARCADE LADDER', desc: 'Planned: fight through the whole roster.', disabled: true, tag: soon },
      { label: 'STORY', desc: 'Planned: the Pickle vs Pepper saga.', disabled: true, tag: soon },
      { label: 'TOURNAMENT', desc: 'Planned: 8 player bracket.', disabled: true, tag: soon },
      { label: 'ONLINE', desc: 'Planned: rollback netplay. The simulation is built for it.', disabled: true, tag: soon },
      { label: 'SETTINGS', desc: 'Volume, voice lines, screen shake.', go: () => g.go('settings', { from: 'main' }) },
      { label: 'CONTROLS', desc: 'Remap keyboard and controller buttons.', go: () => g.go('controls', { from: 'main' }) },
    ]);
  },
  update(g, it) {
    this.list.handle(it);
    if (it.has('up') || it.has('down')) g.audio.sfx('tick');
    if (it.has('confirm')) { const c = this.list.cur(); if (c.go) { g.audio.sfx('select'); c.go(); } else g.audio.sfx('block'); }
    if (it.has('back')) g.go('title');
  },
  draw(ctx, g) {
    drawBackdrop(ctx, g, 0.5);
    g.drawMenuFighters(ctx, 'side');
    titleText(ctx, 'FOOD FIGHT', 250, 92, 64, '#ffb43a', '#d8301b', -0.04);
    drawList(ctx, this.list, 70, 146, 34, 24, g.uiTime);
    panel(ctx, 40, H - 98, 520, 52, {});
    ctx.font = `700 15px ${FONT}`;
    const d = this.list.cur().desc || '';
    wrap(ctx, d, 490).slice(0, 2).forEach((l, i) => text(ctx, l, 56, H - 76 + i * 18, { size: 15, sw: 4 }));
    drawFooter(ctx, ['Up/Down: move', 'Enter / A: select', 'Esc / B: back']);
    if (g.toast) text(ctx, g.toast.text, W - 20, 30, { size: 14, align: 'right', color: '#7fe3ff', sw: 4 });
  },
};

// ---------------------------------------------------------------- DIFFICULTY
SCREENS.difficulty = {
  enter(g) {
    const names = { easy: ['EASY', 'Slow reactions, forgiving. Good for learning.'], normal: ['NORMAL', 'A fair fight. Blocks and punishes sometimes.'], hard: ['HARD', 'Fast reactions, uses combos and anti-airs.'], nightmare: ['NIGHTMARE', 'Near-instant reactions and tight blocking.'] };
    this.list = new List(Object.keys(DIFFICULTIES).map(k => ({ label: names[k]?.[0] || k.toUpperCase(), desc: names[k]?.[1] || '', key: k })));
    this.list.i = Math.max(0, Object.keys(DIFFICULTIES).indexOf(g.settings.difficulty || 'normal'));
  },
  update(g, it) {
    this.list.handle(it);
    if (it.has('up') || it.has('down')) g.audio.sfx('tick');
    if (it.has('confirm')) { g.settings.difficulty = this.list.cur().key; saveSettings(g.settings); g.audio.sfx('select'); g.startFlow('single'); }
    if (it.has('back')) g.go('main');
  },
  draw(ctx, g) {
    drawBackdrop(ctx, g, 0.6);
    drawHeader(ctx, 'CHOOSE DIFFICULTY', 'Single Player');
    drawList(ctx, this.list, 120, 200, 60, 36, g.uiTime);
    panel(ctx, 520, 170, 380, 150, {});
    ctx.font = `700 18px ${FONT}`;
    wrap(ctx, this.list.cur().desc, 340).forEach((l, i) => text(ctx, l, 540, 214 + i * 26, { size: 18, sw: 4 }));
    drawFooter(ctx, ['Enter / A: select', 'Esc / B: back']);
  },
};

// ---------------------------------------------------------------- CHARACTER SELECT
SCREENS.charselect = {
  enter(g, args) {
    this.mode = args.mode; this.cursor = [0, 1]; this.locked = [false, false]; this.t = 0;
    this.picks = [null, null];
    if (args.mode !== 'versus') this.cursor = [0, 1];
    this.stepIdx = 0; // single-player/training: P1 picks, then opponent
    g.audio.music('menu');
  },
  slotsPerRow: 6,
  moveCursor(slot, intents) {
    let c = this.cursor[slot]; const n = ROSTER.length, cols = this.slotsPerRow;
    if (intents.has('left')) c = c % cols === 0 ? c + cols - 1 : c - 1;
    if (intents.has('right')) c = c % cols === cols - 1 ? c - cols + 1 : c + 1;
    if (intents.has('up')) c = (c - cols + n) % n;
    if (intents.has('down')) c = (c + cols) % n;
    if (c !== this.cursor[slot]) { this.cursor[slot] = c; return true; }
    return false;
  },
  update(g, it) {
    this.t++;
    if (this.mode === 'versus') {
      for (let s = 0; s < 2; s++) {
        const si = g.input.menuForSlot(s);
        if (!this.locked[s]) {
          if (this.moveCursor(s, si)) g.audio.sfx('tick');
          if (si.has('confirm')) this.tryLock(g, s);
        } else if (si.has('back')) { this.locked[s] = false; this.picks[s] = null; }
      }
      // allow single-keyboard users to drive both with generic menu intents on P1 side if no slot intent
      if (it.has('back') && !this.locked[0] && !this.locked[1]) g.go('main');
      if (this.locked[0] && this.locked[1]) { g.audio.sfx('select'); g.setFlow({ p1: this.picks[0], p2: this.picks[1] }); g.go('stageselect'); }
    } else {
      const s = this.stepIdx;
      if (this.moveCursor(s, it)) g.audio.sfx('tick');
      if (it.has('confirm')) this.tryLock(g, s);
      if (it.has('back')) { if (this.stepIdx === 1) { this.stepIdx = 0; this.locked[0] = false; this.picks[0] = null; } else g.go(this.mode === 'single' ? 'difficulty' : 'main'); }
      if (this.locked[0] && this.locked[1]) { g.setFlow({ p1: this.picks[0], p2: this.picks[1] }); g.go('stageselect'); }
    }
  },
  tryLock(g, s) {
    const e = ROSTER[this.cursor[s]];
    if (e.locked) { g.audio.sfx('block'); return; }
    this.locked[s] = true; this.picks[s] = e.id; g.audio.sfx('select');
    const def = getCharacter(e.id); g.audio.say(def.introLine, def.voice);
    if (this.mode !== 'versus' && s === 0) this.stepIdx = 1;
  },
  draw(ctx, g) {
    drawBackdrop(ctx, g, 0.7);
    drawHeader(ctx, 'SELECT YOUR FIGHTER', this.mode === 'versus' ? 'Local Versus' : this.mode === 'single' ? 'Single Player: ' + (g.settings.difficulty || 'normal').toUpperCase() : 'Training');
    // big previews
    for (let s = 0; s < 2; s++) {
      const e = ROSTER[this.cursor[s]], ent = rosterEntry(this.cursor[s]);
      const x = s === 0 ? 20 : W - 280, w = 260, y = 110, h = 250;
      const act = this.mode === 'versus' || this.stepIdx === s;
      panel(ctx, x, y, w, h, { border: ent.tint, fill: 'rgba(14,10,22,.85)' });
      const im = getImg(ent.portrait);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 6, y + 6, w - 12, h - 12); ctx.clip();
      if (im && im.complete && im.naturalWidth) {
        const sc = Math.min((w - 12) / im.naturalWidth, (h - 12) / im.naturalHeight) * 1.0;
        const iw = im.naturalWidth * sc, ih = im.naturalHeight * sc;
        ctx.globalAlpha = e.locked ? 0.35 : 1; if (e.locked) ctx.filter = 'grayscale(1) brightness(.6)';
        ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
      } else { text(ctx, '?', x + w / 2, y + h / 2 + 30, { size: 90, align: 'center', color: ent.tint }); }
      ctx.restore();
      text(ctx, s === 0 ? 'P1' : (this.mode === 'versus' ? 'P2' : this.mode === 'single' ? 'CPU' : 'DUMMY'), x + (s === 0 ? 14 : w - 14), y + 32, { size: 24, align: s === 0 ? 'left' : 'right', color: s === 0 ? '#5fd0ff' : '#ff6a5f' });
      text(ctx, ent.name.toUpperCase(), x + w / 2, y + h + 28, { size: 22, align: 'center', color: ent.tint });
      text(ctx, e.locked ? (e.canon === false ? 'PROPOSED FIGHTER - LOCKED' : 'LOCKED - COMING SOON') : ent.role, x + w / 2, y + h + 50, { size: 13, align: 'center', color: '#d8d2e6', sw: 4 });
      if (this.locked[s]) text(ctx, 'READY!', x + w / 2, y + h / 2 + 10, { size: 40, align: 'center', color: '#ffd23a', italic: true });
      if (!act && !this.locked[s]) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 6, y + 6, w - 12, h - 12); }
    }
    // grid
    const cols = this.slotsPerRow, cw = 70, ch = 70, gx = W / 2 - (cols * cw) / 2 - 0, gy = 130;
    ROSTER.forEach((r, i) => {
      const ent = rosterEntry(i), cx = gx + (i % cols) * (cw + 4) + 0, cy = gy + Math.floor(i / cols) * (ch + 6);
      void cx;
      const x = W / 2 - (cols * (cw + 4)) / 2 + (i % cols) * (cw + 4), y = cy;
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, cw, ch); ctx.fillStyle = '#16121c'; ctx.fill(); ctx.clip();
      const im = getImg(ent.portrait);
      if (im && im.complete && im.naturalWidth) { if (r.locked) ctx.filter = 'grayscale(1) brightness(.45)'; ctx.drawImage(im, x, y, cw, ch); ctx.filter = 'none'; }
      else { text(ctx, r.locked ? '?' : ent.name[0], x + cw / 2, y + 48, { size: 38, align: 'center', color: ent.tint, alpha: r.locked ? 0.5 : 1 }); }
      if (r.locked) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x, y, cw, ch); text(ctx, 'LOCKED', x + cw / 2, y + ch - 6, { size: 10, align: 'center', sw: 3, color: '#aaa' }); }
      ctx.restore();
      ctx.lineWidth = 3; ctx.strokeStyle = '#0a0a0c'; ctx.strokeRect(x, y, cw, ch);
      for (let s = 0; s < 2; s++) if (this.cursor[s] === i && (this.mode === 'versus' || this.stepIdx === s || this.locked[s])) {
        const pulse = this.locked[s] ? 1 : 0.6 + 0.4 * Math.sin(this.t * 0.3);
        ctx.lineWidth = 5; ctx.strokeStyle = s === 0 ? `rgba(95,208,255,${pulse})` : `rgba(255,106,95,${pulse})`; const o = s === 0 ? 2 : 6; ctx.strokeRect(x - o + 2, y - o + 2, cw + o * 2 - 4, ch + o * 2 - 4);
      }
    });
    if (this.mode === 'versus') drawFooter(ctx, ['P1: WASD + J confirm, K back', 'P2: Arrows + , confirm, . back', 'Controllers: D-pad + A']);
    else drawFooter(ctx, ['Arrows/WASD: move', 'Enter / A: choose', 'Esc / B: back']);
  },
};

// ---------------------------------------------------------------- STAGE SELECT
SCREENS.stageselect = {
  enter(g) {
    this.items = [...STAGES.map((s, i) => ({ stage: s, label: s.name })), { label: 'RANDOM', stage: null }];
    this.i = 0; g.audio.music('menu');
  },
  update(g, it) {
    const n = this.items.length;
    if (it.has('left') || it.has('up')) { this.i = (this.i + n - 1) % n; g.audio.sfx('tick'); }
    if (it.has('right') || it.has('down')) { this.i = (this.i + 1) % n; g.audio.sfx('tick'); }
    if (it.has('confirm')) {
      const it0 = this.items[this.i]; const st = it0.stage || STAGES[Math.floor(Math.random() * STAGES.length)];
      g.audio.sfx('select'); g.setFlow({ stage: st.id }); g.startMatchFromFlow();
    }
    if (it.has('back')) g.go('charselect', { mode: g.flow.mode });
  },
  draw(ctx, g) {
    drawBackdrop(ctx, g, 0.75);
    drawHeader(ctx, 'SELECT STAGE', '');
    this.items.forEach((s, i) => {
      const x = 90 + i * 270, y = 150, w = 250, h = 190, sel = i === this.i;
      panel(ctx, x, y, w, h, { border: sel ? '#ffd23a' : '#554a66', fill: sel ? 'rgba(255,210,58,.2)' : 'rgba(14,10,22,.8)' });
      ctx.save(); ctx.beginPath(); ctx.rect(x + 6, y + 6, w - 12, h - 12); ctx.clip();
      if (s.stage) g.drawStageThumb(ctx, s.stage.id, x + 6, y + 6, w - 12, h - 12); else { ctx.fillStyle = '#16121c'; ctx.fillRect(x + 6, y + 6, w - 12, h - 12); text(ctx, '?', x + w / 2, y + h / 2 + 34, { size: 100, align: 'center', color: '#ffd23a' }); }
      ctx.restore();
      text(ctx, s.stage ? s.stage.name : 'RANDOM', x + w / 2, y + h + 30, { size: s.stage ? 18 : 22, align: 'center', color: sel ? '#ffd23a' : '#fff' });
    });
    const cur = this.items[this.i];
    if (cur.stage) { ctx.font = `700 15px ${FONT}`; wrap(ctx, cur.stage.blurb, 700).forEach((l, i) => text(ctx, l, W / 2, 420 + i * 22, { size: 15, align: 'center', sw: 4 })); }
    drawFooter(ctx, ['Left/Right: choose', 'Enter / A: fight', 'Esc / B: back']);
  },
};

// ---------------------------------------------------------------- PAUSE
SCREENS.pause = {
  enter(g) {
    const items = [{ label: 'RESUME', go: () => g.resume() }, { label: 'MOVE LIST', go: () => g.go('movelist', { from: 'pause' }) }];
    if (g.flow.mode === 'training') {
      items.push({ label: () => 'DUMMY: ' + g.dummyLabel(), go: () => g.cycleDummy(), stay: true });
      items.push({ label: () => 'INFINITE METER: ' + (g.match.trainingOpts.infiniteMeter ? 'ON' : 'OFF'), go: () => { g.match.trainingOpts.infiniteMeter = !g.match.trainingOpts.infiniteMeter; }, stay: true });
      items.push({ label: () => 'AUTO REFILL HEALTH: ' + (g.match.trainingOpts.refill ? 'ON' : 'OFF'), go: () => { g.match.trainingOpts.refill = !g.match.trainingOpts.refill; }, stay: true });
      items.push({ label: 'RESET POSITIONS', go: () => g.resetTraining() });
    }
    items.push({ label: 'RESTART MATCH', go: () => g.restartMatch() });
    items.push({ label: 'SETTINGS', go: () => g.go('settings', { from: 'pause' }) });
    items.push({ label: 'CONTROLS', go: () => g.go('controls', { from: 'pause' }) });
    items.push({ label: 'QUIT TO MENU', go: () => g.quitToMenu() });
    this.list = new List(items);
  },
  update(g, it) {
    this.list.handle(it);
    if (it.has('up') || it.has('down')) g.audio.sfx('tick');
    if (it.has('confirm')) { g.audio.sfx('select'); this.list.cur().go(); }
    if (it.has('back') || it.has('pause')) g.resume();
  },
  draw(ctx, g) {
    g.drawGameFrame(ctx);
    ctx.fillStyle = 'rgba(8,6,14,.7)'; ctx.fillRect(0, 0, W, H);
    titleText(ctx, 'PAUSED', W / 2, 90, 60, '#fff', '#ffd23a', -0.03);
    drawList(ctx, this.list, W / 2 - 150, 142, 34, 21, g.uiTime);
    drawFooter(ctx, ['Esc / P / Start: resume']);
  },
};

// ---------------------------------------------------------------- MOVE LIST
SCREENS.movelist = {
  enter(g, args) { this.from = args.from; this.side = 0; },
  update(g, it) {
    if (it.has('left') || it.has('right')) { this.side = 1 - this.side; g.audio.sfx('tick'); }
    if (it.has('back') || it.has('confirm') || it.has('pause')) g.go(this.from === 'pause' ? 'pause' : 'main', { keep: true });
  },
  draw(ctx, g) {
    if (g.match) g.drawGameFrame(ctx); else drawBackdrop(ctx, g, 0.6);
    ctx.fillStyle = 'rgba(8,6,14,.85)'; ctx.fillRect(0, 0, W, H);
    const id = g.match ? g.match.fighters[this.side].charId : 'dillin', def = getCharacter(id);
    titleText(ctx, def.name.toUpperCase() + ' - MOVE LIST', W / 2, 70, 38, '#fff', def.tint, -0.02);
    text(ctx, 'P' + (this.side + 1) + '  (left/right switches fighter)', W / 2, 98, { size: 13, align: 'center', color: '#ffd23a', sw: 4 });
    def.moveList.forEach((m, i) => {
      const y = 132 + i * 38;
      panel(ctx, 80, y - 22, 800, 32, { fill: i % 2 ? 'rgba(30,24,44,.9)' : 'rgba(20,16,32,.9)', border: '#3b3150' });
      text(ctx, m.name, 96, y, { size: 17, color: m.name === m.name.toUpperCase() ? '#ffd23a' : '#fff', sw: 4 });
      text(ctx, m.input, 380, y, { size: 15, color: '#7fe3ff', sw: 4 });
      text(ctx, m.note, 620, y, { size: 12, color: '#d8d2e6', sw: 3 });
    });
    text(ctx, 'Directions are relative: Forward is toward the opponent. Light+Heavy together = throw (beats block).', W / 2, 500, { size: 12, align: 'center', color: '#bdb6cc', sw: 3 });
    drawFooter(ctx, ['Esc / B: back']);
  },
};

// ---------------------------------------------------------------- RESULTS
SCREENS.results = {
  enter(g, args) { this.t = 0; this.res = args.result; this.list = new List([{ label: 'REMATCH', go: () => g.restartMatch() }, { label: 'CHARACTER SELECT', go: () => g.startFlow(g.flow.mode) }, { label: 'MAIN MENU', go: () => g.quitToMenu() }]); g.audio.music('menu'); },
  update(g, it) { this.t++; this.list.handle(it); if (it.has('up') || it.has('down')) g.audio.sfx('tick'); if (this.t > 20 && it.has('confirm')) { g.audio.sfx('select'); this.list.cur().go(); } },
  draw(ctx, g) {
    drawBackdrop(ctx, g, 0.78);
    const r = this.res, wdef = getCharacter(r.winnerChar);
    titleText(ctx, r.draw ? 'DRAW' : (r.winnerLabel + ' WINS!'), W / 2, 90, 66, '#fff', wdef.tint, -0.03);
    if (r.finisher) text(ctx, r.finisher, W / 2, 124, { size: 18, align: 'center', color: '#ffd23a', italic: true });
    const im = getImg(wdef.portrait); const x = 70, y = 150, w = 250, h = 250;
    panel(ctx, x, y, w, h, { border: wdef.tint });
    if (im && im.complete && im.naturalWidth) { const sc = Math.min((w - 12) / im.naturalWidth, (h - 12) / im.naturalHeight); ctx.drawImage(im, x + (w - im.naturalWidth * sc) / 2, y + (h - im.naturalHeight * sc) / 2, im.naturalWidth * sc, im.naturalHeight * sc); }
    text(ctx, r.quote, x + w / 2, y + h + 30, { size: 14, align: 'center', color: '#ffd23a', italic: true, sw: 4 });
    // stats
    panel(ctx, 360, 150, 530, 190, {});
    const rows = [['', 'P1 ' + r.names[0], 'P2 ' + r.names[1]], ['Rounds won', r.wins[0], r.wins[1]], ['Damage dealt', r.stats[0].dmg | 0, r.stats[1].dmg | 0], ['Best combo', r.stats[0].maxCombo, r.stats[1].maxCombo], ['Supers used', r.stats[0].supers, r.stats[1].supers], ['Throws landed', r.stats[0].throws, r.stats[1].throws]];
    rows.forEach((row, i) => { const yy = 182 + i * 28; text(ctx, String(row[0]), 380, yy, { size: 15, color: '#d8d2e6', sw: 4 }); text(ctx, String(row[1]), 650, yy, { size: i === 0 ? 13 : 18, align: 'center', color: '#5fd0ff', sw: 4 }); text(ctx, String(row[2]), 810, yy, { size: i === 0 ? 13 : 18, align: 'center', color: '#ff8a7f', sw: 4 }); });
    drawList(ctx, this.list, 380, 400, 38, 24, g.uiTime);
  },
};

// ---------------------------------------------------------------- SETTINGS
SCREENS.settings = {
  enter(g, args) {
    this.from = args.from; const s = g.settings;
    const pct = (k) => ({ label: () => `${k.toUpperCase()} VOLUME   <  ${Math.round(s[k] * 100)}%  >`, adj: (d) => { s[k] = Math.max(0, Math.min(1, Math.round((s[k] + d * 0.1) * 10) / 10)); g.audio.applyVolumes(); } });
    const tog = (k, name) => ({ label: () => `${name}   <  ${s[k] ? 'ON' : 'OFF'}  >`, adj: () => { s[k] = !s[k]; if (k === 'voice' && !s[k]) g.audio.stopVoice?.(); } });
    this.list = new List([pct('master'), pct('music'), pct('sfx'), tog('voice', 'VOICE LINES'), tog('shake', 'SCREEN SHAKE'), tog('showFps', 'SHOW FPS'), { label: 'BACK', adj: null, back: true }]);
  },
  update(g, it) {
    this.list.handle(it);
    const c = this.list.cur();
    if (it.has('up') || it.has('down')) g.audio.sfx('tick');
    if (c.adj && (it.has('left') || it.has('right'))) { c.adj(it.has('left') ? -1 : 1); g.audio.sfx('tick'); saveSettings(g.settings); }
    if (c.adj && it.has('confirm')) { c.adj(1); saveSettings(g.settings); }
    if ((c.back && it.has('confirm')) || it.has('back')) { saveSettings(g.settings); g.go(this.from === 'pause' ? 'pause' : 'main', { keep: true }); }
  },
  draw(ctx, g) {
    if (this.from === 'pause' && g.match) { g.drawGameFrame(ctx); ctx.fillStyle = 'rgba(8,6,14,.85)'; ctx.fillRect(0, 0, W, H); } else drawBackdrop(ctx, g, 0.7);
    drawHeader(ctx, 'SETTINGS', 'Saved automatically');
    drawList(ctx, this.list, 120, 190, 54, 26, g.uiTime);
    drawFooter(ctx, ['Left/Right: adjust', 'Esc / B: back']);
  },
};

// ---------------------------------------------------------------- CONTROLS
SCREENS.controls = {
  enter(g, args) {
    this.from = args.from; this.tab = 0; this.row = 0; this.waiting = false; this.tabs = [['kbA', 'PLAYER 1 KEYBOARD'], ['kbB', 'PLAYER 2 KEYBOARD'], ['pad', 'CONTROLLER (both pads)']];
  },
  update(g, it) {
    const inp = g.input;
    if (this.waiting) { inp.pollCapture(); if (it.has('back') && this.tab !== 2) { inp.cancelCapture(); this.waiting = false; } return; }
    if (it.has('left')) { this.tab = (this.tab + 2) % 3; g.audio.sfx('tick'); }
    if (it.has('right')) { this.tab = (this.tab + 1) % 3; g.audio.sfx('tick'); }
    const n = ACTIONS.length + 2;
    if (it.has('up')) { this.row = (this.row + n - 1) % n; g.audio.sfx('tick'); }
    if (it.has('down')) { this.row = (this.row + 1) % n; g.audio.sfx('tick'); }
    if (it.has('confirm')) {
      if (this.row < ACTIONS.length) {
        const dev = this.tabs[this.tab][0], act = ACTIONS[this.row]; this.waiting = true;
        const done = (code) => { this.waiting = false; if (dev === 'pad') inp.bindings.pad[act][0] = code; else inp.rebind(dev, act, code); inp.save(); g.audio.sfx('select'); };
        if (dev === 'pad') inp.captureButton(done); else inp.captureKey(done);
      } else if (this.row === ACTIONS.length) { inp.resetBindings(); g.audio.sfx('select'); } else { g.go(this.from === 'pause' ? 'pause' : 'main', { keep: true }); }
    }
    if (it.has('back')) g.go(this.from === 'pause' ? 'pause' : 'main', { keep: true });
  },
  draw(ctx, g) {
    if (this.from === 'pause' && g.match) { g.drawGameFrame(ctx); ctx.fillStyle = 'rgba(8,6,14,.88)'; ctx.fillRect(0, 0, W, H); } else drawBackdrop(ctx, g, 0.75);
    drawHeader(ctx, 'CONTROLS', 'Left/Right: change device    Enter: rebind selected action');
    const [dev, name] = this.tabs[this.tab];
    text(ctx, '<  ' + name + '  >', W / 2, 130, { size: 24, align: 'center', color: '#ffd23a' });
    const pads = g.input.padCount();
    if (dev === 'pad') text(ctx, pads ? `${pads} controller${pads > 1 ? 's' : ''} detected. Pad 1 drives P1, pad 2 drives P2. Stick and D-pad always move.` : 'No controller detected. Connect one and press any button.', W / 2, 152, { size: 12, align: 'center', color: '#7fe3ff', sw: 3 });
    ACTIONS.forEach((a, i) => {
      const y = 186 + i * 31, sel = this.row === i;
      if (sel) panel(ctx, 250, y - 22, 460, 28, { fill: 'rgba(255,210,58,.95)', border: '#fff', skew: 10 });
      text(ctx, ACTION_LABELS[a], 270, y, { size: 17, color: sel ? '#16121c' : '#fff', stroke: sel ? null : '#0a0a0c', sw: 4 });
      const b = g.input.bindings[dev][a], val = this.waiting && sel ? 'PRESS ' + (dev === 'pad' ? 'A BUTTON...' : 'A KEY...') : (dev === 'pad' ? b.map(padLabel).join(' / ') : b.map(keyLabel).join(' / '));
      text(ctx, val, 690, y, { size: 16, align: 'right', color: sel ? '#16121c' : '#7fe3ff', stroke: sel ? null : '#0a0a0c', sw: 4 });
    });
    const yR = 186 + ACTIONS.length * 31;
    [['RESET ALL TO DEFAULT', ACTIONS.length], ['BACK', ACTIONS.length + 1]].forEach(([l, idx], k) => {
      const y = yR + k * 31, sel = this.row === idx;
      if (sel) panel(ctx, 250, y - 22, 460, 28, { fill: 'rgba(255,210,58,.95)', border: '#fff', skew: 10 });
      text(ctx, l, 270, y, { size: 17, color: sel ? '#16121c' : '#fff', stroke: sel ? null : '#0a0a0c', sw: 4 });
    });
    drawFooter(ctx, ['Up/Down: select', 'Enter: rebind', 'Esc / B: back']);
  },
};

export { DEFAULT_BINDINGS };

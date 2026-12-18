/* Game shell: fixed 60 Hz simulation loop, screen state machine, mode wiring (versus / single /
   training), AI and dummy control, event pumping to audio + FX + HUD.
   The simulation (sim/*) never touches the DOM, canvas, audio or devices.                     */
import './data/roster.js';
import { createMatch, stepMatch, drainEvents, comboFor, createFighter } from './sim/match.js';
import { getCharacter } from './sim/registry.js';
import { BTN, PHASE } from './sim/constants.js';
import { createAI } from './sim/ai.js';
import { InputManager } from './input/input.js';
import { AudioSystem, loadSettings } from './audio/audio.js';
import { Renderer } from './render/renderer.js';
import { Fx } from './render/fx.js';
import { Hud } from './render/hud.js';
import { getStage, VIEW_W, VIEW_H, GROUND_Y } from './render/stages.js';
import { drawFighter } from './render/rig.js';
import { SCREENS } from './ui/ui.js';
import { stageById } from './data/stages.js';

const STEP = 1000 / 60;
const DUMMIES = [['stand', 'STAND'], ['crouch', 'CROUCH'], ['jump', 'JUMP'], ['block', 'BLOCK ALL'], ['cpu', 'CPU (NORMAL)']];

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.settings = loadSettings();
    this.audio = new AudioSystem(this.settings);
    this.input = new InputManager();
    this.renderer = new Renderer(this.canvas);
    this.fx = new Fx(); this.hud = new Hud();
    this.flow = { mode: 'versus', p1: 'dillin', p2: 'habanero', stage: 'pickle_facility' };
    this.match = null; this.ai = null; this.screen = null; this.screenName = '';
    this.uiTime = 0; this.toast = null; this.dummyIdx = 0; this.paused = false;
    this.acc = 0; this.last = performance.now(); this.fpsFrames = 0; this.fpsT = 0; this.fpsText = '';
    this.training = null; this.inputHistory = []; this.lastP1 = 0; this.resultShown = false;
    this.stageCache = {}; this.thumbCache = {};
    this.decor = null;
    this.input.onPad = (t) => { this.toast = { text: t, life: 180 }; };
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
    this.go('title');
    requestAnimationFrame((t) => this.frame(t));
  }

  get shake() { return this.settings.shake; }
  get showFps() { return this.settings.showFps; }
  dummyLabel() { return DUMMIES[this.dummyIdx][1]; }
  cycleDummy() { this.dummyIdx = (this.dummyIdx + 1) % DUMMIES.length; if (DUMMIES[this.dummyIdx][0] === 'cpu') this.ai = createAI({ difficulty: 'normal', seed: 7 }); }

  // ------------------------------------------------------------ screens + flow
  go(name, args = {}) {
    const s = SCREENS[name];
    this.screen = s; this.screenName = name;
    if (!(args.keep && s.list)) s.enter(this, args); else if (s.enter && name === 'pause') s.enter(this, args);
    if (name === 'main' || name === 'title') { this.match = null; }
  }
  setFlow(o) { Object.assign(this.flow, o); }
  startFlow(mode) { this.flow.mode = mode; this.input.singlePlayer = mode !== 'versus'; this.go('charselect', { mode }); }
  startMatchFromFlow() {
    const f = this.flow;
    this.input.singlePlayer = f.mode !== 'versus';
    this.match = createMatch({ p1: f.p1, p2: f.p2, stage: f.stage, seed: (Math.random() * 0x7fffffff) | 0, training: f.mode === 'training' });
    this.ai = null;
    if (f.mode === 'single') { this.ai = createAI({ difficulty: this.settings.difficulty || 'normal', seed: (Math.random() * 1e6) | 0 }); this.match.fighters[1].autoFinish = true; }
    if (f.mode === 'training') { this.dummyIdx = 0; this.ai = null; }
    this.fx.reset(); this.hud.reset(); this.renderer.snapCamera(this.match);
    this.training = f.mode === 'training' ? { lastDamage: 0, bestCombo: 0, comboDmg: 0 } : null;
    this.inputHistory = []; this.paused = false; this.resultShown = false;
    this.audio.music(stageById(f.stage).music);
    this.screen = null; this.screenName = 'game';
  }
  restartMatch() { this.startMatchFromFlow(); }
  resume() { this.paused = false; this.screen = null; this.screenName = 'game'; }
  quitToMenu() { this.match = null; this.paused = false; this.go('main'); }
  resetTraining() {
    const m = this.match; const [a, b] = m.fighters;
    for (const [f, x, fa] of [[a, -170, 1], [b, 170, -1]]) { const n = createFighter(f.slot, f.charId, x, fa); Object.assign(f, n); f.meter = 100; }
    m.projectiles = []; this.resume();
  }

  // ------------------------------------------------------------ decor for menus
  menuStage(ctx, t) { const st = getStage('pickle_facility'); st.draw(ctx, 0, t); st.drawFloor(ctx, 0); }
  drawMenuFighters(ctx, kind) {
    if (!this.decor) this.decor = [createFighter(0, 'dillin', -150, 1), createFighter(1, 'habanero', 150, -1)];
    const t = this.uiTime;
    ctx.save();
    if (kind === 'side') { ctx.translate(760, GROUND_Y + 10); ctx.scale(1.25, 1.25); this.decor[0].x = -90; this.decor[1].x = 90; } else { ctx.translate(VIEW_W / 2, GROUND_Y + 40); ctx.scale(1.15, 1.15); this.decor[0].x = -230; this.decor[1].x = 230; }
    for (const f of this.decor) { f.y = 0; f.state = 'idle'; f.move = null; drawFighter(ctx, f, getCharacter(f.charId), t); }
    ctx.restore();
  }
  drawStageThumb(ctx, id, x, y, w, h) {
    if (!this.thumbCache[id]) {
      const c = document.createElement('canvas'); c.width = VIEW_W; c.height = VIEW_H; const cc = c.getContext('2d'); const st = getStage(id); st.draw(cc, 0, 30); st.drawFloor(cc, 0); this.thumbCache[id] = c;
    }
    ctx.drawImage(this.thumbCache[id], 0, 0, VIEW_W, VIEW_H, x, y, w, h);
  }
  drawGameFrame(ctx) { if (this.match) this.renderer.render(this.match, this); }

  // ------------------------------------------------------------ simulation wiring
  maskToText(mask) {
    const d = (mask & BTN.UP ? 'U' : '') + (mask & BTN.DOWN ? 'D' : '') + (mask & BTN.LEFT ? 'L' : '') + (mask & BTN.RIGHT ? 'R' : '');
    const b = [[BTN.LIGHT, 'LT'], [BTN.HEAVY, 'HV'], [BTN.SPECIAL, 'SP'], [BTN.BLOCK, 'BL'], [BTN.SUPER, 'SU'], [BTN.THROW, 'TH']].filter(([bit]) => mask & bit).map(x => x[1]).join('+');
    return (d + (d && b ? ' + ' : '') + b) || '';
  }
  dummyInput(m) {
    const k = DUMMIES[this.dummyIdx][0];
    if (k === 'crouch') return BTN.DOWN;
    if (k === 'block') return BTN.BLOCK | (m.fighters[1].x > m.fighters[0].x ? BTN.RIGHT * 0 : 0);
    if (k === 'jump') return m.frame % 100 < 3 ? BTN.UP : 0;
    if (k === 'cpu') { if (!this.ai) this.ai = createAI({ difficulty: 'normal', seed: 7 }); return this.ai.think(m, 1); }
    return 0;
  }
  simStep() {
    const m = this.match; const inp = this.input;
    const p1 = inp.read(0);
    let p2;
    if (this.flow.mode === 'single') p2 = this.ai.think(m, 1);
    else if (this.flow.mode === 'training') p2 = this.dummyInput(m);
    else p2 = inp.read(1);
    // AI drives P1 too in a demo? (not used)
    stepMatch(m, [p1, p2]);
    const ev = drainEvents(m);
    this.fx.handle(ev, m); this.fx.update(m); this.audio.handleEvents(ev, m);
    this.onEvents(ev, m);
    if (this.training) this.trackTraining(m, p1);
    this.hud.update(m);
  }
  trackTraining(m, p1) {
    const t = this.training; const c = comboFor(m, 0);
    if (c) { t.bestCombo = Math.max(t.bestCombo, c.hits); t.comboDmg = c.dmg; }
    const last = m.lastCombo[0]; if (last) { t.lastDamage = last.dmg; t.comboDmg = last.dmg; t.bestCombo = Math.max(t.bestCombo, last.hits); }
    if (p1 !== this.lastP1) { const s = this.maskToText(p1); if (s) { this.inputHistory.push(s); if (this.inputHistory.length > 12) this.inputHistory.shift(); } this.lastP1 = p1; }
    t.dummyLabel = this.dummyLabel(); t.inputHistory = this.inputHistory;
  }
  onEvents(ev, m) {
    for (const e of ev) {
      switch (e.type) {
        case 'round': {
          const finalRound = m.fighters[0].wins === m.rounds - 1 && m.fighters[1].wins === m.rounds - 1;
          this.hud.setAnnounce(finalRound ? 'FINAL ROUND' : `ROUND ${e.round}`, null, '#ffd23a', 70);
          if (e.round === 1 && !m.training) { const d = getCharacter(m.fighters[0].charId); this.audio.say(d.introLine, d.voice); }
          break;
        }
        case 'fight': this.hud.setAnnounce('FIGHT!', null, '#ff5a3c', 50); break;
        case 'ko': this.hud.setAnnounce('K.O.!', null, '#ff3b30', 110); break;
        case 'timeover': this.hud.setAnnounce('TIME!', null, '#ffd23a', 90); break;
        case 'roundover': if (e.winner == null || e.winner < 0) this.hud.setAnnounce('DRAW', null, '#fff', 80); break;
        case 'finishhim': this.audio.sfx('finish'); break;
        case 'finisher': break;
        case 'matchend': if (e.winner != null && e.winner >= 0) { const d = getCharacter(m.fighters[e.winner].charId); if (!e.finished) this.audio.say(pick(d.victoryLines), d.voice); } break;
        default: break;
      }
    }
  }
  checkResults() {
    const m = this.match; if (!m || this.resultShown || m.phase !== PHASE.MATCH_END || m.phaseFrame < 200) return;
    this.resultShown = true;
    const w = m.winner, draw = w == null || w < 0, f = draw ? m.fighters[0] : m.fighters[w], d = getCharacter(f.charId);
    const label = draw ? '' : (this.flow.mode === 'single' ? (w === 0 ? 'PLAYER 1' : 'CPU') : 'PLAYER ' + (w + 1));
    this.go('results', { result: { draw, winnerChar: f.charId, winnerLabel: label, quote: draw ? '' : '"' + pick(d.victoryLines) + '"', finisher: m.finisher ? m.finisher.id === 'pickle_jar' ? "YOU'VE BEEN PICKLED" : m.finisher.id === 'salsa_supreme' ? 'SALSA SUPREME' : '' : '', stats: m.stats, wins: [m.fighters[0].wins, m.fighters[1].wins], names: [getCharacter(m.fighters[0].charId).short, getCharacter(m.fighters[1].charId).short] } });
  }

  // ------------------------------------------------------------ main loop
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(100, now - this.last); this.last = now;
    this.fpsFrames++; this.fpsT += dt; if (this.fpsT >= 500) { this.fpsText = Math.round((this.fpsFrames * 1000) / this.fpsT) + ' fps'; this.fpsFrames = 0; this.fpsT = 0; }
    this.uiTime++;
    if (this.toast && --this.toast.life <= 0) this.toast = null;
    const intents = this.input.menu();
    const ctx = this.renderer.ctx;
    this.renderer.begin();
    if (this.screen) {
      this.screen.update(this, intents);
      if (this.screen) { ctx.save(); this.screen.draw(ctx, this); ctx.restore(); }
      if (this.toast && this.screenName !== 'main') { ctx.save(); ctx.font = '900 14px "Arial Black", sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(this.toast.text, VIEW_W - 16, 24); ctx.fillStyle = '#7fe3ff'; ctx.fillText(this.toast.text, VIEW_W - 16, 24); ctx.restore(); }
      return;
    }
    // in game
    if (intents.has('pause') || intents.has('back')) { this.paused = true; this.audio.sfx('select'); this.go('pause'); return; }
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < 5) { this.simStep(); this.acc -= STEP; steps++; }
    if (steps === 5) this.acc = 0;
    this.renderer.render(this.match, this);
    if (this.toast) { ctx.save(); ctx.font = '900 14px "Arial Black", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#7fe3ff'; ctx.fillText(this.toast.text, VIEW_W - 16, VIEW_H - 14); ctx.restore(); }
    this.checkResults();
  }
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// touch overlay (optional): shows only on touch devices
function setupTouch(game) {
  const root = document.getElementById('touch'); if (!root) return;
  if (!('ontouchstart' in window) && !matchMedia('(pointer: coarse)').matches) return;
  root.style.display = 'block';
  root.querySelectorAll('[data-bit]').forEach((el) => {
    const bit = BTN[el.dataset.bit];
    const on = (e) => { e.preventDefault(); game.input.setTouch(bit, true); game.audio.unlock(); };
    const off = (e) => { e.preventDefault(); game.input.setTouch(bit, false); };
    el.addEventListener('touchstart', on, { passive: false }); el.addEventListener('touchend', off, { passive: false }); el.addEventListener('touchcancel', off, { passive: false });
  });
}
window.addEventListener('DOMContentLoaded', () => { const g = new Game(); window.__game = g; setupTouch(g); });

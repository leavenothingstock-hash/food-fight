/* Renderer: owns the canvas, camera, draw order and presentation. Reads simulation state; never
   writes to it. Logical resolution is 960x540, scaled to fit any window (letterboxed).        */
import { getStage, VIEW_W, VIEW_H, GROUND_Y } from './stages.js';
import { drawFighter } from './rig.js';
import { getCharacter } from '../sim/registry.js';
import { PHASE, ARENA } from '../sim/constants.js';
import { FINISHERS, drawBanner } from './finishers.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FONT = '"Arial Black", Impact, sans-serif';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.camX = 0; this.zoom = 1; this.camY = 0; this.scale = 1; this.time = 0;
    this.fired = new Set(); this.cueIdx = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    const scale = Math.min(w / VIEW_W, h / VIEW_H);
    const cw = Math.floor(VIEW_W * scale), ch = Math.floor(VIEW_H * scale);
    this.canvas.style.width = cw + 'px'; this.canvas.style.height = ch + 'px';
    this.canvas.width = Math.floor(cw * dpr); this.canvas.height = Math.floor(ch * dpr);
    this.scale = (cw * dpr) / VIEW_W;
  }

  snapCamera(m) {
    const [a, b] = m.fighters; this.camX = clamp((a.x + b.x) / 2, -140, 140); this.zoom = 1; this.camY = 0;
  }

  begin() {
    const c = this.ctx; c.setTransform(this.scale, 0, 0, this.scale, 0, 0); c.imageSmoothingQuality = 'high';
  }

  // ----------------------------------------------------------------- camera
  updateCamera(m, fx) {
    const [a, b] = m.fighters;
    let tx = clamp((a.x + b.x) / 2, -140, 140), tz = 1 + clamp((380 - Math.abs(a.x - b.x)) / 1800, 0, 0.1), ty = 0;
    const hiY = Math.min(a.y, b.y); if (hiY < -80) ty = Math.min(40, -hiY * 0.15);
    let k = 0.14;
    if (fx.superT > 0 && fx.superInfo) { const f = m.fighters[fx.superInfo.slot]; tx = clamp(f.x, -180, 180); tz = 1.22; k = 0.2; }
    if (m.phase === PHASE.KO && m.phaseFrame < 80) { const l = m.fighters.find(f => f.state === 'ko'); if (l) { tx = clamp((l.x + tx) / 2, -180, 180); tz = 1.1; } }
    if (m.phase === PHASE.FINISH) { tz = 1.12; }
    if (m.phase === PHASE.FINISHER) {
      const L = m.fighters[1 - m.finisher.by], W = m.fighters[m.finisher.by];
      tx = (L.x + W.x) / 2 + (m.finisher.id === 'salsa_supreme' ? Math.sign(L.x - W.x) * 120 : 0); tz = 1.0; ty = 0; k = 0.08; tx = clamp(tx, -140, 140);
      
    }
    this.camX += (tx - this.camX) * k; this.zoom += (tz - this.zoom) * k; this.camY += (ty - this.camY) * k;
  }

  // ----------------------------------------------------------------- drawing
  drawShadow(ctx, f) {
    const air = Math.min(1, -f.y / 260);
    ctx.save(); ctx.fillStyle = `rgba(0,0,0,${0.35 * (1 - air * 0.6)})`; ctx.beginPath(); ctx.ellipse(f.x, 2, 50 * (1 - air * 0.4), 10 * (1 - air * 0.4), 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  fighterPass(ctx, m, fx) {
    const order = [0, 1];
    const [a, b] = m.fighters;
    if ((b.state === 'attack' && a.state !== 'attack') || (a.state === 'hitstun' && b.state === 'attack') || a.state === 'down' || a.state === 'ko') order.reverse();
    for (const i of order) {
      const f = m.fighters[i], def = getCharacter(f.charId);
      this.drawShadow(ctx, f);
      const flash = fx.hitFlash[i] > 0 && f.state !== 'down';
      if (flash) ctx.filter = 'brightness(1.9) saturate(.6)';
      drawFighter(ctx, f, def, this.time);
      if (flash) ctx.filter = 'none';
      if (f.state === 'dizzy' || (f.state === 'ko' && f.y === 0)) this.drawStars(ctx, f);
    }
  }
  drawStars(ctx, f) {
    ctx.save(); ctx.translate(f.x, f.y - (f.state === 'ko' ? 50 : 150));
    for (let i = 0; i < 4; i++) { const a = this.time * 0.1 + i * 1.57; ctx.fillStyle = '#ffe14d'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Math.cos(a) * 36, Math.sin(a) * 9, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  render(m, game) {
    const ctx = this.ctx, { fx, hud } = game;
    this.time++;
    this.begin();
    this.updateCamera(m, fx);
    const stage = getStage(m.stage); this.banner = null;
    // screen shake
    const sh = game.shake === false ? 0 : fx.shake;
    const ox = sh ? (Math.random() - 0.5) * sh * 1.6 : 0, oy = sh ? (Math.random() - 0.5) * sh * 1.6 : 0;
    ctx.save();
    ctx.translate(VIEW_W / 2 + ox, VIEW_H * 0.62 + oy); ctx.scale(this.zoom, this.zoom); ctx.translate(-VIEW_W / 2, -VIEW_H * 0.62 + this.camY);
    stage.draw(ctx, this.camX, this.time);
    stage.drawFloor(ctx, this.camX);
    // super: dim the background around the attacker
    const sup = fx.superT > 0 && fx.superInfo;
    if (sup) this.drawSuperBackdrop(ctx, m, fx);
    // world space
    ctx.save();
    ctx.translate(VIEW_W / 2 - this.camX, GROUND_Y);
    if (m.phase === PHASE.FINISHER) this.finisherPass(ctx, m, game);
    else {
      this.fighterPass(ctx, m, fx);
      fx.drawProjectiles(ctx, m, this.time);
    }
    fx.draw(ctx);
    ctx.restore();
    stage.drawFront(ctx, this.camX, this.time);
    ctx.restore();
    if (this.banner) { drawBanner(ctx, this.banner); }
    // full screen effects
    if (fx.flash > 0) { ctx.save(); ctx.globalAlpha = Math.min(1, fx.flash); ctx.fillStyle = fx.flashColor; ctx.fillRect(0, 0, VIEW_W, VIEW_H); ctx.restore(); }
    if (sup) this.drawSuperBanner(ctx, m, fx);
    if (m.phase !== PHASE.FINISHER) hud.draw(ctx, m, game);
    else this.finisherLetterbox(ctx);
    if (m.phase === PHASE.FINISH) this.drawFinishHim(ctx, m, game);
    if (game.training) this.drawTrainingOverlay(ctx, m, game);
    if (game.showFps) { ctx.fillStyle = '#fff'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(game.fpsText || '', 8, VIEW_H - 8); }
  }

  drawSuperBackdrop(ctx, m, fx) {
    const f = m.fighters[fx.superInfo.slot], c = getCharacter(f.charId);
    const t = fx.superInfo.t, a = Math.min(1, t / 6) * Math.min(1, (78 - t) / 10 + 0.2);
    ctx.save(); ctx.globalAlpha = 0.72 * a; ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.globalAlpha = 0.9 * a; ctx.translate(VIEW_W / 2 + (f.x - this.camX), GROUND_Y - 100);
    ctx.strokeStyle = c.tint; ctx.lineWidth = 3;
    for (let i = 0; i < 46; i++) { const ang = (i / 46) * Math.PI * 2 + t * 0.01, r0 = 140 + (i % 5) * 30, r1 = r0 + 400; ctx.beginPath(); ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0); ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1); ctx.stroke(); }
    ctx.restore();
  }
  drawSuperBanner(ctx, m, fx) {
    const info = fx.superInfo, t = info.t, c = getCharacter(info.charId), left = info.slot === 0;
    if (t > 60) return;
    const k = Math.min(1, t / 8), out = t > 50 ? (60 - t) / 10 : 1;
    ctx.save(); ctx.globalAlpha = out; ctx.translate((left ? -1 : 1) * (1 - k) * 700, 0);
    const y = 150, hgt = 78;
    ctx.fillStyle = c.tint; ctx.beginPath(); ctx.moveTo(-20, y); ctx.lineTo(VIEW_W + 20, y - 24); ctx.lineTo(VIEW_W + 20, y - 24 + hgt); ctx.lineTo(-20, y + hgt + 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.moveTo(-20, y + 8); ctx.lineTo(VIEW_W + 20, y - 16); ctx.lineTo(VIEW_W + 20, y - 16 + hgt - 16); ctx.lineTo(-20, y + hgt + 16); ctx.closePath(); ctx.fill();
    ctx.translate(VIEW_W / 2, y + hgt / 2 + 14); ctx.rotate(-0.026);
    ctx.font = `italic 900 54px Impact, ${FONT}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 12; ctx.strokeStyle = '#0a0a0c'; ctx.strokeText(info.name, 0, 0);
    const g = ctx.createLinearGradient(0, -44, 0, 6); g.addColorStop(0, '#fff'); g.addColorStop(1, c.tint); ctx.fillStyle = g; ctx.fillText(info.name, 0, 0);
    ctx.restore();
  }

  drawFinishHim(ctx, m, game) {
    const t = m.phaseFrame, w = m.finish.winner, def = getCharacter(m.fighters[w].charId);
    const k = Math.min(1, t / 10), pulse = 1 + Math.sin(t * 0.25) * 0.04;
    ctx.save(); ctx.translate(VIEW_W / 2, 190); ctx.scale(k * pulse * (1 + (1 - k)), k * pulse * (1 + (1 - k))); ctx.rotate(-0.03);
    ctx.font = `900 76px Impact, ${FONT}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 14; ctx.strokeStyle = '#0a0a0c';
    ctx.strokeText('FINISH HIM!', 0, 0);
    const g = ctx.createLinearGradient(0, -60, 0, 10); g.addColorStop(0, '#fff'); g.addColorStop(1, '#ff3b30'); ctx.fillStyle = g; ctx.fillText('FINISH HIM!', 0, 0);
    ctx.font = `900 22px ${FONT}`; ctx.lineWidth = 7; ctx.strokeText(`Press SUPER for ${def.finisher.name}`, 0, 44); ctx.fillStyle = '#ffd23a'; ctx.fillText(`Press SUPER for ${def.finisher.name}`, 0, 44);
    const left = Math.max(0, Math.ceil((m.finish.window - t) / 60));
    ctx.font = `900 30px ${FONT}`; ctx.lineWidth = 8; ctx.strokeText(String(left), 0, 90); ctx.fillStyle = '#fff'; ctx.fillText(String(left), 0, 90);
    ctx.restore();
    void game;
  }

  finisherLetterbox(ctx) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VIEW_W, 38); ctx.fillRect(0, VIEW_H - 38, VIEW_W, 38);
  }

  finisherPass(ctx, m, game) {
    const fin = FINISHERS[m.finisher.id];
    const W = m.fighters[m.finisher.by], L = m.fighters[1 - m.finisher.by];
    const t = m.phaseFrame;
    if (m.phaseFrame <= 1) { this.fired = new Set(); this.cueIdx = 0; }
    const S = {
      t, W: { ...W, facing: Math.sign(L.x - W.x) || 1, y: 0, vx: 0 }, L: { ...L, facing: -(Math.sign(L.x - W.x) || 1), y: 0, vx: 0 },
      fx: game.fx, time: this.time, def: getCharacter(W.charId),
      fighters: (c, f, pose, o = {}) => {
        const def = getCharacter(f.charId);
        const ff = { ...f, x: o.x ?? f.x };
        if (!o.spin) this.drawShadow(c, { ...ff, y: pose.y > 0 ? 0 : (pose.y || 0) * 0.5 });
        drawFighter(c, ff, def, this.time, { pose });
      },
      setBanner: (b) => { this.banner = b; },
      once: (frame, fn) => { if (t >= frame && !this.fired.has(frame)) { this.fired.add(frame); fn(); } },
    };
    // sound cues
    while (this.cueIdx < fin.cues.length && fin.cues[this.cueIdx].t <= t) {
      const q = fin.cues[this.cueIdx++];
      if (q.sfx && game.audio) game.audio.sfx(q.sfx);
      if (q.say && game.audio) game.audio.say(q.say === true ? S.def.finisher.line : q.say, S.def.voice);
    }
    fin.draw(ctx, S);
  }

  drawTrainingOverlay(ctx, m, game) {
    const info = game.training;
    ctx.save(); ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    ctx.font = `900 14px ${FONT}`; ctx.lineWidth = 5; ctx.strokeStyle = '#0a0a0c'; ctx.fillStyle = '#7fe3ff';
    const lines = [`TRAINING  |  Dummy: ${info.dummyLabel}`, `Last hit: ${info.lastDamage} dmg   Best combo: ${info.bestCombo} hits   Total: ${info.comboDmg} dmg`, 'Pause for move list, dummy options and reset'];
    lines.forEach((l, i) => { ctx.strokeText(l, 14, 126 + i * 18); ctx.fillText(l, 14, 126 + i * 18); });
    // input display
    const inp = info.inputHistory || [];
    ctx.font = `900 16px ${FONT}`;
    inp.slice(-8).forEach((s, i) => { ctx.strokeText(s, 14, VIEW_H - 14 - (inp.slice(-8).length - 1 - i) * 18); ctx.fillStyle = '#fff'; ctx.fillText(s, 14, VIEW_H - 14 - (inp.slice(-8).length - 1 - i) * 18); });
    ctx.restore();
  }
}
export { ARENA };

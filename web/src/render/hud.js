/* Fighting HUD: portraits, names, health, timer, round pips, super meters, combo counter and
   announcements. Screen space, 960x540 logical pixels.                                       */
import { comboFor } from '../sim/match.js';
import { getCharacter } from '../sim/registry.js';
import { PHASE, METER_MAX } from '../sim/constants.js';

const W = 960;
const TAU = Math.PI * 2;
const images = {};
function img(src) {
  if (!images[src]) { const i = new Image(); i.src = src; images[src] = i; }
  return images[src];
}
const FONT = '"Arial Black", Impact, sans-serif';

export class Hud {
  constructor() { this.reset(); }
  reset() {
    this.disp = [1, 1]; this.trail = [1, 1]; this.trailHold = [0, 0]; this.comboPop = [0, 0]; this.lastCombo = [0, 0];
    this.meterFlash = 0; this.lastHp = [null, null]; this.announce = null; this.names = [null, null];
  }

  setAnnounce(text, sub, color = '#fff', life = 70) { this.announce = { text, sub, color, life, age: 0 }; }

  update(m) {
    for (let i = 0; i < 2; i++) {
      const f = m.fighters[i], pct = f.hp / f.maxHp;
      if (this.lastHp[i] !== null && f.hp < this.lastHp[i]) this.trailHold[i] = 28;
      if (this.lastHp[i] !== null && f.hp > this.lastHp[i]) { this.disp[i] = pct; this.trail[i] = pct; }
      this.lastHp[i] = f.hp;
      this.disp[i] += (pct - this.disp[i]) * 0.35;
      if (this.trailHold[i] > 0) this.trailHold[i]--; else this.trail[i] += (pct - this.trail[i]) * 0.08;
      const c = comboFor(m, i);
      if (c && c.hits !== this.lastCombo[i]) { this.comboPop[i] = 12; }
      this.lastCombo[i] = c ? c.hits : 0;
      if (this.comboPop[i] > 0) this.comboPop[i]--;
    }
    this.meterFlash = (this.meterFlash + 1) % 40;
    if (this.announce) { this.announce.age++; if (this.announce.age > this.announce.life) this.announce = null; }
  }

  bar(ctx, side, pct, trail, color, color2) {
    const x0 = side === 0 ? 100 : W - 100, dir = side === 0 ? 1 : -1, w = 330, h = 26, y = 26, sk = 16;
    const path = (frac) => {
      const ww = w * frac; ctx.beginPath();
      ctx.moveTo(x0, y); ctx.lineTo(x0 + dir * (ww + sk), y); ctx.lineTo(x0 + dir * ww, y + h); ctx.lineTo(x0 - dir * sk * 0, y + h); ctx.closePath();
    };
    ctx.save();
    path(1); ctx.fillStyle = '#16121c'; ctx.fill();
    path(Math.max(0, trail)); ctx.fillStyle = '#ffe9a0'; ctx.fill();
    path(Math.max(0, pct));
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, color2); g.addColorStop(0.5, color); g.addColorStop(1, color2);
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.save(); path(Math.max(0, pct)); ctx.clip(); ctx.fillRect(Math.min(x0, x0 + dir * w), y, w + sk, 7); ctx.restore();
    path(1); ctx.lineWidth = 4; ctx.strokeStyle = '#0a0a0c'; ctx.stroke(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke();
    ctx.restore();
  }

  draw(ctx, m, opts = {}) {
    const mode = opts.mode || 'versus';
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const f = m.fighters[i], c = getCharacter(f.charId), dir = i === 0 ? 1 : -1;
      const pct = this.disp[i], low = f.hp / f.maxHp < 0.25;
      const col = low ? '#ff3b30' : c.tint, col2 = low ? '#8f0d08' : shade(c.tint, -0.45);
      this.bar(ctx, i, pct, this.trail[i], col, col2);
      // portrait
      const px = i === 0 ? 52 : W - 52, py = 50;
      ctx.save(); ctx.beginPath(); ctx.arc(px, py, 38, 0, TAU); ctx.fillStyle = '#16121c'; ctx.fill(); ctx.clip();
      const im = img(c.portrait);
      if (im.complete && im.naturalWidth) {
        const crop = c.portraitCrop || [0, 0, im.naturalWidth, im.naturalHeight];
        ctx.drawImage(im, crop[0], crop[1], crop[2], crop[3], px - 38, py - 38, 76, 76);
      }
      ctx.restore();
      ctx.beginPath(); ctx.arc(px, py, 38, 0, TAU); ctx.lineWidth = 5; ctx.strokeStyle = c.tint; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#0a0a0c'; ctx.stroke();
      // name
      ctx.font = `italic 900 20px ${FONT}`; ctx.textAlign = i === 0 ? 'left' : 'right'; ctx.lineWidth = 5; ctx.strokeStyle = '#0a0a0c'; ctx.lineJoin = 'round';
      const nx = i === 0 ? 104 : W - 104, label = (opts.labels && opts.labels[i]) || '';
      ctx.strokeText(c.short, nx, 74); ctx.fillStyle = '#fff'; ctx.fillText(c.short, nx, 74);
      if (label) { ctx.font = `900 11px ${FONT}`; ctx.fillStyle = c.tint; ctx.strokeText(label, nx, 88); ctx.fillText(label, nx, 88); }
      // round pips
      for (let k = 0; k < m.rounds; k++) {
        const on = k < f.wins, rx = (i === 0 ? 420 : W - 420) - dir * k * 22, ry = 66;
        ctx.beginPath(); ctx.arc(rx, ry, 8, 0, TAU); ctx.fillStyle = on ? '#ffd23a' : '#16121c'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#0a0a0c'; ctx.stroke();
        if (on) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(rx - 2, ry - 2, 2.5, 0, TAU); ctx.fill(); }
      }
      // super meter
      const my = 94, mw = 240, mx = i === 0 ? 104 : W - 104 - mw;
      const full = f.meter >= METER_MAX - 0.01;
      ctx.fillStyle = '#16121c'; ctx.fillRect(mx, my, mw, 12);
      const mg = ctx.createLinearGradient(mx, 0, mx + mw, 0); mg.addColorStop(0, '#ffb43a'); mg.addColorStop(1, full ? '#fff6a0' : '#ff7a1c');
      ctx.fillStyle = mg;
      if (i === 0) ctx.fillRect(mx, my, mw * (f.meter / METER_MAX), 12); else ctx.fillRect(mx + mw * (1 - f.meter / METER_MAX), my, mw * (f.meter / METER_MAX), 12);
      ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; for (let s = 1; s < 4; s++) { ctx.beginPath(); ctx.moveTo(mx + (mw * s) / 4, my); ctx.lineTo(mx + (mw * s) / 4, my + 12); ctx.stroke(); }
      ctx.lineWidth = 3; ctx.strokeStyle = '#0a0a0c'; ctx.strokeRect(mx, my, mw, 12);
      if (full && this.meterFlash < 22) { ctx.font = `900 11px ${FONT}`; ctx.textAlign = i === 0 ? 'left' : 'right'; ctx.fillStyle = '#fff6a0'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 4; const tx = i === 0 ? mx + mw + 8 : mx - 8; ctx.strokeText('SUPER READY', tx, my + 10); ctx.fillText('SUPER READY', tx, my + 10); }
      if (f.buff > 0) { ctx.font = `900 11px ${FONT}`; ctx.textAlign = i === 0 ? 'left' : 'right'; ctx.fillStyle = '#a6ff52'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 4; const tx = i === 0 ? mx : mx + mw; ctx.strokeText('PROTOCOL ' + Math.ceil(f.buff / 60) + 's', tx, my + 26); ctx.fillText('PROTOCOL ' + Math.ceil(f.buff / 60) + 's', tx, my + 26); }
      if (f.burn > 0) { ctx.font = `900 11px ${FONT}`; ctx.textAlign = i === 0 ? 'left' : 'right'; ctx.fillStyle = '#ff7a1c'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 4; const tx = i === 0 ? mx : mx + mw; ctx.strokeText('BURNING', tx, my + (f.buff > 0 ? 40 : 26)); ctx.fillText('BURNING', tx, my + (f.buff > 0 ? 40 : 26)); }
    }
    // timer
    ctx.save(); ctx.translate(W / 2, 40);
    ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + TAU / 16; ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 30); } ctx.closePath();
    ctx.fillStyle = '#16121c'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#0a0a0c'; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#ffd23a'; ctx.stroke();
    const low = m.timer <= 10 && !m.training;
    ctx.font = `900 ${m.training ? 34 : 34}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = low && m.timerFrames < 30 ? '#ff3b30' : '#fff';
    ctx.fillText(m.training ? '\u221E' : String(m.timer).padStart(2, '0'), 0, 2);
    ctx.restore();
    // combos
    for (let i = 0; i < 2; i++) {
      const c = comboFor(m, i); if (!c) continue;
      const side = i === 0 ? 1 : -1, x = i === 0 ? 90 : W - 90, y = 190, pop = 1 + this.comboPop[i] * 0.05;
      ctx.save(); ctx.translate(x, y); ctx.rotate(side * -0.05); ctx.scale(pop, pop); ctx.textAlign = i === 0 ? 'left' : 'right'; ctx.lineJoin = 'round';
      ctx.font = `900 64px ${FONT}`; ctx.lineWidth = 10; ctx.strokeStyle = '#0a0a0c'; ctx.strokeText(String(c.hits), 0, 0);
      const g = ctx.createLinearGradient(0, -50, 0, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, c.hits >= 5 ? '#ff7a1c' : '#ffd23a'); ctx.fillStyle = g; ctx.fillText(String(c.hits), 0, 0);
      ctx.font = `900 22px ${FONT}`; const tx = i === 0 ? 74 : -74; ctx.lineWidth = 6; ctx.strokeText(c.hits > 1 ? 'HITS!' : 'HIT', tx, 0); ctx.fillStyle = '#fff'; ctx.fillText(c.hits > 1 ? 'HITS!' : 'HIT', tx, 0);
      ctx.font = `900 13px ${FONT}`; ctx.fillStyle = '#ffd23a'; ctx.lineWidth = 4; ctx.strokeText(c.dmg + ' DMG', 0, 22); ctx.fillText(c.dmg + ' DMG', 0, 22);
      ctx.restore();
    }
    // announcements
    this.drawAnnounce(ctx, m, mode);
    ctx.restore();
  }

  drawAnnounce(ctx, m, mode) {
    const a = this.announce; if (!a) return;
    const t = a.age, k = Math.min(1, t / 8), out = t > a.life - 10 ? (a.life - t) / 10 : 1;
    const pop = 1 + (1 - k) * 1.5;
    ctx.save(); ctx.translate(W / 2, 240); ctx.scale(pop, pop); ctx.globalAlpha = Math.min(1, k * 2) * out; ctx.rotate(-0.04);
    ctx.font = `900 ${a.text.length > 9 ? 62 : 92}px Impact, ${FONT}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = 16; ctx.strokeStyle = '#0a0a0c'; ctx.strokeText(a.text, 0, 0);
    const g = ctx.createLinearGradient(0, -80, 0, 10); g.addColorStop(0, '#fff'); g.addColorStop(1, a.color); ctx.fillStyle = g; ctx.fillText(a.text, 0, 0);
    if (a.sub) { ctx.font = `italic 900 26px ${FONT}`; ctx.lineWidth = 8; ctx.strokeText(a.sub, 0, 46); ctx.fillStyle = '#fff'; ctx.fillText(a.sub, 0, 46); }
    ctx.restore();
    void m; void mode;
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = f < 0 ? 0 : 255, p = Math.abs(f);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return `rgb(${r},${g},${b})`;
}
export { PHASE };

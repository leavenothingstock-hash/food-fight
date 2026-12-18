/* Procedural animated stages. Static layers are painted once into offscreen canvases and
   scrolled with parallax; animated details (bubbles, lights, lava, flames) draw every frame.
   Keep backgrounds darker and less saturated than the fighters so combat stays readable.
   To add a stage: add an entry to data/stages.js and a builder in BUILDERS below.        */
export const VIEW_W = 960, VIEW_H = 540, GROUND_Y = 456;
const LAYER_W = 1320;

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
function layer(w, h, paint) { const c = makeCanvas(w, h); paint(c.getContext('2d'), w, h); return c; }
const rnd = (() => { let s = 1234; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();

// ============================================================ PICKLE FACILITY
function buildFacility() {
  const wall = layer(LAYER_W, VIEW_H, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d1a1c'); g.addColorStop(0.6, '#15292a'); g.addColorStop(1, '#1b3331');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(120,255,200,.06)'; c.lineWidth = 2;
    for (let x = 0; x < w; x += 110) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 40; y < h; y += 90) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    // world map screen + signage
    c.fillStyle = '#071012'; c.strokeStyle = '#2b6b57'; c.lineWidth = 6; c.fillRect(470, 70, 380, 170); c.strokeRect(470, 70, 380, 170);
    c.fillStyle = 'rgba(80,255,170,.18)';
    for (let i = 0; i < 26; i++) { c.beginPath(); c.ellipse(490 + rnd() * 340, 90 + rnd() * 130, 10 + rnd() * 30, 6 + rnd() * 14, rnd() * 3, 0, 7); c.fill(); }
    c.fillStyle = '#7fd13b'; c.font = 'bold 26px Impact, Arial Black, sans-serif'; c.textAlign = 'center';
    c.fillText('DILL INDUSTRIES', 660, 275); c.font = 'bold 15px Arial Black, sans-serif'; c.fillStyle = '#c9ef86'; c.fillText('LEVEL 9 CLEARANCE - BRINE DIVISION', 660, 298);
    // hazard stripe band
    for (let x = -40; x < w; x += 44) { c.fillStyle = '#d9a800'; c.beginPath(); c.moveTo(x, 330); c.lineTo(x + 22, 330); c.lineTo(x + 2, 346); c.lineTo(x - 20, 346); c.fill(); }
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, 346, w, 4);
  });
  const vats = layer(LAYER_W, VIEW_H, (c, w, h) => {
    for (const [x, r, top] of [[170, 100, 120], [560, 120, 90], [980, 100, 130]]) {
      // vat body
      const g = c.createLinearGradient(x - r, 0, x + r, 0); g.addColorStop(0, '#1d3a36'); g.addColorStop(0.35, '#3f7468'); g.addColorStop(0.7, '#244640'); g.addColorStop(1, '#122a28');
      c.fillStyle = g; c.fillRect(x - r, top, r * 2, 400 - top);
      c.strokeStyle = '#0a1514'; c.lineWidth = 5; c.strokeRect(x - r, top, r * 2, 400 - top);
      c.fillStyle = '#0f2321'; c.beginPath(); c.ellipse(x, top, r, 20, 0, 0, 7); c.fill(); c.stroke();
      // glass window with pickles
      c.fillStyle = '#082a1c'; c.beginPath(); c.roundRect(x - r * 0.62, top + 50, r * 1.24, 190, 22); c.fill(); c.stroke();
      c.fillStyle = '#3d7a1c'; c.beginPath(); c.roundRect(x - r * 0.62 + 4, top + 90, r * 1.24 - 8, 146, 18); c.fill();
      for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#79b02e' : '#5e9323'; c.beginPath(); c.ellipse(x - r * 0.45 + rnd() * r * 0.9, top + 110 + rnd() * 110, 11, 24, rnd() * 3, 0, 7); c.fill(); }
      // rivets/ bands
      c.fillStyle = '#9fb9b0'; for (let i = 0; i < 6; i++) { c.fillRect(x - r, top + 260 + i * 18, r * 2, 3); }
      // pipe to ceiling
      c.fillStyle = '#356055'; c.fillRect(x - 12, 0, 24, top - 8); c.strokeRect(x - 12, 0, 24, top - 8);
    }
    c.fillStyle = '#2a4a46'; c.fillRect(0, 56, w, 26); c.strokeStyle = '#0a1514'; c.lineWidth = 4; c.strokeRect(0, 56, w, 26);
  });
  const floor = layer(LAYER_W, VIEW_H - GROUND_Y + 30, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3c4a44'); g.addColorStop(1, '#1b2422');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d9a800'; for (let x = -30; x < w; x += 60) { c.beginPath(); c.moveTo(x, 4); c.lineTo(x + 30, 4); c.lineTo(x + 18, 14); c.lineTo(x - 12, 14); c.fill(); }
    c.fillStyle = '#0c1210'; c.fillRect(0, 14, w, 3);
    c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 2;
    for (let x = 0; x < w; x += 90) { c.beginPath(); c.moveTo(x, 18); c.lineTo(x - 30 + (x - w / 2) * 0.1, h); c.stroke(); }
    for (let y = 36; y < h; y += 28) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.fillStyle = 'rgba(127,209,59,.18)'; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(80 + i * 190 + rnd() * 40, 40 + rnd() * 30, 50 + rnd() * 30, 8, 0, 0, 7); c.fill(); }
  });
  return {
    id: 'pickle_facility',
    draw(ctx, camX, t) {
      ctx.drawImage(wall, VIEW_W / 2 - LAYER_W / 2 - camX * 0.08, 0);
      // radar sweep on the map screen
      const sx = VIEW_W / 2 - LAYER_W / 2 - camX * 0.08;
      ctx.save(); ctx.translate(sx + 660, 155); ctx.strokeStyle = 'rgba(120,255,190,.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t * 0.04) * 60, Math.sin(t * 0.04) * 60); ctx.stroke(); ctx.restore();
      ctx.drawImage(vats, VIEW_W / 2 - LAYER_W / 2 - camX * 0.22, 0);
      const vx = VIEW_W / 2 - LAYER_W / 2 - camX * 0.22;
      // bubbles rising inside vats
      ctx.fillStyle = 'rgba(200,255,150,.55)';
      for (const [x, r, top] of [[170, 100, 120], [560, 120, 90], [980, 100, 130]]) {
        for (let i = 0; i < 7; i++) {
          const ph = (t * 0.6 + i * 37 + x) % 140; const bx = vx + x - r * 0.5 + ((i * 53 + x) % (r)) + Math.sin(t * 0.05 + i) * 4;
          ctx.beginPath(); ctx.arc(bx, top + 230 - ph, 2 + (i % 3), 0, 7); ctx.fill();
        }
      }
      // conveyor with jars (mid layer)
      const cx = -camX * 0.55, cy = 396;
      ctx.fillStyle = '#26332f'; ctx.fillRect(0, cy, VIEW_W, 26); ctx.fillStyle = '#0c1210'; ctx.fillRect(0, cy + 26, VIEW_W, 5);
      ctx.fillStyle = '#4a6159'; for (let x = -60; x < VIEW_W + 60; x += 30) { const bx = ((x + t * 1.2 + cx) % (VIEW_W + 120)); ctx.fillRect(bx - 60, cy + 2, 10, 20); }
      for (let i = 0; i < 9; i++) {
        const jx = ((i * 140 + t * 1.2 + cx) % (VIEW_W + 140)) - 70;
        ctx.fillStyle = 'rgba(170,230,255,.35)'; ctx.strokeStyle = 'rgba(210,240,255,.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(jx - 14, cy - 40, 28, 40, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6aa31f'; ctx.beginPath(); ctx.ellipse(jx, cy - 20, 8, 15, 0.2, 0, 7); ctx.fill();
        ctx.fillStyle = '#d9a800'; ctx.fillRect(jx - 15, cy - 44, 30, 6);
      }
      // warning beacons
      for (const bx of [120, 480, 840]) {
        const on = (Math.floor(t / 20) + bx) % 2 === 0, x = bx - camX * 0.3;
        ctx.fillStyle = on ? '#ff8a1c' : '#5a2b0a'; ctx.beginPath(); ctx.arc(x, 112, 11, 0, 7); ctx.fill();
        if (on) { const g = ctx.createRadialGradient(x, 112, 2, x, 112, 90); g.addColorStop(0, 'rgba(255,140,30,.45)'); g.addColorStop(1, 'rgba(255,140,30,0)'); ctx.fillStyle = g; ctx.fillRect(x - 90, 22, 180, 180); }
      }
    },
    drawFloor(ctx, camX) { ctx.drawImage(floor, VIEW_W / 2 - LAYER_W / 2 - camX, GROUND_Y - 14); },
    drawFront(ctx, camX, t) {
      const g = ctx.createLinearGradient(0, 0, 0, VIEW_H); g.addColorStop(0, 'rgba(0,12,10,.35)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,12,10,.5)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const l = ctx.createRadialGradient(VIEW_W / 2, 250, 220, VIEW_W / 2, 270, 640); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,10,8,.55)');
      ctx.fillStyle = l; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    },
  };
}

// ============================================================ HABANERO HEADQUARTERS
function pepperPath(c, x, y, s, flip = 1) {
  c.beginPath();
  c.moveTo(x, y); c.bezierCurveTo(x + 40 * s, y - 20 * s, x + 46 * s * flip, y - 140 * s, x + 14 * s, y - 200 * s);
  c.quadraticCurveTo(x, y - 215 * s, x - 14 * s, y - 200 * s);
  c.bezierCurveTo(x - 46 * s, y - 140 * s, x - 40 * s, y - 20 * s, x, y); c.closePath();
}
function buildFortress() {
  const back = layer(LAYER_W, VIEW_H, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#120406'); g.addColorStop(0.55, '#2a0b0c'); g.addColorStop(1, '#3a1208');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // volcanic mountains
    c.fillStyle = '#1b0607'; c.beginPath(); c.moveTo(0, 330);
    for (let x = 0; x <= w; x += 60) c.lineTo(x, 250 + Math.sin(x * 0.011) * 50 + rnd() * 26); c.lineTo(w, 330); c.fill();
    // fortress wall with gold trim and slit windows
    c.fillStyle = '#240a0b'; c.fillRect(0, 150, w, 220); c.strokeStyle = '#6b4a14'; c.lineWidth = 4; c.strokeRect(0, 150, w, 220);
    for (let x = 30; x < w; x += 120) { c.fillStyle = '#ff5a1c'; c.globalAlpha = 0.5; c.fillRect(x, 190, 16, 70); c.globalAlpha = 1; c.strokeRect(x, 190, 16, 70); }
    c.fillStyle = '#e8b93a'; c.fillRect(0, 148, w, 5);
  });
  const mid = layer(LAYER_W, VIEW_H, (c, w, h) => {
    // giant pepper statues
    for (const [x, s] of [[210, 1.05], [1090, 1.05]]) {
      c.fillStyle = '#17090a'; c.fillRect(x - 70, 380, 140, 30);
      pepperPath(c, x, 380, s); const g = c.createLinearGradient(x - 50, 0, x + 50, 0); g.addColorStop(0, '#42100f'); g.addColorStop(0.4, '#9a2a15'); g.addColorStop(1, '#2a0a0a');
      c.fillStyle = g; c.fill(); c.strokeStyle = '#e8b93a'; c.lineWidth = 4; c.stroke();
      c.fillStyle = '#4c6b1e'; c.beginPath(); c.moveTo(x - 8, 380 - 200 * s); c.quadraticCurveTo(x - 10, 380 - 240 * s, x + 24, 380 - 236 * s); c.lineTo(x + 18, 380 - 224 * s); c.quadraticCurveTo(x, 380 - 226 * s, x + 6, 380 - 200 * s); c.fill();
      c.fillStyle = '#e8b93a'; c.fillRect(x - 34, 380 - 120 * s, 68, 8);
    }
    // propaganda banners
    for (const x of [450, 650, 850]) {
      c.fillStyle = '#6e0d12'; c.beginPath(); c.moveTo(x - 46, 30); c.lineTo(x + 46, 30); c.lineTo(x + 46, 250); c.lineTo(x, 226); c.lineTo(x - 46, 250); c.closePath(); c.fill();
      c.strokeStyle = '#e8b93a'; c.lineWidth = 4; c.stroke();
      c.fillStyle = '#e8b93a'; c.beginPath(); c.arc(x, 110, 26, 0, 7); c.fill();
      c.fillStyle = '#d8301b'; c.beginPath(); c.ellipse(x, 110, 9, 18, 0.4, 0, 7); c.fill();
      c.fillStyle = '#e8b93a'; c.font = 'bold 14px Arial Black, sans-serif'; c.textAlign = 'center'; c.fillText('S.P.I.C.E.', x, 175); c.font = 'bold 10px Arial Black, sans-serif'; c.fillText('BOW TO THE BURN', x, 196);
    }
    c.fillStyle = '#2a0a0c'; c.fillRect(0, 372, w, 40);
  });
  const lava = layer(LAYER_W, 90, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ff7a1c'); g.addColorStop(1, '#a01a0c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const floor = layer(LAYER_W, VIEW_H - GROUND_Y + 30, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a2420'); g.addColorStop(1, '#170b0a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e8b93a'; c.fillRect(0, 4, w, 4); c.fillStyle = '#0c0504'; c.fillRect(0, 8, w, 3);
    c.strokeStyle = 'rgba(255,120,40,.55)'; c.lineWidth = 3; c.lineCap = 'round';
    for (let i = 0; i < 22; i++) { let x = rnd() * w, y = 14 + rnd() * (h - 20); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += 20 + rnd() * 30; y += (rnd() - 0.5) * 16; c.lineTo(x, y); } c.stroke(); }
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 2; for (let x = 0; x < w; x += 110) { c.beginPath(); c.moveTo(x, 10); c.lineTo(x - 30, h); c.stroke(); }
  });
  const embers = Array.from({ length: 40 }, () => ({ x: rnd() * 1000, y: rnd() * 540, s: 0.3 + rnd() * 0.8, r: 1 + rnd() * 2.2 }));
  return {
    id: 'habanero_hq',
    draw(ctx, camX, t) {
      ctx.drawImage(back, VIEW_W / 2 - LAYER_W / 2 - camX * 0.08, 0);
      // lava river: animated wave glow
      const lx = VIEW_W / 2 - LAYER_W / 2 - camX * 0.2;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 368, VIEW_W, 90); ctx.clip();
      ctx.drawImage(lava, lx, 368);
      ctx.fillStyle = 'rgba(255,230,120,.55)';
      for (let i = 0; i < 14; i++) { const x = ((i * 130 + t * 0.8) % (VIEW_W + 130)) - 40; ctx.beginPath(); ctx.ellipse(x, 395 + Math.sin(t * 0.05 + i) * 6 + (i % 3) * 14, 36, 4, 0, 0, 7); ctx.fill(); }
      ctx.restore();
      ctx.drawImage(mid, VIEW_W / 2 - LAYER_W / 2 - camX * 0.32, 0);
      // fire jets from the base of statues
      const mx = VIEW_W / 2 - LAYER_W / 2 - camX * 0.32;
      for (const sx of [210, 1090]) {
        const on = Math.sin(t * 0.03 + sx) > -0.3;
        if (!on) continue;
        for (let i = 0; i < 8; i++) {
          const ph = (t * 1.6 + i * 9) % 70, x = mx + sx + (i - 3.5) * 14 + Math.sin(t * 0.2 + i) * 4;
          ctx.fillStyle = `rgba(255,${120 + ph * 1.5 | 0},30,${0.6 - ph / 130})`; ctx.beginPath(); ctx.ellipse(x, 380 - ph * 1.7, 10 - ph / 9, 16, 0, 0, 7); ctx.fill();
        }
      }
      // banner sway shade
      ctx.fillStyle = 'rgba(255,90,20,' + (0.05 + 0.03 * Math.sin(t * 0.07)) + ')'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      // light shafts
      for (let i = 0; i < 3; i++) { const x = 160 + i * 320 - camX * 0.15; const g = ctx.createLinearGradient(x, 0, x + 80, 380); g.addColorStop(0, 'rgba(255,170,80,.14)'); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 60, 0); ctx.lineTo(x + 180, 400); ctx.lineTo(x + 60, 400); ctx.fill(); }
    },
    drawFloor(ctx, camX) { ctx.drawImage(floor, VIEW_W / 2 - LAYER_W / 2 - camX, GROUND_Y - 14); },
    drawFront(ctx, camX, t) {
      for (const e of embers) { const y = ((e.y - t * e.s * 1.4) % 560 + 560) % 560, x = (e.x + Math.sin(t * 0.02 + e.y) * 14 - camX * 0.6) % 1000; ctx.fillStyle = `rgba(255,${150 + (e.r * 30) | 0},40,.8)`; ctx.beginPath(); ctx.arc((x + 1000) % 1000 - 20, y, e.r, 0, 7); ctx.fill(); }
      const g = ctx.createLinearGradient(0, 0, 0, VIEW_H); g.addColorStop(0, 'rgba(20,0,0,.4)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(20,4,0,.45)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const l = ctx.createRadialGradient(VIEW_W / 2, 250, 220, VIEW_W / 2, 270, 640); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(14,0,0,.6)');
      ctx.fillStyle = l; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    },
  };
}

const BUILDERS = { pickle_facility: buildFacility, habanero_hq: buildFortress };
const cache = {};
export function getStage(id) {
  if (!cache[id]) cache[id] = (BUILDERS[id] || buildFacility)();
  return cache[id];
}

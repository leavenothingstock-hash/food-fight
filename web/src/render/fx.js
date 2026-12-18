/* Visual effects: hit sparks, comic impact words, fire, brine, seeds, explosions, screen shake.
   Purely cosmetic: driven by sim events, never feeds back into the simulation.        */
const TAU = Math.PI * 2;
const WORDS = {
  light: ['POW!', 'BAP!', 'WHAP!', 'TAP!'], heavy: ['BAM!', 'CRUNCH!', 'WHAM!', 'KA-POW!'],
  fire: ['SIZZLE!', 'HOT!', 'SPICY!', 'FWOOSH!'], brine: ['SPLOOSH!', 'SPLASH!', 'GLUG!'], seed: ['PTOO!', 'SPLAT!', 'PTUI!'],
};
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export class Fx {
  constructor() { this.reset(); }
  reset() {
    this.parts = []; this.emitters = []; this.shake = 0; this.flash = 0; this.flashColor = '#fff';
    this.superT = 0; this.superInfo = null; this.koT = 0; this.zoom = 1; this.zoomTarget = 1; this.focus = 0;
    this.hitFlash = [0, 0];
  }

  add(p) { if (this.parts.length < 900) this.parts.push(p); return p; }

  burst(x, y, n, o) {
    for (let i = 0; i < n; i++) {
      const a = rand(o.a0 ?? 0, o.a1 ?? TAU), s = rand(o.s0 ?? 2, o.s1 ?? 7);
      this.add({ t: 'dot', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: o.g ?? 0.3, r: rand(o.r0 ?? 2, o.r1 ?? 5), life: rand(o.l0 ?? 18, o.l1 ?? 34), age: 0, c: o.c || '#fff', add: !!o.add, shape: o.shape || 'circle', shrink: o.shrink ?? 1 });
    }
  }
  star(x, y, r, c1, c2, life = 12) { this.add({ t: 'star', x, y, r, life, age: 0, c: c1, c2, rot: rand(0, TAU), spikes: 8 + (Math.random() * 3 | 0) }); }
  ring(x, y, r, c, life = 14, w = 6) { this.add({ t: 'ring', x, y, r, life, age: 0, c, w }); }
  word(x, y, text, c = '#ffe14d', size = 34) { this.add({ t: 'word', x, y, text, life: 34, age: 0, c, size, rot: rand(-0.3, 0.3), vy: -0.8 }); }
  flame(x, y, s = 1, c = 0, vy = -2) { this.add({ t: 'flame', x, y, vx: rand(-1, 1), vy: vy + rand(-1, 0.5), r: rand(7, 15) * s, life: rand(14, 26), age: 0, hot: c }); }
  dust(x, y, n = 6) { for (let i = 0; i < n; i++) this.add({ t: 'smoke', x: x + rand(-14, 14), y: y - 4, vx: rand(-2, 2), vy: rand(-1.2, -0.2), r: rand(8, 16), life: rand(16, 26), age: 0, c: 'rgba(210,200,185,' }); }

  addShake(a) { this.shake = Math.max(this.shake, a); }

  // ------------------------------------------------------------- sim event handling
  handle(events, match) {
    for (const e of events) {
      switch (e.type) {
        case 'hit': this.onHit(e); break;
        case 'block':
          this.ring(e.x, e.y, 10, '#9fe5ff', 10, 5); this.burst(e.x, e.y, 6, { c: '#cfeeff', s0: 2, s1: 5, g: 0.2, r0: 1.5, r1: 3, l0: 10, l1: 16 });
          this.addShake(2); break;
        case 'projectile': this.onProjectile(e); break;
        case 'clash': this.star(e.x, e.y, 40, '#fff', '#ffd23a', 14); this.ring(e.x, e.y, 20, '#fff', 14); break;
        case 'knockdown': this.dust(e.x, 0, 9); this.addShake(5); break;
        case 'land': this.dust(e.x, 0, 3); break;
        case 'jump': { const f = match.fighters[e.slot]; this.dust(f.x, 0, 3); break; }
        case 'ko': this.koT = 80; this.addShake(14); this.flash = 0.8; this.flashColor = '#fff'; break;
        case 'super': this.superT = 78; this.superInfo = { slot: e.slot, name: e.name, charId: e.charId, t: 0 }; this.flash = 0.9; this.flashColor = '#fff'; break;
        case 'fx': this.onFx(e, match); break;
        case 'burn': for (let i = 0; i < 4; i++) this.flame(e.x + rand(-14, 14), e.y - 90 + rand(-30, 20), 0.5, 0, -2.2); break;
        case 'buff': { const f = match.fighters[e.slot]; this.ring(f.x, f.y - 70, 20, '#a6ff52', 22, 8); this.burst(f.x, f.y - 70, 14, { c: '#c6ff7a', s0: 2, s1: 6, g: -0.05, l0: 24, l1: 44, add: true }); break; }
        default: break;
      }
    }
  }

  onHit(e) {
    const { x, y, spark, dmg, big } = e;
    const sizes = { light: 26, heavy: 44, fire: 40, brine: 38, seed: 22 };
    const cols = {
      light: ['#fff7c2', '#ffd23a'], heavy: ['#fff', '#ff9a2e'], fire: ['#fff3b0', '#ff5a1c'],
      brine: ['#e8ffff', '#5fd8ff'], seed: ['#f4ffd0', '#8fd13a'],
    };
    const [c1, c2] = cols[spark] || cols.light;
    this.star(x, y, sizes[spark] || 28, c1, c2, big ? 16 : 11);
    if (big) this.ring(x, y, 14, c1, 16, 7);
    this.hitFlash[e.slot] = big ? 7 : 4;
    this.addShake(Math.min(14, 2 + dmg / 12));
    if (spark === 'fire') { for (let i = 0; i < (big ? 10 : 5); i++) this.flame(x + rand(-10, 10), y + rand(-10, 10), 0.8, 0, rand(-3, -0.5)); }
    if (spark === 'brine') this.burst(x, y, big ? 18 : 10, { c: '#9fe8ff', s0: 3, s1: 9, g: 0.35, r0: 2, r1: 5, l0: 20, l1: 36, a0: -2.8, a1: -0.3 });
    if (spark === 'seed') this.burst(x, y, 8, { c: '#cfe86a', s0: 2, s1: 7, g: 0.35, r0: 2, r1: 4, shape: 'seed' });
    if ((big || dmg >= 50) && WORDS[spark]) this.word(x + rand(-18, 18), y - 38, pick(WORDS[spark]), c2 === '#ffd23a' ? '#ffe14d' : c2, big ? 40 : 32);
    if (e.fx === 'throw') this.dust(x, 0, 8);
  }

  onProjectile(e) {
    const { x, y, kind } = e;
    if (kind === 'pepper') { this.burst(x, y, 10, { c: '#ff9a2e', s0: 2, s1: 6, g: -0.05, l0: 10, l1: 22, add: true }); this.ring(x, y, 12, '#ffd23a', 10, 5); }
    else this.burst(x, y, 4, { c: '#cfe86a', s0: 1, s1: 3, g: 0.1, l0: 8, l1: 14 });
  }

  onFx(e, match) {
    const f = match.fighters[e.slot], o = match.fighters[1 - e.slot];
    switch (e.name) {
      case 'brineSpray': this.emitters.push({ name: 'brineSpray', slot: e.slot, n: 10 }); break;
      case 'capsaicinCloud': this.emitters.push({ name: 'capsaicinCloud', slot: e.slot, n: 16 }); break;
      case 'flameTrail': this.emitters.push({ name: 'flameTrail', slot: e.slot, n: 20 }); break;
      case 'flameRise': this.emitters.push({ name: 'flameRise', slot: e.slot, n: 18 }); break;
      case 'protocolOn': break;
      case 'superFlash': break;
      case 'gadget': this.star(o.x, o.y - 100, 36, '#fff', '#7fd13b', 10); this.burst(o.x, o.y - 100, 8, { c: '#e8ffd0', s0: 3, s1: 9, add: true }); this.addShake(4); break;
      case 'seedVolley':
        for (let i = 0; i < 12; i++) this.add({ t: 'dot', x: f.x + f.facing * 60, y: f.y - 104 + rand(-8, 8), vx: f.facing * rand(12, 20), vy: rand(-1, 1), g: 0, r: rand(3, 5), life: 14, age: 0, c: '#b6e04a', shape: 'seed' });
        this.burst(o.x, o.y - 90, 10, { c: '#b6e04a', s0: 3, s1: 9, shape: 'seed', g: 0.3 }); this.addShake(5); break;
      case 'brineFinale':
        this.flash = 0.7; this.flashColor = '#d7fbff'; this.addShake(18);
        this.ring(o.x, o.y - 80, 20, '#9fe8ff', 26, 12); this.star(o.x, o.y - 80, 120, '#fff', '#5fd8ff', 22);
        this.burst(o.x, o.y - 80, 60, { c: '#8fe3ff', s0: 4, s1: 18, g: 0.4, r0: 3, r1: 8, l0: 30, l1: 60 });
        this.burst(o.x, o.y - 80, 14, { c: '#7fd13b', s0: 4, s1: 14, g: 0.4, r0: 6, r1: 10, shape: 'pickle', l0: 40, l1: 70 });
        this.word(o.x, o.y - 160, 'SPLOOSH!!', '#7fe3ff', 56); break;
      case 'firestorm':
        this.addShake(7);
        for (let i = 0; i < 14; i++) this.flame(o.x + rand(-90, 90), o.y + rand(-10, 0), 1.3, 0, rand(-6, -2));
        this.burst(o.x, o.y - 80, 10, { c: '#ff9a2e', s0: 3, s1: 10, g: 0.1, add: true }); break;
      case 'pepperBlast':
        this.flash = 0.9; this.flashColor = '#ffe0a0'; this.addShake(20);
        this.ring(o.x, o.y - 80, 20, '#ffd23a', 28, 14); this.star(o.x, o.y - 80, 140, '#fff', '#ff5a1c', 22);
        for (let i = 0; i < 30; i++) this.flame(o.x + rand(-50, 50), o.y - 80 + rand(-60, 40), 1.8, 0, rand(-9, 3));
        this.burst(o.x, o.y - 80, 22, { c: '#d8301b', s0: 4, s1: 16, g: 0.45, r0: 6, r1: 11, shape: 'pepper', l0: 40, l1: 70 });
        this.word(o.x, o.y - 170, 'KA-BOOM!!', '#ffd23a', 58); break;
      case 'throw': this.dust(o.x, 0, 8); break;
      default: break;
    }
  }

  // ------------------------------------------------------------- per-frame update
  update(match) {
    const t = match.frame;
    this.shake *= 0.84; if (this.shake < 0.2) this.shake = 0;
    this.flash *= 0.9; if (this.flash < 0.02) this.flash = 0;
    if (this.superT > 0) { this.superT--; if (this.superInfo) this.superInfo.t++; }
    if (this.koT > 0) this.koT--;
    for (let i = 0; i < 2; i++) if (this.hitFlash[i] > 0) this.hitFlash[i]--;
    for (const em of this.emitters) {
      const f = match.fighters[em.slot]; em.n--;
      const fx = f.x + f.facing * 40, fy = f.y;
      if (em.name === 'brineSpray') for (let i = 0; i < 4; i++) this.add({ t: 'dot', x: f.x + f.facing * 50, y: fy - 90 + rand(-6, 6), vx: f.facing * rand(9, 15), vy: rand(-1.5, 0.8), g: 0.08, r: rand(3, 6), life: rand(14, 22), age: 0, c: Math.random() < 0.7 ? '#9fe8ff' : '#d8ffb0', shape: 'circle' });
      if (em.name === 'capsaicinCloud') for (let i = 0; i < 3; i++) this.add({ t: 'cloud', x: f.x + f.facing * rand(30, 100), y: fy - 80 + rand(-30, 20), vx: f.facing * rand(0.4, 1.6), vy: rand(-0.6, 0.2), r: rand(16, 30), life: rand(18, 30), age: 0 });
      if (em.name === 'flameTrail') for (let i = 0; i < 3; i++) this.flame(f.x - f.facing * rand(0, 40), fy - rand(20, 110), 1.2, 0, rand(-2, 0));
      if (em.name === 'flameRise') for (let i = 0; i < 4; i++) this.flame(fx + rand(-10, 20) * f.facing, fy + f.y * 0 - rand(0, 140), 1.2, 0, rand(-4, -1));
    }
    this.emitters = this.emitters.filter(e => e.n > 0);
    // projectile trails
    for (const p of match.projectiles) {
      if (p.kind === 'pepper' && t % 2 === 0) this.flame(p.x - Math.sign(p.vx) * 14, p.y + rand(-6, 6), 0.8, 0, rand(-1, 0));
      if (p.kind === 'seed' && t % 3 === 0) this.add({ t: 'dot', x: p.x - Math.sign(p.vx) * 10, y: p.y, vx: 0, vy: 0, g: 0, r: 2, life: 8, age: 0, c: 'rgba(190,230,90,.6)' });
    }
    for (const p of this.parts) {
      p.age++;
      if (p.vx !== undefined) { p.x += p.vx; p.y += p.vy; if (p.g) p.vy += p.g; }
      if (p.t === 'smoke') { p.vx *= 0.94; p.r += 0.5; }
      if (p.t === 'word') p.y += p.vy;
      if (p.t === 'cloud') p.r += 0.7;
    }
    this.parts = this.parts.filter(p => p.age < p.life);
  }

  // ------------------------------------------------------------- drawing (world space)
  draw(ctx) {
    for (const p of this.parts) {
      const k = p.age / p.life, a = 1 - k;
      ctx.save();
      switch (p.t) {
        case 'dot': {
          if (p.add) ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, a * 1.6);
          ctx.fillStyle = p.c;
          const r = p.r * (p.shrink ? (1 - k * 0.6) : 1);
          if (p.shape === 'seed') { ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.6, r * 0.9, 0, 0, TAU); ctx.fill(); }
          else if (p.shape === 'pickle') { ctx.translate(p.x, p.y); ctx.rotate(p.age * 0.2); ctx.fillStyle = '#7fd13b'; ctx.beginPath(); ctx.roundRect(-r, -r * 2, r * 2, r * 4, r); ctx.fill(); ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 2; ctx.stroke(); }
          else if (p.shape === 'pepper') { ctx.translate(p.x, p.y); ctx.rotate(p.age * 0.25); ctx.fillStyle = '#d8301b'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r * 1.7, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 2; ctx.stroke(); }
          else { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); }
          break;
        }
        case 'star': {
          ctx.translate(p.x, p.y); ctx.rotate(p.rot); const r = p.r * (0.6 + 0.6 * Math.min(1, k * 4)) * (1 - k * 0.3);
          ctx.globalAlpha = Math.min(1, a * 2);
          ctx.beginPath();
          for (let i = 0; i < p.spikes * 2; i++) { const rr = i % 2 ? r * 0.45 : r; const ang = (i / (p.spikes * 2)) * TAU; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
          ctx.closePath(); ctx.fillStyle = p.c2; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#0a0a0c'; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, TAU); ctx.fillStyle = p.c; ctx.fill();
          break;
        }
        case 'ring': ctx.globalAlpha = a; ctx.strokeStyle = p.c; ctx.lineWidth = p.w * a; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + k * 70, 0, TAU); ctx.stroke(); break;
        case 'flame': {
          ctx.globalCompositeOperation = 'lighter'; const r = p.r * (1 - k * 0.7);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          g.addColorStop(0, `rgba(255,${230 - k * 120 | 0},120,${0.9 * a})`); g.addColorStop(0.5, `rgba(255,${120 - k * 60 | 0},20,${0.7 * a})`); g.addColorStop(1, 'rgba(160,20,0,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); break;
        }
        case 'smoke': ctx.globalAlpha = a * 0.55; ctx.fillStyle = p.c + '1)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); break;
        case 'cloud': {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, `rgba(255,150,40,${0.55 * a})`); g.addColorStop(1, 'rgba(255,60,10,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); break;
        }
        case 'word': {
          const pop = k < 0.2 ? 0.6 + k * 2 : 1; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(pop, pop); ctx.globalAlpha = Math.min(1, a * 2.2);
          ctx.font = `900 ${p.size}px Impact, "Arial Black", sans-serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
          ctx.lineWidth = 8; ctx.strokeStyle = '#0a0a0c'; ctx.strokeText(p.text, 0, 0); ctx.fillStyle = p.c; ctx.fillText(p.text, 0, 0); break;
        }
        default: break;
      }
      ctx.restore();
    }
  }

  drawProjectiles(ctx, match, t) {
    for (const p of match.projectiles) {
      ctx.save(); ctx.translate(p.x, p.y); const dir = Math.sign(p.vx) || 1;
      if (p.kind === 'pepper') {
        ctx.scale(dir, 1); ctx.rotate(Math.sin(t * 0.3) * 0.12);
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 40); g.addColorStop(0, 'rgba(255,200,80,.8)'); g.addColorStop(1, 'rgba(255,80,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#d8301b'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(-18, -6); ctx.bezierCurveTo(-6, -18, 16, -14, 26, 0); ctx.bezierCurveTo(16, 14, -6, 18, -18, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5f8a25'; ctx.beginPath(); ctx.roundRect(-26, -6, 10, 12, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(2, -7, 9, 2.5, 0, 0, TAU); ctx.fill();
      } else {
        ctx.scale(dir, 1);
        ctx.fillStyle = '#9fcf3a'; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(0, 0, 13, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f4ffd0'; ctx.beginPath(); ctx.ellipse(-3, -2, 4, 1.8, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }
}

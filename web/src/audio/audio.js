/* Audio: everything is synthesized with the Web Audio API so the repo needs no audio files.
   Modules to replace later: sfx(name) -> swap bodies for sample playback; music(track) -> swap the
   sequencer for streamed music; say(text, voice) -> swap speechSynthesis for recorded voice acting.
   Keep the public API (unlock, sfx, music, say, handleEvents, setVolumes) stable.               */
const SETTINGS_KEY = 'ff.settings.v1';
export function loadSettings() {
  const d = { master: 0.8, music: 0.55, sfx: 0.9, voice: true, shake: true, showFps: false };
  try { Object.assign(d, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { /* defaults */ }
  return d;
}
export function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Each track: bpm, root MIDI note, 32-step patterns (0 = rest, numbers = semitone offsets +1 so 0 stays a rest)
const TRACKS = {
  menu: { bpm: 118, root: 40, bass: '1.1.3.1.5.3.1.5.1.1.3.1.8.5.3.5.', chords: [[0, 3, 7], [0, 3, 7], [-2, 2, 5], [-4, 0, 3]], lead: '8...10.8.7.5...3.5.7...5.3...2.3.5.', hat: 'x.x.x.x.x.x.x.x.', kick: 'x...x...x...x.x.', snare: '....x.......x...' },
  facility: { bpm: 144, root: 40, bass: '1.11.13.1.15.13.1.11.13.1.18.15.13.15.', chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], lead: '12...12.10.8...7.8.10.12...15.13.12.10...8.7..', hat: 'x.xxx.xxx.xxx.xx', kick: 'x..xx..xx..xx..x', snare: '....x.......x..x' },
  fortress: { bpm: 132, root: 38, bass: '1.1.1.131.1.1.1.151.1.1.1.131.1.1.16.15.', chords: [[0, 3, 7], [-1, 2, 6], [-2, 1, 5], [-1, 2, 6]], lead: '13...15.13.12...10.12.13...10.8...10.12.', hat: 'x.x.x.x.x.x.x.xx', kick: 'x..x..x.x..x..x.', snare: '....x.......x...' },
};

function parseSteps(str) {
  // numbers are 1-based semitone offsets (1 -> 0 semitones); '.' is a rest. Multi-digit numbers allowed.
  const out = []; let i = 0;
  while (i < str.length) {
    if (str[i] === '.') { out.push(0); i++; continue; }
    let j = i; while (j < str.length && j - i < 2 && /[0-9]/.test(str[j])) j++;
    out.push(parseInt(str.slice(i, j), 10)); i = j;
  }
  out.length = 32; for (let k = 0; k < 32; k++) if (!out[k]) out[k] = 0; // always 2 bars of 16th steps
  return out;
}

export class AudioSystem {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null; this.master = null; this.musicGain = null; this.sfxGain = null;
    this.track = null; this.timer = null; this.step = 0; this.nextTime = 0; this.noiseBuf = null;
    this.lastSfx = {};
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.musicGain = this.ctx.createGain(); this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.master); this.sfxGain.connect(this.master); this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.5; this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.pendingTrack) { const t = this.pendingTrack; this.pendingTrack = null; this.music(t); }
  }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.settings.master; this.musicGain.gain.value = this.settings.music * 0.5; this.sfxGain.gain.value = this.settings.sfx;
  }

  // ---------------------------------------------------------------- primitives
  _env(g, t, a, d, peak = 1, end = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
  tone(type, f0, f1, dur, vol = 0.3, delay = 0, dest = null, a = 0.005) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this._env(g, t, a, dur, vol); o.connect(g); g.connect(dest || this.sfxGain); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol = 0.3, { type = 'lowpass', f0 = 2000, f1 = 400, q = 1, delay = 0, a = 0.003 } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain(); this._env(g, t, a, dur, vol); s.connect(fl); fl.connect(g); g.connect(this.sfxGain); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  sfx(name, v = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.lastSfx[name] && now - this.lastSfx[name] < 0.025) return; // avoid stacking identical sounds in one tick
    this.lastSfx[name] = now;
    switch (name) {
      case 'light': this.noise(0.09, 0.45 * v, { type: 'bandpass', f0: 2600, f1: 900, q: 0.8 }); this.tone('square', 220, 90, 0.08, 0.22 * v); break;
      case 'heavy': this.noise(0.22, 0.7 * v, { type: 'lowpass', f0: 2200, f1: 200 }); this.tone('sine', 150, 40, 0.28, 0.7 * v); this.tone('square', 120, 50, 0.12, 0.25 * v); break;
      case 'block': this.tone('square', 520, 380, 0.06, 0.2); this.tone('triangle', 900, 700, 0.1, 0.18, 0.01); this.noise(0.05, 0.2, { type: 'highpass', f0: 3000, f1: 3000 }); break;
      case 'whoosh': this.noise(0.18, 0.2, { type: 'bandpass', f0: 500, f1: 2400, q: 1.2, a: 0.06 }); break;
      case 'jump': this.noise(0.12, 0.1, { type: 'bandpass', f0: 300, f1: 1200, q: 1, a: 0.04 }); break;
      case 'land': this.tone('sine', 110, 50, 0.1, 0.3); this.noise(0.08, 0.15, { type: 'lowpass', f0: 800, f1: 200 }); break;
      case 'seed': this.tone('square', 900, 300, 0.07, 0.16); this.tone('triangle', 1300, 500, 0.05, 0.1); break;
      case 'cannon': this.tone('sawtooth', 200, 50, 0.3, 0.35); this.noise(0.3, 0.45, { type: 'lowpass', f0: 3000, f1: 200, a: 0.01 }); break;
      case 'brine': this.noise(0.45, 0.4, { type: 'bandpass', f0: 3500, f1: 1800, q: 0.7, a: 0.03 }); break;
      case 'fire': this.noise(0.4, 0.38, { type: 'bandpass', f0: 1400, f1: 500, q: 0.6, a: 0.02 }); this.tone('sawtooth', 90, 60, 0.3, 0.12); break;
      case 'explosion': this.noise(0.9, 0.9, { type: 'lowpass', f0: 3500, f1: 80, a: 0.005 }); this.tone('sine', 90, 25, 0.8, 0.9); break;
      case 'splash': this.noise(0.35, 0.45, { type: 'bandpass', f0: 2500, f1: 700, q: 0.6, a: 0.01 }); this.tone('sine', 400, 120, 0.15, 0.2); break;
      case 'super': this.tone('sawtooth', 120, 880, 0.6, 0.35, 0, null, 0.05); this.tone('square', 60, 440, 0.6, 0.2); this.noise(0.5, 0.3, { type: 'highpass', f0: 800, f1: 6000, a: 0.2 }); this.tone('triangle', 1760, 1760, 0.5, 0.2, 0.55); break;
      case 'ko': this.tone('sawtooth', 400, 40, 1.0, 0.45); this.sfx('explosion'); break;
      case 'round': this.tone('square', 440, 440, 0.12, 0.25); this.tone('square', 660, 660, 0.18, 0.25, 0.14); break;
      case 'fight': this.tone('sawtooth', 220, 220, 0.5, 0.4); this.tone('sawtooth', 330, 330, 0.5, 0.35); this.tone('sawtooth', 440, 440, 0.5, 0.3); this.noise(0.3, 0.3, { type: 'highpass', f0: 3000, f1: 3000 }); break;
      case 'ui_move': this.tone('square', 660, 660, 0.04, 0.1); break;
      case 'ui_ok': this.tone('square', 520, 520, 0.07, 0.15); this.tone('square', 780, 780, 0.12, 0.15, 0.07); break;
      case 'ui_back': this.tone('square', 400, 280, 0.1, 0.14); break;
      case 'clang': this.tone('square', 180, 160, 0.5, 0.4); this.tone('triangle', 540, 500, 0.6, 0.3); this.noise(0.1, 0.5, { type: 'highpass', f0: 2000, f1: 2000 }); break;
      case 'blender': for (let i = 0; i < 10; i++) this.tone('sawtooth', 160 + i * 14, 420 + i * 22, 0.16, 0.12, i * 0.16); this.noise(1.6, 0.25, { type: 'bandpass', f0: 1800, f1: 2600, q: 0.5, a: 0.2 }); break;
      case 'glug': this.tone('sine', 300, 120, 0.12, 0.3); this.tone('sine', 360, 140, 0.12, 0.25, 0.12); this.tone('sine', 280, 100, 0.14, 0.25, 0.26); break;
      case 'tick': this.tone('square', 1000, 1000, 0.02, 0.1); break;
      case 'win': for (const [i, n] of [60, 64, 67, 72].entries()) this.tone('square', NOTE(n), NOTE(n), 0.3, 0.2, i * 0.12); break;
      default: break;
    }
  }

  handleEvents(events, match) {
    for (const e of events) {
      switch (e.type) {
        case 'hit': this.sfx(e.spark === 'brine' ? 'splash' : e.spark === 'fire' ? 'fire' : e.big ? 'heavy' : 'light'); if (e.big && e.spark === 'fire') this.sfx('heavy'); break;
        case 'block': this.sfx('block'); break;
        case 'move': {
          const mv = e.id;
          if (mv === 'sp_n') this.sfx(match.fighters[e.slot].charId === 'habanero' ? 'cannon' : 'seed');
          else if (mv === 'sp_d') this.sfx(match.fighters[e.slot].charId === 'dillin' ? 'brine' : 'fire');
          else if (e.kind !== 'special' && e.kind !== 'super') this.sfx('whoosh');
          else if (mv === 'sp_f' || mv === 'sp_u') this.sfx('whoosh');
          break;
        }
        case 'projectile': if (e.kind === 'seed') this.sfx('seed'); break;
        case 'jump': this.sfx('jump'); break;
        case 'land': this.sfx('land'); break;
        case 'knockdown': this.sfx('land'); break;
        case 'ko': this.sfx('ko'); break;
        case 'super': this.sfx('super'); break;
        case 'round': this.sfx('round'); break;
        case 'fight': this.sfx('fight'); break;
        case 'clash': this.sfx('block'); break;
        case 'fx':
          if (e.name === 'brineFinale') this.sfx('splash'); else if (e.name === 'pepperBlast') this.sfx('explosion');
          else if (e.name === 'firestorm') this.sfx('fire'); else if (e.name === 'gadget') this.sfx('block');
          else if (e.name === 'brineSpray') this.sfx('brine'); else if (e.name === 'capsaicinCloud' || e.name === 'flameTrail' || e.name === 'flameRise') this.sfx('fire');
          else if (e.name === 'seedVolley') this.sfx('seed');
          break;
        default: break;
      }
    }
  }

  // ---------------------------------------------------------------- music
  music(name) {
    if (!this.ctx) { this.pendingTrack = name; return; }
    if (this.track === name) return;
    this.track = name;
    clearInterval(this.timer); this.timer = null;
    if (!name || !TRACKS[name]) return;
    const T = TRACKS[name];
    this.pat = { bass: parseSteps(T.bass), lead: parseSteps(T.lead), T };
    this.step = 0; this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this._schedule(), 30);
  }
  _schedule() {
    const c = this.ctx; if (!c || !this.pat) return;
    const { T, bass, lead } = this.pat, stepDur = 60 / T.bpm / 4;
    while (this.nextTime < c.currentTime + 0.15) {
      const s = this.step, t = this.nextTime, i16 = s % 16;
      const b = bass[s % bass.length], l = lead[s % lead.length];
      if (b) this._note('sawtooth', NOTE(T.root + b - 1), t, stepDur * 1.8, 0.35, 600);
      if (l) this._pluck(NOTE(T.root + 24 + l - 1), t, stepDur * 3);
      if (T.hat[i16] === 'x') this._hat(t);
      if (T.kick[i16] === 'x') this._kick(t);
      if (T.snare[i16] === 'x') this._snare(t);
      if (i16 === 0 || i16 === 8 || (i16 === 6 && (s >> 4) % 2)) { const ch = T.chords[(s >> 3) % T.chords.length]; for (const n of ch) this._stab(NOTE(T.root + 12 + n), t, stepDur * 2); }
      this.step++; this.nextTime += stepDur;
    }
  }
  _note(type, f, t, dur, vol, cutoff) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cutoff;
    g.gain.setValueAtTime(vol * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(fl); fl.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + dur + 0.02);
  }
  _stab(f, t, dur) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(2400, t); fl.frequency.exponentialRampToValueAtTime(500, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(fl); fl.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + dur + 0.02); }
  _pluck(f, t, dur) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'square'; o.frequency.value = f; lfo.frequency.value = 9; lg.gain.value = f * 0.01; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musicGain); o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
  }
  _kick(t) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + 0.2); }
  _snare(t) { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500; const g = c.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13); s.connect(f); f.connect(g); g.connect(this.musicGain); s.start(t, Math.random()); s.stop(t + 0.15); }
  _hat(t) { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); s.connect(f); f.connect(g); g.connect(this.musicGain); s.start(t, Math.random()); s.stop(t + 0.06); }

  // ---------------------------------------------------------------- voice
  say(text, voice = {}) {
    if (!this.settings.voice || typeof speechSynthesis === 'undefined' || !text) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/[*_]/g, ''));
      u.pitch = voice.pitch ?? 1; u.rate = voice.rate ?? 1; u.volume = Math.min(1, this.settings.master * this.settings.sfx + 0.1);
      const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
      if (vs.length) u.voice = vs[(voice.pick ?? 0) % vs.length];
      speechSynthesis.speak(u);
    } catch (e) { /* voice unavailable */ }
  }
  stopVoice() { try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
}

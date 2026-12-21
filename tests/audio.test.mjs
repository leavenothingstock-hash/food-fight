import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['combat', 'audio'].map(name =>
  readFileSync(new URL('../playtest/' + name + '.js', import.meta.url), 'utf8')).join('\n');

function setup() {
  const played = [], created = [], stopped = [];
  const document = { hidden: false };
  class AudioContext {
    constructor() { created.push(this); }
    async resume() { this.state = 'running'; }
    async close() { this.state = 'closed'; }
    createBuffer(channels, length, rate) {
      const samples = new Float32Array(length);
      return { getChannelData: () => samples, duration: length / rate };
    }
    createBufferSource() {
      return {
        connect() {},
        start() { played.push(this.buffer); },
        stop() { stopped.push(this.buffer); },
      };
    }
  }
  const { audio, fight } = runInNewContext(source + '\n({audio:createFightAudio(),fight:createFight()})',
    { document, AudioContext });
  return { audio, fight, document, played, created, stopped };
}

test('no autoplay, mute stops all sources, hidden hits stay silent and sound is optional', async () => {
  const { audio, fight, document, played, created, stopped } = setup();
  audio.start();
  audio.track(fight);
  assert.equal(created.length, 0);
  assert.equal(await audio.enable(), true);
  audio.track(fight);
  document.hidden = true;
  fight.fighters[0].hp = 10;
  audio.track(fight);
  document.hidden = false;
  audio.track(fight);
  assert.equal(played.length, 1);
  audio.start();
  audio.disable();
  assert.deepEqual(stopped, played);
  assert.equal(created[0].state, 'closed');
  assert.equal(await audio.enable(), true);
  assert.equal(created.length, 2);
  const missing = runInNewContext(source + '\ncreateFightAudio()');
  assert.equal(await missing.enable(), false);
});

test('an interrupted device wakes on the next press, unless the player muted it', async () => {
  const { audio, fight, document, played, created } = setup();
  audio.wake();
  assert.equal(created.length, 0, 'A silent cabinet never opens audio by itself');
  await audio.enable();
  const [context] = created;
  let resumes = 0;
  context.resume = async function () { resumes++; this.state = 'running'; };
  audio.wake();
  assert.equal(resumes, 0);
  // iOS reports interrupted, not suspended, after a phone call.
  context.state = 'interrupted';
  document.hidden = true;
  audio.wake();
  assert.equal(resumes, 0);
  document.hidden = false;
  audio.wake();
  await null;
  audio.track(fight);
  fight.fighters[0].hp = 10;
  audio.track(fight);
  assert.equal(resumes, 1);
  assert.equal(played.length, 2);
  context.state = 'suspended';
  context.resume = async () => { resumes++; throw Error('not allowed yet'); };
  audio.start();
  assert.equal(resumes, 2);
  audio.disable();
  audio.wake();
  assert.equal(resumes, 2);
});

test('skipped impact ticks play one cue per action, with distinct projectiles, guards and endings', async () => {
  const { audio, fight, played } = setup();
  await audio.enable();
  const [a, b] = fight.fighters;
  audio.track(fight);
  for (const attack of ['light', 'heavy', 'low', 'sweep', 'overhead', 'special']) {
    a.t = b.t = 1;
    a.attack = b.attack = attack;
    audio.track(fight);
    a.t = b.t = 20;
    const count = played.length;
    audio.track(fight);
    audio.track(fight);
    assert.equal(played.length, count + 2);
    if (attack === 'special') assert.notEqual(played.at(-2), played.at(-1));
  }
  b.hp -= 7;
  audio.track(fight);
  b.hp -= 2;
  b.block = true;
  audio.track(fight);
  assert.notEqual(played.at(-2), played.at(-1));
  const count = played.length;
  fight.waiting = true;
  audio.track(fight);
  fight.waiting = false;
  b.hp -= 5;
  audio.track(fight);
  assert.equal(played.length, count);
  a.score = 1;
  audio.track(fight);
  a.score = 2;
  fight.ended = true;
  audio.track(fight);
  assert.equal(played.length, count + 2);
  assert.notEqual(played.at(-2), played.at(-1));
  for (const buffer of played) {
    const peak = buffer.getChannelData(0).reduce((n, x) => Math.max(n, Math.abs(x)), 0);
    assert.ok(peak > .01 && peak < 1);
  }
});

test('each signature attack plays its own sound once across skipped snapshots', async () => {
  const { audio, fight, played } = setup();
  await audio.enable();
  audio.track(fight);
  const sounds = new Set();
  for (const [seat, attack] of [[0, 'blast'], [0, 'dive'], [1, 'uppercut'], [1, 'surge']]) {
    const fighter = fight.fighters[seat];
    const before = played.length;
    fighter.attack = attack;
    fighter.t = 9;
    audio.track(fight);
    assert.equal(played.length, before);
    fighter.t = 13;
    audio.track(fight);
    fighter.t = 16;
    audio.track(fight);
    assert.equal(played.length, before + 1);
    const sound = played.at(-1);
    const peak = sound.getChannelData(0).reduce((n, x) => Math.max(n, Math.abs(x)), 0);
    assert.ok(peak > .01 && peak < 1);
    sounds.add(sound);
  }
  assert.equal(sounds.size, 4);
});

test('combo chimes skip the opening hit, duplicate frames and old hits on reconnect', async () => {
  const { audio, fight, played } = setup();
  await audio.enable();
  audio.track(fight);
  const before = played.length;
  const attacker = fight.fighters[1];
  attacker.combo = 1;
  audio.track(fight);
  assert.equal(played.length, before);
  attacker.combo = 2;
  audio.track(fight);
  audio.track(fight);
  assert.equal(played.length, before + 1);
  audio.silence();
  attacker.combo = 3;
  audio.track(fight);
  assert.equal(played.length, before + 1);
  attacker.combo = 4;
  audio.track(fight);
  assert.equal(played.length, before + 2);
});

test('filling the meter chimes once and skips training, duplicate frames and rejoin', async () => {
  const { audio, fight, played } = setup();
  await audio.enable();
  const [a] = fight.fighters;
  const before = played.length;
  a.meter = 99;
  audio.track(fight);
  audio.track(fight);
  assert.equal(played.length, before);
  a.meter = 100;
  audio.track(fight);
  audio.track(fight);
  assert.equal(played.length, before + 1);
  a.meter = 0;
  audio.track(fight);
  fight.training = {};
  a.meter = 100;
  audio.track(fight);
  fight.training = undefined;
  fight.waiting = true;
  audio.track(fight);
  fight.waiting = false;
  audio.track(fight);
  assert.equal(played.length, before + 1);
});

test('each ultimate cues its charge and three pulses across skipped frames and can be interrupted', async () => {
  const { audio, fight, played } = setup();
  const moves = runInNewContext(source + '\nFIGHT_ULTIMATES');
  await audio.enable();
  audio.track(fight);
  const pulses = new Set();
  for (const [id, attack] of ['license', 'scoville'].entries()) {
    const f = fight.fighters[id];
    f.attack = attack;
    for (const tick of [2, ...moves[attack].phases.map(phase => phase.t + 1)]) {
      const before = played.length;
      f.t = tick;
      audio.track(fight);
      audio.track(fight);
      assert.equal(played.length, before + 1);
      const sound = played.at(-1);
      const peak = sound.getChannelData(0).reduce((max, x) => Math.max(max, Math.abs(x)), 0);
      assert.ok(peak > .01 && peak < .5);
      pulses.add(sound);
    }
    f.t = 0;
    f.attack = '';
    audio.track(fight);
    f.attack = attack;
    f.t = 3;
    audio.track(fight);
    const count = played.length;
    f.attack = '';
    f.t = 0;
    audio.track(fight);
    assert.equal(played.length, count);
  }
  assert.equal(pulses.size, 8);
});

test('a second jab and a three-hit combo have audible feedback', async () => {
  const { audio, fight, played } = setup();
  await audio.enable();
  const [a] = fight.fighters;
  audio.track(fight);
  a.attack = 'light';
  a.t = 8;
  audio.track(fight);
  const jab = played.at(-1);
  a.t = 3;
  audio.track(fight);
  a.t = 7;
  a.combo = 2;
  audio.track(fight);
  assert.equal(played.at(-2), jab);
  const pair = played.at(-1);
  a.combo = 3;
  audio.track(fight);
  assert.notEqual(played.at(-1), pair);
});

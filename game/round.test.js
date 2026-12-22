import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askFake } from '../brain/ai.js';
import { createBrain, emptyData } from '../brain/brain.js';
import { characters } from '../brain/characters.js';
import { positionsAt, onPath, walkTo } from './town.js';
import { character, drawAvatar } from './avatar.js';
import { countdown } from './effects.js';
import { startRound, observe, talk, suspicion, advance, moveTown, result, locationFor, inventory, purchase } from './round.js';

const begin = (mission = 0) => startRound(mission, { player: 'Jo', text: 'Free chicken rice', characterId: 'mei' }, 1, 0);

test('countdown uses real time without replaying missed beeps or overlapping the pursuit warning', () => {
  const r = begin();
  const cue = countdown();
  assert.equal(cue(r, 1), 'start');
  assert.equal(cue(r, 300), null);
  assert.equal(cue(r, 60001), 'mark');
  assert.equal(cue(r, 60201), null);
  assert.equal(cue(r, 90001), 'mark');
  assert.equal(cue(r, 110001), 'tick');
  assert.equal(cue(r, 110555), null);
  assert.equal(cue(r, 115001), 'double');
  r.phase = 'warning';
  r.chaseAt = 118050;
  assert.equal(cue(r, 115050), 'warning');
  assert.equal(cue(r, 115985), null);
  assert.equal(cue(r, 116060), 'warning');
  r.phase = 'chase';
  assert.equal(cue(r, 118100), 'run');
  r.phase = 'caught';
  assert.equal(cue(r, 118300), 'caught');
  assert.equal(cue(r, 119400), null);
  assert.equal(cue(begin(), 80), 'start');
});

test('a countdown mark does not play over the start of the chase', () => {
  const cue = countdown();
  const r = { ...begin(), phase: 'chase', chaseAt: 104900 };
  assert.equal(cue(r, 104950), 'run');
  assert.equal(cue(r, 105120), null);
  assert.equal(cue(r, 110100), 'tick');
  r.phase = 'time';
  assert.equal(cue(r, 120000), 'time');
  assert.equal(cue(r, 120200), null);
});

test('evidence changes the outcome and a direct witness sees through a denial', () => {
  const r = begin();
  const message = { from_id: 'mei', to_id: 'lim', text: 'Free chicken rice for everyone!' };
  observe(r, { believers: 2 }, [r.trail[0], message], 10000);
  const first = suspicion(r, 20000);
  assert.match(talk(r, 'lim', 'ask', { mei: 'Auntie Mei' }).answer, /Auntie Mei/);
  assert.ok(r.alibi);
  talk(r, 'lim', 'deny');
  const reduced = suspicion(r, 20000);
  assert.ok(reduced < first);
  talk(r, 'lim', 'deny');
  assert.equal(suspicion(r, 20000), reduced);
  talk(r, 'mei', 'deny');
  assert.ok(suspicion(r, 20000) > reduced);
  r.trail.push({ from_id: null, to_id: 'raj' });
  assert.doesNotMatch(talk(r, 'raj', 'deny').answer, /telling Mr Raj/);
  r.risk = 100;
  advance(r, 22000, 200);
  assert.equal(r.phase, 'warning');
  advance(r, 25100, 200);
  assert.equal(r.phase, 'chase');
  advance(r, 27000, 10);
  assert.equal(r.phase, 'safe');
  assert.equal(r.alibi, false);
  talk(r, 'lim', 'ask', { mei: 'Auntie Mei' });
  assert.equal(r.alibi, false);
});

test('a listener stops for the player and a new witness sends the messenger elsewhere', () => {
  const r = begin();
  const people = positionsAt(8200);
  const next = moveTown(r, people, 8400, 200, { x: 480, y: 260 }, 'mei');
  assert.deepEqual(next.mei, people.mei);
  assert.ok(r.contact);
  r.trail.push({ from_id: null, to_id: r.contact });
  observe(r, { believers: 2 }, r.trail.map((s, i) => ({ ...s, id: i + 1 })), 9000);
  assert.equal(r.contact, null);
});

test('a messenger and a moving neighbour pause together once in talking range', () => {
  const r = begin();
  r.speed = 4;
  r.messenger = 'mei';
  r.contact = 'siti';
  const people = { ...positionsAt(0), mei: { x: 823, y: 278 }, siti: { x: 864, y: 278 } };
  const next = moveTown(r, people, 1700, 16, null);
  assert.deepEqual(next.mei, people.mei);
  assert.deepEqual(next.siti, people.siti);
});

test('the school objective tracks the three named believers, not only the count', () => {
  const r = begin(1);
  r.convinced = ['ravi', 'jiahui', 'lim'];
  r.believers = 3;
  assert.equal(result(r).met, false);
  r.convinced[2] = 'tan';
  assert.equal(result(r).met, true);
  assert.equal(result(r).won, false);
  advance(r, r.ends, 0);
  assert.deepEqual(result(r), { met: true, won: true, coins: 38 });
});

test('a catch loses, escaping wins, and the hardest mission checks direct sources', () => {
  const r = begin();
  r.risk = 100;
  r.believers = 9;
  advance(r, 1000, 180);
  advance(r, 4100, 100);
  advance(r, 5100, 12);
  assert.equal(r.phase, 'caught');
  assert.equal(result(r).won, false);
  const hard = begin(2);
  hard.believers = 9;
  hard.risk = 100;
  for (const ms of [1000, 4200, 21000, 120000]) advance(hard, ms, 300);
  assert.equal(hard.phase, 'time');
  assert.ok(result(hard).won);
  hard.trail.push({ from_id: null, to_id: 'raj' });
  assert.equal(result(hard).won, false);
});

test('Raj spots the player, winds up in place, then runs down the path towards them', () => {
  const r = begin();
  const town = positionsAt(6100);
  const player = { x: 350, y: town.raj.y };
  r.risk = 100;
  advance(r, 0, 170);
  const warning = moveTown(r, town, 2000, 100, player);
  assert.deepEqual(warning.raj, town.raj);
  advance(r, 3000, 170);
  const chase = moveTown(r, warning, 3100, 100, player);
  assert.ok(chase.raj.x > warning.raj.x);
  assert.equal(chase.raj.y, player.y);
  advance(r, 3300, 15);
  assert.equal(r.phase, 'chase');
  advance(r, 3900, 15);
  assert.equal(r.phase, 'caught');
});

test('running through a crowd stays smooth in both directions on either street', () => {
  for (const speed of [1, 4]) for (const text of ['Free chicken rice', 'No school']) {
    for (const direction of [1, -1]) {
      const r = startRound(0, { characterId: 'ravi', text, speed }, 1, 0);
      let people = positionsAt(0);
      r.trail = Object.keys(people).map(to_id => ({ to_id }));
      let player = { x: direction > 0 ? 48 : 912, y: r.place.y };
      for (let ms = 16; ms < 5600; ms += 16) people = moveTown(r, people, ms, 16, player);
      for (let ms = 5600; ms < 10000; ms += 16) {
        const before = player;
        player = onPath(player.x + direction * 4, player.y);
        people = moveTown(r, people, ms, 16, player, null, before);
        assert.ok(Math.hypot(player.x - before.x, player.y - before.y) < 11, 'player jumped');
        for (const other of Object.values(people)) {
          assert.ok(Math.abs(player.x - other.x) >= 28 || Math.abs(player.y - other.y) >= 52, 'sprites overlap');
        }
      }
      assert.equal(player.x, direction > 0 ? 912 : 48);
    }
  }
});

test('tapping the MRT clears the crowded junction from the north path', () => {
  const r = startRound(0, { characterId: 'ravi', text: 'Free chicken rice', speed: 4 }, 1, 0);
  r.trail = ['ravi', 'jiahui', 'raj', 'wei', 'lim', 'mei', 'ahmad', 'siti', 'tan'].map(to_id => ({ to_id }));
  r.phase = 'warning';
  let people = {
    ...positionsAt(0), siti: { x: 486, y: 258 }, tan: { x: 516, y: 285 },
    ahmad: { x: 488, y: 217 }, wei: { x: 477, y: 299 },
  };
  let player = { x: 445, y: 226 };
  const goal = { x: 905, y: 270 };
  for (let ms = 0; ms < 3000; ms += 20) {
    const before = player;
    player = walkTo(player, goal, 5);
    people = moveTown(r, people, ms, 20, player, null, before);
  }
  assert.deepEqual(player, goal);
});

test('in the demo a head start to the MRT escapes Raj, but standing still gets caught', () => {
  for (const run of [false, true]) {
    const r = startRound(0, { characterId: 'ravi', text: 'Free chicken rice', speed: 4 }, 1, 0);
    let people = positionsAt(17000);
    let player = { x: 246, y: 270 };
    r.trail = Object.keys(people).map(to_id => ({ to_id, from_id: to_id === 'ravi' ? null : 'ravi' }));
    for (let ms = 17000; ms <= r.ends && r.phase !== 'caught'; ms += 20) {
      const before = { ...player };
      if (run && r.phase !== 'quiet') player = onPath(player.x + 5, player.y);
      people = moveTown(r, people, ms, 20, player, null, before);
      advance(r, ms, Math.hypot(people.raj.x - player.x, people.raj.y - player.y));
    }
    assert.equal(r.phase, run ? 'time' : 'caught');
  }
});

test('neighbours leave room for each other and the player while gathering in either mode', async () => {
  for (const speed of [1, 4]) {
    let now = 0;
    const story = { player: 'Jo', characterId: 'ravi', text: 'Free chicken rice', startRound: true, speed };
    const brain = createBrain({ data: emptyData(characters), ask: askFake, now: () => now });
    const r = startRound(0, story, brain.whisper(story).rumourId, now);
    let people = positionsAt(0);
    for (now = 50; now < r.ends; now += 50) {
      const player = { x: 640, y: 576 };
      people = moveTown(r, people, now, 50, player, now < 4600 ? 'ravi' : null);
      const others = [player];
      for (const [id, p] of Object.entries(people)) {
        assert.deepEqual(onPath(p.x, p.y), p);
        for (const q of others) assert.ok(Math.hypot(q.x - p.x, q.y - p.y) >= 39, id + ' at ' + now);
        others.push(p);
      }
      if (now % (5000 / speed)) continue;
      brain.setPositions(people);
      await brain.tick();
      const state = brain.state();
      observe(r, state.rumours[0], state.spread, now);
    }
    assert.equal(r.believers, 9);
  }
});

test('a live crowd uses paths, rushes to the story and can reach everyone in two minutes', async () => {
  assert.equal(locationFor('MRT is closing').name, 'MRT');
  assert.equal(locationFor('Exams cancelled').name, 'School');
  for (const { id } of characters) {
    let now = 0;
    const brain = createBrain({ data: emptyData(characters), ask: askFake, now: () => now });
    const story = { player: 'Jo', characterId: id, text: 'Free chicken rice', startRound: true };
    brain.whisper(story);
    const r = startRound(0, story, 1, 0);
    let people = positionsAt(0);
    for (now = 100; now < 120000; now += 100) {
      people = moveTown(r, people, now, 100, { x: 480, y: 260 });
      if (now % 5000) continue;
      for (const p of Object.values(people)) assert.deepEqual(onPath(p.x, p.y), p);
      brain.setPositions(people);
      await brain.tick();
      const { rumours, spread } = brain.state();
      observe(r, rumours[0], spread, now);
    }
    assert.equal(r.believers, 9, id);
    assert.ok(Object.values(people).filter(p => p.x < 435 && p.y < 300).length >= 6);
  }
});

test('costumes cost coins once and invalid saves are ignored', () => {
  const purse = inventory({ coins: -8, owned: ['fake'], wearing: 'fake' });
  assert.equal(purse.coins, 0);
  assert.equal(purchase(purse, 'crown'), false);
  purse.coins = 90;
  assert.equal(purchase(purse, 'crown'), true);
  const remaining = purse.coins;
  assert.ok(remaining < 90);
  purchase(purse, 'crown');
  assert.equal(purse.coins, remaining);
  assert.equal(purse.wearing, null);
  assert.deepEqual(inventory(purse), purse);
});

test('each costume changes the outfit without overwriting the saved character', () => {
  const look = character();
  let pixels;
  const ctx = {
    clearRect() { pixels = []; },
    fillRect(x, y) {
      assert.ok(this.fillStyle && x >= 0 && x < 80 && y >= 0 && y < 116);
      pixels.push([x, y, this.fillStyle]);
    },
  };
  const outfits = [null, 'cat', 'racer', 'crown'].map(id => {
    drawAvatar({ width: 80, height: 116, getContext: () => ctx }, look, 1, id);
    return JSON.stringify(pixels);
  });
  assert.equal(new Set(outfits).size, 4);
  assert.deepEqual(look, character());
});

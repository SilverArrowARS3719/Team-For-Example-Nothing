import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askFake } from '../brain/ai.js';
import { createBrain, emptyData } from '../brain/brain.js';
import { characters } from '../brain/characters.js';
import { positionsAt, onPath } from './town.js';
import { character, drawAvatar } from './avatar.js';
import { startRound, observe, talk, suspicion, advance, moveTown, result, locationFor, inventory, purchase } from './round.js';

const begin = (mission = 0) => startRound(mission, { player: 'Jo', text: 'Free chicken rice', characterId: 'mei' }, 1, 0);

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

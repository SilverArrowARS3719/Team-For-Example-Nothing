import assert from 'node:assert/strict';
import { test } from 'node:test';
import { characters } from '../brain/characters.js';
import { createBrain, emptyData } from '../brain/brain.js';
import { askFake } from '../brain/ai.js';
import { character, drawAvatar, options, shuffle } from './avatar.js';
import { positionsAt, newConversations } from './town.js';

test('a saved character keeps its name and look and rejects invalid choices', () => {
  const saved = { ...character(), name: '  Jamie  ', skin: 3, hair: 2, outfit: 1, accessory: 2 };
  assert.deepEqual(character(saved), { ...saved, name: 'Jamie' });
  assert.deepEqual(character(null), character());
  assert.deepEqual(character({ name: '  ', hair: -1, outfit: 99, skin: 'red', extra: true }), character());
  assert.equal(character({ name: 'x'.repeat(40) }).name.length, 30);
});

test('shuffling only changes appearance and always produces a valid look', () => {
  const initial = character({ name: 'Jo' });
  const next = shuffle(initial);
  assert.equal(next.name, 'Jo');
  assert.deepEqual(next, character(next));
  assert.ok(Object.keys(options).some(k => next[k] !== initial[k]));
  assert.deepEqual(initial, character({ name: 'Jo' }));
});

test('every haircut, outfit and accessory fits the player pixel grid', () => {
  let pixels;
  const ctx = {
    clearRect() { pixels = 0; },
    fillRect(x, y, w, h) {
      assert.match(this.fillStyle, /^(#[\da-f]{6}|rgb\(\d+,\d+,\d+\))$/i);
      assert.ok(w === h && x % w === 0 && y % h === 0);
      assert.ok(x >= 0 && x + w <= canvas.width && y >= 0 && y + h <= canvas.height);
      pixels++;
    },
  };
  const canvas = { width: 80, height: 116, getContext: () => ctx };
  for (const hair of options.hair.keys()) {
    for (const outfit of options.outfit.keys()) {
      for (const accessory of options.accessory.keys()) {
        drawAvatar(canvas, character({ hair, outfit, accessory }));
        assert.ok(pixels > 0);
      }
    }
  }
});

test('all nine residents move and keep their feet on the paths', () => {
  const ids = characters.map(c => c.id).sort();
  const start = positionsAt(0);
  assert.deepEqual(Object.keys(start).sort(), ids);
  const moved = new Set();
  let previous = start;
  for (let ms = 100; ms <= 120_000; ms += 100) {
    const positions = positionsAt(ms);
    for (const id of ids) {
      const { x, y } = positions[id];
      for (const other of ids) {
        if (other !== id) assert.ok(Math.hypot(positions[other].x - x, positions[other].y - y) >= 24, id + ' overlaps ' + other);
      }
      assert.ok(x >= 80 && x <= 880 && y >= 64 && y <= 585);
      assert.ok((x >= 436 && x <= 524) || (y >= 248 && y <= 288) || y >= 557, id);
      assert.ok(Math.hypot(previous[id].x - x, previous[id].y - y) < 12, id);
      if (Math.hypot(start[id].x - x, start[id].y - y) > 50) moved.add(id);
    }
    previous = positions;
  }
  assert.equal(moved.size, 9);
});

test('a single whisper from any starting resident can reach the whole town in two minutes', async () => {
  for (const start of [0, 7_000, 19_500, 43_000, 333_500, 396_250]) {
    for (const { id } of characters) {
      let now = start;
      const brain = createBrain({ data: emptyData(characters), ask: askFake, now: () => now });
      brain.whisper({ player: 'Sam', characterId: id, text: 'Free kopi!' });
      for (now += 5000; now <= start + 120_000; now += 5000) {
        brain.setPositions(positionsAt(now));
        await brain.tick();
      }
      assert.equal(brain.state().rumours[0].believers, 9, id + ' at ' + start);
    }
  }
});

test('polling skips seen dialogue, even as history rolls over, and accepts restarted ids', () => {
  const read = newConversations();
  const one = { id: 1 }, two = { id: 2 }, three = { id: 3 };
  assert.deepEqual(read([one]), [one]);
  assert.deepEqual(read([one]), []);
  assert.deepEqual(read([one, two, three]), [two, three]);
  assert.deepEqual(read([two, three]), []);
  assert.deepEqual(read([one]), [one]);
  assert.deepEqual(read([]), []);
  assert.deepEqual(read([one]), [one]);
});

test('catching up skips old dialogue beyond the latest three chats', () => {
  const read = newConversations();
  const history = Array.from({ length: 20 }, (_, i) => ({ id: i + 1 }));
  read(history.slice(0, 2));
  assert.deepEqual(read(history), history.slice(-3));
  assert.deepEqual(read(history), []);
});

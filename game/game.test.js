import assert from 'node:assert/strict';
import { test } from 'node:test';
import { characters } from '../brain/characters.js';
import { createBrain, emptyData } from '../brain/brain.js';
import { askFake } from '../brain/ai.js';
import { character, drawAvatar, options, shuffle } from './avatar.js';
import { walking } from './effects.js';
import { positionsAt, newConversations, onPath, walkTo, beside, makeRoom } from './town.js';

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

test('walking alternates two strides and returns to the same standing pose', () => {
  let pixels;
  const ctx = {
    clearRect() { pixels = []; },
    fillRect(x, y) {
      assert.ok(this.fillStyle && x >= 0 && x < 80 && y >= 0 && y < 116);
      pixels.push([x, y, this.fillStyle]);
    },
  };
  const poses = [0, 1, -1, 0].map(step => {
    drawAvatar({ width: 80, height: 116, getContext: () => ctx }, character({ hair: 4 }), step);
    return JSON.stringify(pixels);
  });
  assert.equal(new Set(poses).size, 3);
  assert.equal(poses[0], poses[3]);
});

test('a crowd settling in place cannot turn or start walking, but slow steps still add up', () => {
  const actor = { sprite: { flipX: false } };
  for (let frame = 0; frame < 60; frame++) {
    const x = frame % 2 ? 269.5 : 268.4;
    assert.equal(walking(actor, { x, y: 280 }, frame * 16), false);
    assert.equal(actor.sprite.flipX, false);
  }
  for (let frame = 1; frame <= 40; frame++) {
    const moving = walking(actor, { x: 268.4 - frame / 2, y: 280 }, 960 + frame * 10);
    if (frame >= 12) assert.ok(moving && actor.sprite.flipX);
  }
  assert.equal(walking(actor, { x: 248.4, y: 280 }, 1600), false);
  assert.ok(walking(actor, { x: 258.4, y: 280 }, 1616));
  assert.equal(actor.sprite.flipX, false);
  // A bump during the turn shouldn't flip the same stride back and forth.
  walking(actor, { x: 248.4, y: 280 }, 1632);
  assert.equal(actor.sprite.flipX, false);
  walking(actor, { x: 238.4, y: 280 }, 1776);
  assert.equal(actor.sprite.flipX, true);
});

test('walking stays on the paths and routes around buildings to a tap', () => {
  assert.deepEqual(onPath(0, 270), { x: 48, y: 270 });
  assert.deepEqual(onPath(999, 600), { x: 912, y: 594 });
  assert.deepEqual(onPath(200, 150), { x: 200, y: 234 });
  assert.deepEqual(onPath(510, 0), { x: 510, y: 144 });
  let feet = { x: 480, y: 156 };
  for (const goal of [{ x: 180, y: 266 }, { x: 780, y: 566 }, { x: 460, y: 400 }, { x: 480, y: 156 }]) {
    for (let i = 0; i < 150; i++) {
      const next = walkTo(feet, goal, 8);
      assert.ok(Math.hypot(next.x - feet.x, next.y - feet.y) <= 8.001);
      assert.deepEqual(onPath(next.x, next.y), next);
      feet = next;
    }
    assert.deepEqual(feet, goal);
  }
});

test('a small push past the kerb at the junction does not reverse a walk', () => {
  const step = walkTo({ x: 467, y: 298.3 }, { x: 235, y: 270 }, 5);
  assert.ok(step.x <= 467 && step.y <= 298);
});

test('the messenger does not keep switching sides as they approach a listener', () => {
  const mei = { x: 250, y: 266 };
  const lim = { x: 308, y: 266 };
  assert.deepEqual(beside(lim, mei, { lim, mei }), { x: 300, y: 266 });
  const ravi = { x: 300, y: 266 };
  assert.deepEqual(beside(lim, mei, { lim, mei, ravi }), { x: 200, y: 266 });
});

test('a messenger can reach the side of each moving listener from either end of town', () => {
  for (const start of [0, 10000, 17500, 24750, 38800, 56200]) {
    for (const { id } of characters) {
      for (let feet of [{ x: 48, y: 250 }, { x: 912, y: 566 }]) {
        let arrived = false;
        for (let ms = start; ms < start + 8000; ms += 40) {
          const people = positionsAt(ms);
          const listener = people[id];
          const target = beside(feet, listener, people);
          feet = walkTo(feet, target, 10);
          assert.deepEqual(onPath(feet.x, feet.y), feet);
          if (feet.x === target.x && feet.y === target.y) {
            assert.ok(Math.abs(feet.x - listener.x) >= 40);
            assert.ok(Math.hypot(feet.x - listener.x, feet.y - listener.y) <= 64);
            arrived = true;
            break;
          }
        }
        assert.ok(arrived, id + ' at ' + start);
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
        if (other !== id) assert.ok(Math.hypot(positions[other].x - x, positions[other].y - y) >= 40, id + ' overlaps ' + other);
      }
      assert.ok(x >= 80 && x <= 880 && y >= 64 && y <= 585);
      assert.deepEqual(onPath(x, y), positions[id], id);
      assert.ok(Math.hypot(previous[id].x - x, previous[id].y - y) < 12, id);
      if (Math.hypot(start[id].x - x, start[id].y - y) > 50) moved.add(id);
    }
    previous = positions;
  }
  assert.equal(moved.size, 9);
});

test('two walkers meeting head-on step around one another and continue', () => {
  const pair = { lim: { x: 110, y: 565 }, tan: { x: 310, y: 565 } };
  for (let frame = 0; frame < 120; frame++) {
    pair.lim = walkTo(pair.lim, { x: 310, y: 565 }, 3);
    pair.tan = walkTo(pair.tan, { x: 110, y: 565 }, 3);
    makeRoom(pair);
    assert.ok(Math.hypot(pair.lim.x - pair.tan.x, pair.lim.y - pair.tan.y) >= 40);
  }
  assert.equal(pair.lim.x, 310);
  assert.equal(pair.tan.x, 110);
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

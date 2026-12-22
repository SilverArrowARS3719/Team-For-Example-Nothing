import assert from 'node:assert/strict';
import { test } from 'node:test';
import { request, shared } from '../brain/demo.js';
import { countdown } from './effects.js';
import { advance, moveTown, observe, result, startRound } from './round.js';
import { positionsAt } from './town.js';

test('the hosted demo spreads a story privately in each tab and stops at the end', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 100000 });
  assert.equal(shared, false);
  const story = { characterId: 'mei', player: 'Jo', text: 'Free satay', startRound: true };
  const { rumourId } = await request('whisper', story);
  const pair = { mei: { x: 100, y: 200 }, lim: { x: 155, y: 200 } };
  await request('positions', pair);
  assert.equal((await request('state')).rumours[0].heard, 1);
  t.mock.timers.tick(5000);
  await request('positions', pair);
  const state = await request('state');
  assert.equal(state.engine, 'Demo AI');
  assert.equal(state.rumours[0].heard, 2);
  assert.equal(state.spread[1].from_id, 'mei');
  assert.equal(state.conversations.length, 1);
  const otherTab = await import('../brain/demo.js?another');
  assert.equal((await otherTab.request('state')).rumours.length, 0);
  await request('finish', { roundId: rumourId });
  assert.ok((await request('state')).round.finished);
  await request('whisper', story);
  assert.equal((await request('state')).rumours[0].heard, 1);
});

test('the 30-second demo fits a single whisper, the chase and the newspaper into one round', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 100000 });
  const { request } = await import('../brain/demo.js?fast');
  const story = { characterId: 'ravi', player: 'Jo', text: 'Free MRT rides', startRound: true, speed: 4 };
  const { rumourId } = await request('whisper', story);
  const r = startRound(2, story, rumourId, Date.now());
  assert.equal(r.ends - r.started, 30000);
  assert.equal((await request('state')).round.endsAt, r.ends);
  const cue = countdown();
  assert.equal(cue(r, r.started), 'start');
  assert.equal(cue(r, r.started + 15000), 'mark');
  assert.equal(cue(r, r.started + 25000), 'double');
  let people = positionsAt(Date.now());
  const phases = new Set();
  for (let ms = 50; ms <= 30000; ms += 50) {
    t.mock.timers.tick(50);
    people = moveTown(r, people, Date.now(), 50, { x: 480, y: 260 }, ms < 4600 ? 'ravi' : null);
    if (ms % 250 === 0) {
      const state = await request('state');
      await request('positions', people);
      observe(r, state.rumours[0], state.spread, Date.now());
    }
    advance(r, Date.now(), 100);
    phases.add(r.phase);
  }
  assert.ok(phases.has('warning') && phases.has('chase'));
  assert.equal(r.phase, 'time');
  assert.equal(result(r).won, true);
  assert.equal((await request('state')).round.finished, true);
  await request('whisper', { ...story, speed: 1 });
  assert.equal((await request('state')).round.endsAt, Date.now() + 120000);
});

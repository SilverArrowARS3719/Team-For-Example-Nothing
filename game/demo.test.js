import assert from 'node:assert/strict';
import { test } from 'node:test';
import { request, shared } from '../brain/demo.js';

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

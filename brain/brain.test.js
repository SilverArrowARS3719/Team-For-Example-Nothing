import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askFake } from './ai.js';
import { createBrain, emptyData } from './brain.js';
import { characters } from './characters.js';
import { createServer } from './server.js';

const at = (...ids) => Object.fromEntries(ids.map((id) => [id, { x: 0, y: 0 }]));

function setup(ask = askFake) {
  const t = { clock: 0, calls: [], data: emptyData(characters) };
  t.brain = createBrain({
    data: t.data,
    now: () => t.clock,
    ask: (...args) => (t.calls.push(args), ask(...args)),
  });
  t.meet = async (...ids) => {
    t.clock += 31_000;
    t.brain.setPositions(at(...ids));
    await t.brain.tick();
  };
  return t;
}
const whisper = (t, characterId = 'mei', text = 'MRT closing') => t.brain.whisper({ player: 'Sam', characterId, text });

test('a rumour spreads, records who told whom, and makes one headline at 6 believers', async () => {
  const t = setup();
  whisper(t);
  for (const id of ['lim', 'ravi', 'siti', 'tan']) await t.meet('mei', id);
  assert.equal(t.brain.state().rumours[0].headline, null);
  await t.meet('lim', 'wei');
  const { rumours, spread } = t.brain.state();
  assert.equal(rumours[0].believers, 6);
  assert.match(rumours[0].headline, /MRT closing/);
  assert.deepEqual(spread.map((s) => [s.from_id, s.to_id]), [
    [null, 'mei'], ['mei', 'lim'], ['mei', 'ravi'], ['mei', 'siti'], ['mei', 'tan'], ['lim', 'wei'],
  ]);
});

test('the AI is only called for close, rested pairs while the game is open', async () => {
  const t = setup();
  t.brain.setPositions({ mei: { x: 0, y: 0 }, lim: { x: 65, y: 0 } });
  await t.brain.tick();
  assert.equal(t.calls.length, 0, 'too far apart');
  t.brain.setPositions(at('mei', 'lim'));
  await t.brain.tick();
  await t.brain.tick();
  assert.equal(t.calls.length, 1, 'cooldown');
  t.clock += 31_000;
  await t.brain.tick();
  assert.equal(t.calls.length, 1, 'stale positions');
});

test('a tick makes at most 3 chats, never two for one character, and news goes first', async () => {
  const t = setup();
  whisper(t, 'wei');
  await t.meet(...characters.map((c) => c.id));
  assert.equal(t.calls.length, 3);
  const people = t.calls.flatMap(([a, b]) => [a.id, b.id]);
  assert.equal(new Set(people).size, 6);
  assert.ok(people.includes('wei'));
});

test('characters in a slow chat are not picked again', async () => {
  let finish;
  const t = setup(() => new Promise((resolve) => (finish = resolve)));
  t.brain.setPositions(at('mei', 'lim'));
  const slow = t.brain.tick();
  t.clock += 31_000;
  t.brain.setPositions(at('mei', 'lim', 'ravi'));
  await t.brain.tick();
  assert.equal(t.calls.length, 1);
  finish({ dialogue: [], new_memories: [], mood_change: [] });
  await slow;
});

test('losing belief in a direct whisper costs the player trust', async () => {
  const doubt = async () => ({
    dialogue: [], mood_change: [{ who: 'raj', mood: 'happy' }],
    new_memories: [{ who: 'raj', rumour_id: 1, memory: 'It was a lie', believe: 1 }],
  });
  const t = setup(doubt);
  assert.equal(whisper(t, 'raj').trust, 7);
  await t.meet('raj', 'siti');
  assert.equal(t.brain.state().characters.find((c) => c.id === 'raj').mood, 'annoyed');
  assert.deepEqual(whisper(t, 'raj', 'Free kopi'), { rumourId: 2, trust: 4, mood: 'annoyed' });
});

test('bad AI answers cannot invent sources, and a failed call does not break the loop', async () => {
  const t = setup(async () => ({
    dialogue: [], mood_change: [],
    new_memories: [
      { who: 'lim', rumour_id: 1, memory: 'x', believe: 9 },
      { who: 'mei', rumour_id: 1, memory: 'x', believe: 9 },
      { who: 'nobody', rumour_id: 0, memory: 'x', believe: 9 },
    ],
  }));
  whisper(t, 'ravi');
  await t.meet('lim', 'mei');
  assert.equal(t.data.spread.length, 1);
  assert.equal(t.data.memories.length, 1);

  const broken = setup(async () => { throw new Error('test failure'); });
  await broken.meet('lim', 'mei');
  await broken.meet('lim', 'mei');
  assert.equal(broken.calls.length, 2);
});

test('only 5 memories are sent, with one version per rumour', async () => {
  const t = setup();
  for (let i = 0; i < 8; i++) whisper(t, 'mei', `rumour ${i}`);
  await t.meet('mei', 'lim');
  const [a, , memoriesA, memoriesB] = t.calls[0];
  const sent = a.id === 'mei' ? memoriesA : memoriesB;
  assert.equal(sent.length, 5);
  assert.equal(new Set(sent.map((m) => m.rumour_id)).size, 5);
});

test('HTTP: whisper works and bad input is rejected', async (t) => {
  const { brain } = setup();
  const server = createServer(brain).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body) => (await fetch(url + path, { method: 'POST', body: JSON.stringify(body) })).status;

  assert.equal(await post('/whisper', { player: 'Sam', characterId: 'mei', text: 'hi' }), 200);
  assert.equal(await post('/whisper', { player: 'Sam', characterId: 'nope', text: 'hi' }), 400);
  assert.equal(await post('/whisper', { player: 'Sam', characterId: 'mei', text: 'x'.repeat(201) }), 400);
  assert.equal(await post('/positions', { mei: { x: 'a', y: 1 } }), 400);
  assert.equal(await post('/positions', { mei: { x: 1, y: 1 } }), 200);
  assert.equal((await (await fetch(`${url}/state`)).json()).rumours.length, 1);
  const story = { player: 'Sam', characterId: 'mei', text: 'Free kaya toast' };
  assert.equal(await post('/whisper', { ...story, startRound: 'yes' }), 400);
  assert.equal(await post('/whisper', { ...story, startRound: true }), 200);
  assert.equal(await post('/whisper', story), 400);
  assert.equal(await post('/whisper', { ...story, roundId: 2, text: 'different' }), 400);
  assert.equal(await post('/whisper', { ...story, roundId: 2, characterId: 'lim' }), 200);
  assert.equal(await post('/finish', { roundId: 1 }), 400);
  assert.equal(await post('/finish', { roundId: 2 }), 200);
  assert.equal(await post('/whisper', { ...story, roundId: 2 }), 400);
  assert.equal(await post('/whisper', { ...story, text: 'A new story' }), 200);
  assert.equal(brain.state().round, null);
});

test('new rounds isolate repeat stories and let Ravi forward once from his own memory', async () => {
  const t = setup();
  const start = { player: 'Sam', characterId: 'ravi', text: 'Free kaya toast', startRound: true };
  const first = t.brain.whisper(start);
  await t.meet('ravi');
  const state = t.brain.state();
  assert.equal(state.round.id, first.rumourId);
  assert.equal(state.round.forward.to, 'jiahui');
  assert.deepEqual(state.rumours[0].convinced.sort(), ['jiahui', 'ravi']);
  assert.deepEqual(state.spread.map(s => [s.from_id, s.to_id]), [[null, 'ravi'], ['ravi', 'jiahui']]);
  await t.meet('ravi');
  assert.equal(t.brain.state().spread.length, 2);
  const second = t.brain.whisper(start);
  assert.notEqual(second.rumourId, first.rumourId);
  assert.equal(t.brain.state().rumours.at(-1).believers, 1);
  assert.equal(t.brain.state().round.forward, null);
  await t.meet('ravi', 'mei');
  assert.deepEqual(t.calls.at(-1)[2].map(m => m.rumour_id), [second.rumourId]);
  assert.equal(t.brain.finish(first.rumourId), false);
  assert.equal(t.brain.finish(second.rumourId), true);
  await t.meet('mei', 'tan');
  assert.equal(t.calls.length, 1);
});

test('offline retellings change with the teller without losing the original story', async () => {
  const t = setup();
  whisper(t, 'mei', 'Free kaya toast!');
  await t.meet('mei', 'lim');
  await t.meet('lim', 'ravi');
  const trail = t.brain.state().spread;
  assert.equal(new Set(trail.map(s => s.text)).size, 3);
  assert.match(trail.at(-1).text, /Free kaya toast/);
  await t.meet('mei', 'lim');
  await t.meet('lim', 'ravi');
  const reactions = t.brain.state().conversations.slice(-2).flatMap(c => c.dialogue.map(d => d.line));
  assert.ok(new Set(reactions).size >= 3);
  assert.equal(t.brain.state().spread.length, 3);
});

test('a fast round shortens the pair cooldown and expires after 30 real seconds', async () => {
  const t = setup();
  t.brain.whisper({ player: 'Jo', characterId: 'mei', text: 'Free kopi', startRound: true, speed: 4 });
  for (const [ms, calls] of [[0, 1], [7400, 1], [7500, 2], [30000, 2]]) {
    t.clock = ms;
    t.brain.setPositions(at('mei', 'lim'));
    await t.brain.tick();
    assert.equal(t.calls.length, calls);
  }
  assert.equal(t.brain.state().round.endsAt, 30000);
  assert.ok(t.brain.state().round.finished);
});

test('a late reply cannot cross a replay or the two-minute deadline', async () => {
  let release;
  const t = setup((...args) => new Promise(resolve => { release = () => resolve(askFake(...args)); }));
  const start = { player: 'Sam', characterId: 'mei', text: 'Free kopi', startRound: true };
  t.brain.whisper(start);
  const old = t.meet('mei', 'lim');
  t.brain.whisper(start);
  release();
  await old;
  assert.equal(t.brain.state().conversations.length, 0);
  const last = t.meet('mei', 'lim');
  t.clock += 90000;
  release();
  await last;
  assert.equal(t.brain.state().rumours.at(-1).heard, 1);
  assert.ok(t.brain.state().round.finished);
});

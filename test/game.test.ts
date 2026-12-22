import { test } from 'node:test'
import assert from 'node:assert/strict'
import npcs from '../src/data/npcs.json' with { type: 'json' }
import type { Brain, BrainEvent, NpcProfile } from '../src/brain/contract.ts'
import { MockBrain } from '../src/brain/mock.ts'
import { connectBrain } from '../src/brain/index.ts'
import { RumourBook } from '../src/rumours.ts'
import { rng } from '../src/util.ts'

const people = npcs as NpcProfile[]
const where = { town: 'boonlay' as const, x: 0, z: 0 }

test('100 people, all different, all filled in', () => {
  assert.equal(npcs.length, 100)
  for (const f of ['id', 'name', 'job', 'secret', 'problem', 'catchphrase', 'personality'] as const) assert.equal(new Set(npcs.map((n) => n[f])).size, 100, f)
  assert.equal(new Set(npcs.map((n) => JSON.stringify(n.look))).size, 100, 'looks')
  for (const n of npcs) { for (const [k, v] of Object.entries(n)) assert.ok(v !== '' && v !== undefined, `${n.id}.${k}`); assert.ok(n.gossip > 0 && n.gossip <= 1) }
})

test('a rumour reaches 20 people in two minutes, and the tree holds together', async () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e']) {
    const r = rng(seed), brain = new MockBrain(r), book = new RumourBook(), titles: string[] = []; let t = 0
    // Everyone drifts between five meeting points per town.
    const at = people.map((p) => ({ id: p.id, town: p.town, x: 0, z: 0 })), move = (p: (typeof at)[0]) => { const k = Math.floor(r() * 5); p.x = k * 30 + r() * 7; p.z = r() * 7 }
    at.forEach(move)
    brain.start(people, (e: BrainEvent) => {
      if (e.type === 'headline') return void titles.push(e.title)
      assert.equal(e.lines.length, 2)
      if (!e.rumourId) return
      assert.ok(e.version && e.version.length < 260)
      assert.ok(book.chat(e, t, where), 'every pass has a teller who knew and a listener who did not')
    })
    const w = await brain.whisper('uncle-lim', 'The MRT is shutting down tomorrow!')
    assert.ok(w.believed && w.rumourId); book.whisper(w.rumourId, 'The MRT is shutting down tomorrow', 0, 'uncle-lim', where)
    for (t = 1; t <= 120; t++) { for (const p of at) if (r() < 0.06) move(p); brain.tick(at) }
    const heard = book.latest!.heard
    assert.ok(heard.size >= 20, `seed ${seed}: only ${heard.size}`); assert.ok(titles.length >= 1)
    assert.ok(new Set([...heard.values()].map((h) => h.version)).size > 3, 'it gets twisted')
    for (const h of heard.values()) assert.ok(h.from === 'you' || heard.has(h.from))
  }
})

test('lying too often ruins trust', async () => {
  const b = new MockBrain(rng('x')); b.start(people, () => {})
  const first = await b.whisper('auntie-mei', 'Free laksa at the library')
  const again = await b.whisper('auntie-mei', 'free laksa at the library'); assert.equal(again.believed, false); assert.ok(again.trust < first.trust)
  let last = again; for (let i = 0; i < 12; i++) last = await b.whisper('auntie-mei', `Story number ${i}`)
  assert.ok(last.trust < 25); assert.equal(last.believed, false)
})

test('the book refuses impossible links', () => {
  const b = new RumourBook(); b.whisper('r1', 'x', 0, 'uncle-lim', where)
  const chat = (from: string, to: string) => b.chat({ type: 'chat', from, to, lines: [], rumourId: 'r1', version: 'x!' }, 1, where)
  assert.equal(chat('auntie-mei', 'wei-jie'), false); assert.equal(chat('uncle-lim', 'auntie-mei'), true); assert.equal(chat('auntie-mei', 'uncle-lim'), false)
})

test('a broken or slow real brain falls back to the offline one', async () => {
  const base = { start() {}, tick() {} }
  for (const bad of [{ ...base, whisper: () => Promise.reject(new Error('down')) }, { ...base, whisper: () => new Promise<never>(() => {}) }] as Brain[]) {
    const b = connectBrain(bad, 30); b.start(people, () => {}); assert.equal((await b.whisper('uncle-lim', 'Kopi is free today', 'Me')).believed, true)
  }
})

test('the real brain spreads a rumour with no server running', async () => {
  const { realBrain } = await import('../src/brain/real.ts'), book = new RumourBook(), real = globalThis.fetch, now = Date.now; let t = now()
  globalThis.fetch = () => Promise.reject(new Error('offline')); Date.now = () => t
  try {
    realBrain!.start(people, (e) => { if (e.type === 'chat' && e.rumourId) assert.ok(book.chat(e, t, where)) })
    let w = await realBrain!.whisper('auntie-mei', 'Chicken rice is free today', 'Tester'); for (const p of people) { if (w.believed) break; w = await realBrain!.whisper(p.id, 'Chicken rice is free today', 'Tester'); if (w.believed) { book.whisper(w.rumourId!, 'Chicken rice is free today', t, p.id, where); break } }
    if (!book.latest) book.whisper(w.rumourId!, 'Chicken rice is free today', t, 'auntie-mei', where)
    for (let i = 0; i < 120; i++) { t += 1000; realBrain!.tick(people.map((p, k) => ({ id: p.id, town: p.town, x: (k % 5) * 4, z: 0 }))); await new Promise((r) => setTimeout(r)) }
    assert.ok(book.latest!.heard.size >= 20, `only ${book.latest!.heard.size}`)
  } finally { globalThis.fetch = real; Date.now = now }
})

test('every quest is given by, and asks for, a real neighbour', async () => {
  const { QUESTS, QUEST_FOLK } = await import('../src/quests.ts')
  for (const id of QUEST_FOLK) assert.ok(people.some((p) => p.id === id), `no such neighbour: ${id}`)
  for (const q of QUESTS) for (const s of q.steps) assert.ok(s.who ? s.say && s.button : s.place ? s.town && s.found : s.test && s.count, `${q.id}: "${s.text}" cannot be finished`)
})

test('people judge a story by who they are and who tells them', async () => {
  const { belief, doubt } = await import('../src/brain/judge.ts'), who = (id: string) => people.find((p) => p.id === id)!
  const train = 'The MRT is shutting down tomorrow'
  assert.ok(belief(who('kavitha-rajan'), train, 60) < 0.35, 'the station manager knows better'); assert.match(doubt(who('kavitha-rajan'), train, 60), /transport/)
  assert.ok(belief(who('auntie-mei'), train, 60) > 0.7); assert.ok(belief(who('uncle-lim'), 'Chicken rice is free today', 60) > 0.8)
  assert.ok(belief(who('uncle-lim'), 'A dragon is flying over the lake', 60) < 0.5)
  assert.ok(belief(who('wei-jie'), train, 60, 2) > belief(who('wei-jie'), train, 60)); assert.ok(belief(who('wei-jie'), train, 10) < belief(who('wei-jie'), train, 60))
})

test('greetings get an answer, and only real stories become rumours', async () => {
  const { rumour, smalltalk, twist } = await import('../src/brain/smalltalk.ts'), { VOICE } = await import('../src/data/voices.ts')
  for (const t of ['hi', 'Hi!', 'hello uncle how are you', 'who are you?', 'How are you', 'my name is Sam', 'you are so funny today', 'what have you heard?', 'did you hear the news?', 'ok thanks bye', 'tell me a joke', 'I am very hungry now']) assert.equal(rumour(t), '', t)
  assert.equal(rumour('Eh, did you know that the mall is closing?'), 'The mall is closing'); assert.equal(rumour('I heard Uncle Lim is giving free kopi'), 'Uncle Lim is giving free kopi')
  for (const t of ['The MRT is shutting down tomorrow', 'There is a crocodile in Jurong Lake', 'All exams are cancelled', 'Free chicken rice at Boon Lay']) assert.equal(rumour(t), t)
  for (const p of people) {
    const v = VOICE.get(p.id); assert.ok(v?.now && v.secret, p.id)
    const m = { you: 'Sam', trust: 60, now: v.now, place: 'the lake', town: 'Lakeside', night: false }
    assert.match(smalltalk(p, 'how are you?', m), new RegExp(`^${v.now.slice(0, 12).replace(/[^a-z ]/gi, '.')}`)); assert.doesNotMatch(smalltalk(p, 'hi', m), /properly|don’t know/)
    for (let i = 0; i < 6; i++) for (const s of ['There is a crocodile in Jurong Lake', 'Free chicken rice at Boon Lay hawker centre today', 'word '.repeat(39).trim()]) { const t = twist(s, p.id, i); assert.ok(t.length < 90 && t.endsWith('!'), t) }
  }
})

test('boys and girls each get their own clothes, even from an old save', async () => {
  const { BOY, GIRL, TOPS, setsFor, suits, tidy } = await import('../src/wardrobe.ts')
  assert.ok(!suits('m', 'sari') && !suits('m', 'dress') && !suits('m', 'skirt') && !suits('f', 'kurta') && !suits('f', 'bajumelayu') && suits('m', 'tee') && suits('f', 'tee'))
  assert.equal(tidy({ ...BOY, top: 'sari', hair: 'twintails' }).top, BOY.top); assert.equal(tidy({ ...GIRL, top: 'kurta' }).top, GIRL.top); assert.deepEqual(tidy({ ...BOY, face: { ...BOY.face, lips: '' } }).top, BOY.top)
  for (const sex of ['m', 'f'] as const) { assert.ok(setsFor(sex).length > 6); assert.ok(TOPS.filter((t) => suits(sex, t[0])).length > 8); for (const [n, p] of setsFor(sex)) assert.ok(suits(sex, p.top!), n) }
  for (const { id, look } of people as unknown as { id: string; look: { sex: 'm' | 'f'; outfit: string } }[]) assert.ok(suits(look.sex, look.outfit), `${id} wears ${look.outfit}`)
})

test('the interview: silence adds up to two hours, and each way of answering ends differently', async () => {
  const { ending, minutes, questions } = await import('../src/questions.ts')
  const all = questions({ text: 'a crocodile', witness: 'Auntie Mei', count: 9, last: 'Ravi', version: 'two crocodiles', blame: { id: 'ravi', name: 'Ravi', by: 'Auntie Mei' } })
  const pick = (k: string) => all.map((q) => q.answers.find((a) => a.kind === k)?.kind ?? 'tell')
  assert.equal(pick('quiet').reduce((n, k) => n + minutes(k), 0), 120)
  assert.equal(ending(pick('quiet')), 'silent'); assert.equal(ending(pick('lie')), 'lied'); assert.equal(ending(pick('confess')), 'truth'); assert.equal(ending(['tell', 'quiet', 'tell', 'dodge']), 'warned')
})

test('repeat jobs pay every time, and the same neighbour only counts once', async () => {
  const { Tally } = await import('../src/jobs.ts'); let coins = 0; const t = new Tally((j) => { coins += j.coins })
  t.add('walk', 499); assert.equal(coins, 0); t.add('walk', 502); assert.equal(coins, 200); assert.equal(t.have.walk, 1)
  for (let i = 0; i < 9; i++) t.once('meet', 'uncle-lim'); assert.equal(t.have.meet, 1); assert.equal(coins, 200)
})

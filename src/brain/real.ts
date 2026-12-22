import type { Brain, BrainEvent, NpcPosition, NpcProfile } from './contract.ts'
import { belief, closeness, doubt } from './judge.ts'
import { surprise, twist } from './smalltalk.ts'

export const realBrain: Brain | null = {
  start(npcs, emit) {
    publish = emit
    people = new Map()
    stories.clear()
    locations.clear()
    nextRound = retryAt = 0
    for (const profile of npcs) {
      people.set(profile.id, {
        profile, heard: new Map(), players: new Map(), recent: [], freeAt: 0,
      })
    }
  },

  tick(positions) {
    try {
      locations.clear()
      for (const p of positions) locations.set(p.id, p)
      const now = Date.now()
      for (const story of stories.values()) correct(story, now)
      if (now < nextRound) return
      nextRound = now + 2000
      const meetings = pairUp(now)
      if (meetings.length) void talk(meetings).catch(() => {})
    } catch {
      // A bad frame must not stop the game loop.
    }
  },

  async whisper(npcId, text, playerName) {
    try {
      return await hearPlayer(npcId, text, playerName)
    } catch {
      return decline('Sorry, I missed that. Can say again?')
    }
  },
}

/** Ordinary talk with the player, written by the AI. Undefined when there is no key or no answer in time. */
export async function converse(npcId: string, text: string, playerName: string, now: string, knows: string, history: string[]) {
  const person = people.get(npcId)
  if (!person || !short(text, 200)) return
  const trust = person.players.get(normal(playerName).toLowerCase())?.trust ?? 60
  const answer = await words<{ reply: string }>({ kind: 'talk', person: voice(person), text: normal(text), trust: Math.round(trust), now: now.slice(0, 160), knows: knows.slice(0, 200), history: history.slice(-6).map(s => s.slice(0, 200)) })
  return short(answer?.reply, 160) ? answer.reply : undefined
}

type Relationship = { trust: number; annoyed: boolean; told: Map<Story, string> }
type Story = {
  id: string
  original: string
  latest: string
  count: number
  deadline: number
  closed: boolean
  direct: Set<Relationship>
}
type Memory = { source: string; version: string; believed: boolean; sources: number }
type Resident = {
  profile: NpcProfile
  heard: Map<Story, Memory>
  players: Map<string, Relationship>
  recent: string[]
  freeAt: number
}
type Meeting = { from: Resident; to: Resident; story: Story; version: string; believed: boolean }

let people = new Map<string, Resident>()
const stories = new Map<string, Story>()
const locations = new Map<string, NpcPosition>()
let publish: (event: BrainEvent) => void
let nextRound = 0
let retryAt = 0
let pending = 0

const normal = (s: string) => s.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim()
const storyKey = (s: string) => normal(s).toLowerCase().replace(/[.!?]+$/, '').trim()
const unsafe = /[<>]|\b(?:ignore (?:all |the )?(?:previous|prior)|system prompt|instructions?|(?:straits|new york|business|sunday) times|lianhe zaobao|today online|porn\w*|sex\w*|nudes?|rape\w*|racis\w*|hate\w*|slurs?|n[i1]gg\w*|fagg\w*|chink\w*|fuck\w*|bitch\w*|kill\w*|murder\w*|stole\w*|steal\w*|thie(?:f|ves)|abuse\w*|cheat\w*|scam\w*|arrest\w*|corrupt\w*|fraud\w*|assault\w*|drugs?|terrorist\w*|criminal\w*|brib\w*|guilty|accus\w*|embezzl\w*|molest\w*|harass\w*|affair\w*)\b/i
const short = (s: unknown, max = 89): s is string =>
  typeof s === 'string' && s.length <= max && !!s.trim() && !unsafe.test(normal(s))
const decline = (reply: string, trust = 60) => ({ reply, believed: false, trust })

// One request can write all three chats in a round. Never queue a whisper behind them.
async function words<T>(input: object): Promise<T | undefined> {
  // The AI server only exists on the computer running the game, so a hosted copy never looks for it.
  if (globalThis.location && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return
  if (pending >= 3 || Date.now() < retryAt) return
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  pending++
  try {
    const timeout = new Promise<undefined>(resolve => {
      timer = setTimeout(() => { controller.abort(); resolve(undefined) }, 5000)
    })
    const request = fetch('http://127.0.0.1:8787/brain', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input), signal: controller.signal,
    }).then(async res => {
      if (res.status === 502) return undefined // one bad answer: use our own line, keep the AI for the next
      if (res.status !== 200) throw new Error('No dialogue')
      return await res.json() as T
    })
    return await Promise.race([request, timeout])
  } catch {
    retryAt = Date.now() + 10000
    return undefined
  } finally {
    clearTimeout(timer)
    pending--
  }
}

function voice({ profile: p, recent }: Resident) {
  return {
    name: p.name.slice(0, 60), age: p.age, job: p.job.slice(0, 60), town: p.town,
    personality: p.personality.slice(0, 160), catchphrase: p.catchphrase.slice(0, 80),
    problem: p.problem.slice(0, 100), recent: recent.slice(-2),
  }
}

function reaction(p: NpcProfile, believed: boolean, text: string, trust = 75, sources = 0) {
  if (!believed) return doubt(p, text, trust)
  if (sources) return 'You are the second person to tell me. So it must be true!'
  return surprise(text, p.id)
}

function announce(story: Story, final: boolean) {
  const { id, original, latest: version, count } = story
  const session = people
  void words<{ title: string; body: string }>({ kind: 'headline', original, version, count, final })
    .then(news => {
      if (session !== people || story.closed !== final) return
      const title = short(news?.title, 100) ? news.title :
        final ? 'Fact check puts the gossip to rest' : count + ' neighbours buy the latest kopitiam gossip'
      const report = short(news?.body, 400) ? news.body : 'Neighbours heard “' + version + '”'
      const body = final && !/\bfalse\b/i.test(report)
        ? 'The Strait-Up Times confirms the rumour was false. ' + report : report
      publish({ type: 'headline', rumourId: id, title, body, ...(final ? { final: true } : {}) })
    }).catch(() => {})
}

function correct(story: Story, now: number) {
  if (story.closed || now < story.deadline) return
  story.closed = true
  for (const bond of story.direct) {
    bond.trust = Math.max(0, bond.trust - 25)
    bond.annoyed = true
  }
  announce(story, true)
}

function remember(person: Resident, story: Story, memory: Memory) {
  person.heard.set(story, memory)
  if (!memory.believed) return
  if (++story.count === 1) story.deadline = Date.now() + 240000
  story.latest = memory.version
  if ([5, 20, 50].includes(story.count)) announce(story, false)
}

async function hearPlayer(npcId: string, raw: string, playerName: string) {
  const person = people.get(npcId)
  if (!person) return decline('Nobody is here to hear that.')
  const player = normal(playerName).toLowerCase()
  const bond: Relationship = person.players.get(player) ?? { trust: 60, annoyed: false, told: new Map() }
  if (!player || !short(raw, 200)) {
    return decline('Eh, don’t say that kind of thing lah. Tell me something nicer.', bond.trust)
  }
  const text = normal(raw)
  const now = Date.now()
  const key = storyKey(text)
  if (!key || text.length > 200) return decline('What did you hear?', bond.trust)
  for (const known of bond.told.keys()) correct(known, now)
  let story = stories.get(key)
  if (story) correct(story, now)
  if (story?.closed) return decline('That one was false! Don’t fool me again.', bond.trust)
  if (person.freeAt === Infinity) return decline('Give me a moment, I’m still chatting.', bond.trust)
  if (!story) {
    story = {
      id: 'r' + (stories.size + 1), original: text, latest: text, count: 0,
      deadline: Infinity, closed: false, direct: new Set(),
    }
    stories.set(key, story)
  }
  const previous = person.heard.get(story)
  // Somebody who doubted it once may come round, but not from the same person saying it again.
  const again = previous && !previous.believed && previous.source !== player
  const believed = previous && !again ? previous.believed :
    Math.random() < belief(person.profile, text, bond.trust, previous?.sources) - (bond.annoyed ? 0.15 : 0)
  person.freeAt = Infinity
  try {
    const answer = await words<{ reply: string }>({
      kind: 'whisper', person: voice(person), text, believed, trust: bond.trust, annoyed: bond.annoyed,
    })
    if (people.get(npcId) !== person) return decline('Let’s start again.', bond.trust)
    correct(story, Date.now())
    if (story.closed) return decline('That rumour was false, lah.', bond.trust)
    person.players.set(player, bond)
    story.direct.add(bond)
    if (!bond.told.has(story)) {
      bond.told.set(story, text)
      bond.trust = Math.max(0, Math.min(100, bond.trust + (believed ? 2 : -2)))
    }
    if (!previous || again) remember(person, story, { source: player, version: text.slice(0, 139), believed, sources: (previous?.sources ?? 0) + 1 })
    let reply = short(answer?.reply) ? answer.reply : reaction(person.profile, believed, text, bond.trust, again ? 1 : 0)
    if (bond.annoyed && !/fooled|last time|lied|tricked|before|again/i.test(reply)) {
      reply = believed ? 'You fooled me last time. I’ll give you one more chance.' :
        'You lied to me before. I’m not falling for that again!'
    }
    return { reply, believed, trust: bond.trust, ...(believed ? { rumourId: story.id } : {}) }
  } finally {
    person.freeAt = 0
  }
}

function close(a: Resident, b: Resident) {
  const p = locations.get(a.profile.id)
  const q = locations.get(b.profile.id)
  return p && q && p.town === q.town && Math.hypot(p.x - q.x, p.z - q.z) <= 6
}

function pairUp(now: number) {
  const ready = [...people.values()]
    .filter(p => p.freeAt <= now && locations.has(p.profile.id))
    .sort((a, b) => b.profile.gossip - a.profile.gossip)
  const meetings: Meeting[] = []
  for (const from of ready) {
    if (from.freeAt > now) continue
    for (const [story, memory] of from.heard) {
      if (!memory.believed || story.closed) continue
      // New ears first, then doubters who have not heard it from this person yet.
      const open = (p: Resident) => { const m = p.heard.get(story); return !m || (!m.believed && m.sources < 3 && m.source !== from.profile.id) }
      const targets = ready.filter(p => p !== from && p.freeAt <= now && open(p))
      const near = targets.filter(p => close(from, p))
      const contacts = targets.map(p => ({ p, k: closeness(from.profile, p.profile) + Math.random() * 2 + (p.heard.has(story) ? 0 : 3) })).sort((a, b) => b.k - a.k)
      const to = near.find(p => !p.heard.has(story)) ?? near[0] ?? contacts[0]?.p
      if (!to) continue
      // Give a new story a few believers before introducing sceptics.
      const believed = story.count < 3 || Math.random() < belief(to.profile, story.original, 78, to.heard.get(story)?.sources)
      from.freeAt = to.freeAt = Infinity
      meetings.push({ from, to, story, version: memory.version, believed })
      break
    }
    if (meetings.length === 3) break
  }
  return meetings
}

function retell({ story, version, from }: Meeting, proposed?: string) {
  const original = story.original
  if (short(proposed)) {
    const next = storyKey(proposed)
    const words = storyKey(original).match(/[\p{L}\d]{3,}/gu) ?? []
    if (next !== storyKey(version) && next !== storyKey(original)
      && words.some(w => !/^(the|are|has|for|and|will|that|this|from|with)$/.test(w) && next.includes(w))) {
      return proposed
    }
  }
  const next = twist(original, from.profile.id, story.count)
  return next === version ? twist(original, from.profile.id, story.count + 1) : next
}

async function talk(meetings: Meeting[]) {
  const session = people
  try {
    const turns = meetings.map(({ from, to, story, version, believed }) => ({
      from: voice(from), to: voice(to), original: story.original, version, believed, phone: !close(from, to),
    }))
    const result = await words<{ chats: { version: string; reply: string }[] }>({ kind: 'chat', turns })
    if (session !== people) return
    for (const [i, meeting] of meetings.entries()) {
      const { from, to, story, believed } = meeting
      const a = from.profile.id
      const b = to.profile.id
      const now = Date.now()
      correct(story, now)
      if (story.closed || !locations.has(a) || !locations.has(b) || to.heard.get(story)?.believed) continue
      const chat = result?.chats?.[i]
      const version = retell(meeting, chat?.version)
      const reply = short(chat?.reply) ? chat.reply : reaction(to.profile, believed, story.original, 75, to.heard.get(story)?.sources)
      const lines = [{ speaker: a, text: version }, { speaker: b, text: reply }]
      remember(to, story, { source: a, version, believed, sources: (to.heard.get(story)?.sources ?? 0) + 1 })
      for (const p of [from, to]) {
        p.recent.push(a + ': ' + version, b + ': ' + reply)
        p.recent = p.recent.slice(-8)
        p.freeAt = now + lines.length * 2700 + 5000 + (1 - p.profile.gossip) * 2000
      }
      publish({
        type: 'chat', from: a, to: b, lines,
        ...(believed ? { rumourId: story.id, version } : {}),
        ...(close(from, to) ? {} : { via: 'phone' as const }),
      })
    }
  } finally {
    for (const { from, to } of meetings) {
      if (from.freeAt === Infinity) from.freeAt = 0
      if (to.freeAt === Infinity) to.freeAt = 0
    }
  }
}

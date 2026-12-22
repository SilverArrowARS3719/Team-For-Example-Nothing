import type { Game } from './game.ts'
import { NPCS, type Agent } from './npcs.ts'
import { Chaser } from './chaser.ts'
import { Person, type Look } from './people.ts'
import type { Rumour } from './rumours.ts'
import { pick } from './util.ts'
import { Tally, type Job } from './jobs.ts'

const any = <T>(xs: readonly T[]) => pick(Math.random, xs)
const student = new Set(NPCS.filter((n) => n.age <= 21 && n.age >= 6 && /student|pupil|class|dance|prodigy|kid|clown|captain/i.test(n.job)).map((n) => n.id))
export const STUDENTS = student.size

export interface Mission { id: string; title: string; text: string; goal: number; coins: number; count: (p: Play) => number }
const best = (p: Play, f: (r: Rumour) => number) => Math.max(0, ...p.g.book.all.map(f))
export const MISSIONS: Mission[] = [
  { id: 'first', title: 'Start something', text: 'Get one neighbour to believe your rumour', goal: 1, coins: 20, count: (p) => best(p, (r) => r.heard.size) },
  { id: 'food', title: 'Free chicken rice', text: 'Get 15 people to believe a rumour about food', goal: 15, coins: 40, count: (p) => best(p, (r) => (FOOD.test(r.text) ? r.heard.size : 0)) },
  { id: 'exams', title: 'Exams are cancelled!', text: 'Get 8 students to believe there are no exams or no school, without getting caught', goal: 8, coins: 80, count: (p) => best(p, (r) => (/exam|school|psle|homework/i.test(r.text) && r.started > p.caughtAt ? [...r.heard.keys()].filter((id) => student.has(id)).length : 0)) },
  { id: 'escape', title: 'Cannot catch me', text: 'Get away from Mr Raj', goal: 1, coins: 60, count: (p) => p.escapes },
  { id: 'line', title: 'All along the line', text: 'Spread one rumour to all three towns', goal: 3, coins: 50, count: (p) => best(p, (r) => new Set([...r.heard.values()].map((h) => h.town)).size) },
  { id: 'secrets', title: 'Professional kaypoh', text: 'Learn 5 secrets by trading gossip', goal: 5, coins: 50, count: (p) => p.g.secrets.size },
  { id: 'chaos', title: 'Total chaos', text: 'Get 40 people to believe one rumour', goal: 40, coins: 100, count: (p) => best(p, (r) => r.heard.size) },
]
const FOOD = /chicken|rice|kopi|food|makan|laksa|prata|satay|hawker|bubble tea|durian|noodle|ice cream|snack|eat/i
/** Which part of town a rumour sends people running to. */
const PLACES: [RegExp, RegExp][] = [[/mrt|train|station/i, /MRT/], [/market|pasar|burger/i, /pasar|fair/], [/library|book/i, /Library/], [/jurong point|mall|sale|shop/i, /Jurong Point/], [/lake|crocodile|otter|fish|boat/i, /lake|Boat/], [/gold|void deck|block/i, /void deck|dice/], [FOOD, /Kopitiam|kopi|pasar|fair/i], [/bus/i, /bus/], [/garden|pagoda|bonsai/i, /Pagoda|garden/]]

export interface Post { from: string; text: string; at: number; like?: string }
export interface Group { id: string; name: string; who: string[]; posts: Post[]; unread: number }
const ids = (f: (n: (typeof NPCS)[0]) => boolean) => NPCS.filter(f).map((n) => n.id)
const REPLY: Record<string, string[]> = {
  class: ['BRO WHAT 💀', 'source: trust me bro', 'my mum just told me the same thing!!', 'can someone screenshot', 'cher is going to kill us', 'I was literally there', 'nooo I just topped up my card', 'eh delete before Mr Raj sees', 'who started this HAHAHA'],
  family: ['Good morning. Is this true? 🙏', 'Please forward to everyone you love', 'I told you all long ago', 'Must drink warm water', 'My friend\'s son works there, confirm true', 'Aiyo, stay home today', 'How to off the caps lock', 'God bless 🌹'],
  makan: ['Chope for me one packet!', 'On the way already', 'Queue until where?', 'Got extra chilli or not', 'I bring my own tupperware', 'Last time also say free, end up pay', 'Wah then I close my stall today', 'Steady lah'],
}

const RAJ: Look = { sex: 'm', outfit: 'office', hair: 'side', prop: 'clipboard', skin: 5, topColor: '#f1ede2', hairColor: '#17120f', build: 0.35, tall: 1.09, face: { glasses: 'square', beard: 'moustache', brow: 1.6, jaw: 1.08 } } as Look
const SHOUT = ['Oi! Come back here!', 'You! Stop right there!', 'I know it was you!', 'Discipline room. NOW.', 'Don\'t you run in this town!', 'I am calling your parents!']

/** Coins, suspicion, Mr Raj, missions and the group chats: everything that makes gossiping risky and worth it. */
export class Play {
  g: Game; coins = 0; owned = new Set<string>(); done = new Set<string>(); suspicion = 0; caughtAt = 0; escapes = 0; denials = 0
  raj: Chaser | null = null; private safe = 0; private time = 0
  groups: Group[] = [
    { id: 'class', name: '4E1 (no teachers!!)', who: ids((n) => n.age <= 21), posts: [], unread: 0 },
    { id: 'family', name: 'Good Morning Family', who: ids((n) => n.age >= 55), posts: [], unread: 0 },
    { id: 'makan', name: 'Makan Kakis', who: ids((n) => n.age > 21 && n.age < 55), posts: [], unread: 0 }]
  /** Hooks the menus fill in. */
  onChange = () => {}; onCaught = () => {}; onMission = (_m: Mission) => {}; onJob = (_j: Job) => {}; onChase = (_on: boolean) => {}
  jobs = new Tally((j) => { this.earn(j.coins); this.onJob(j) }); private was = { x: 0, z: 0 }
  private rest = 25; private rushFor = 0; private rushed = new Set<string>(); private confront = 14; private asker: Agent | null = null; private second = 0
  constructor(g: Game) {
    this.g = g
    try { const s = JSON.parse(localStorage.getItem('kaypoh-town-save') ?? '{}'); this.owned = new Set(Array.isArray(s.owned) ? s.owned.map(String) : []) } catch { /* a damaged save means no bought clothes */ }
  }
  /** Bought clothes are kept. Coins are not: every game starts at zero. */
  private save() { try { localStorage.setItem('kaypoh-town-save', JSON.stringify({ owned: [...this.owned] })) } catch { /* private windows cannot save */ } this.onChange() }
  earn(n: number) { this.coins = Math.max(0, this.coins + n); this.save() }
  /** Takes coins away, as many as you have. Returns how many. */
  pay(n: number) { const f = Math.min(n, this.coins); this.earn(-f); return f }
  buy(id: string, price: number) { if (this.coins < price) return false; this.owned.add(id); this.earn(-price); return true }
  get mission() { return MISSIONS.find((m) => !this.done.has(m.id)) }
  suspect(n: number) { this.suspicion = Math.max(0, Math.min(100, this.suspicion + n)); this.onChange() }

  /** Someone answered your whisper. */
  whispered(a: Agent, believed: boolean) { if (believed) { this.earn(10); this.suspect(6) } else { this.suspect(16); a.feel(any(['angry', 'laugh'] as const), 4) } }
  /** A rumour reached one more person. */
  heard(r: Rumour, who: string, version: string) {
    const a = this.g.crowd.byId.get(who), n = r.heard.size; a?.feel(any(['shock', 'shock', 'cry', 'laugh', 'angry'] as const), 6); this.earn(2); this.suspect(n > 24 ? 1 : 2.4)
    if (n === 20 || n === 40) this.g.walkers.alarm(20)
    if (n >= 10 && !this.rushed.has(r.id)) {
      const place = PLACES.find(([k]) => k.test(r.text))?.[1], s = place && this.g.town.spots.find((q) => place.test(q.name))
      if (s) { this.rushed.add(r.id); this.g.crowd.rush = this.g.walkers.rush = [s.x, s.z]; this.rushFor = 45; this.g.tell('toast', `Everybody is running to ${s.name}!`) }
    }
    const group = this.groups.find((q) => q.who.includes(who)); if (group && (who === 'ravi-kumar' || n < 4 || Math.random() < 0.4)) this.post(group, who, version, n)
    this.check()
  }
  private post(q: Group, from: string, text: string, n: number) {
    const now = performance.now(); if (q.posts[0] && now - q.posts[0].at < 2500) return
    q.posts.unshift({ from, text: from === 'ravi-kumar' ? `‼️ FORWARDED MANY TIMES ‼️ ${text}` : text, at: now, like: `${any(['😂', '😱', '💀', '🙏', '👀'])} ${3 + Math.floor(Math.random() * 6) + Math.floor(n / 2)}` }); q.unread++
    for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) setTimeout(() => { q.posts.unshift({ from: any(q.who.filter((w) => w !== from)), text: any(REPLY[q.id]), at: performance.now() }); q.posts.length = Math.min(q.posts.length, 40); this.g.tell('group', q) }, 1300 + i * 1500 + Math.random() * 900)
    this.g.tell('group', q)
  }
  check() { for (const m of MISSIONS) if (!this.done.has(m.id) && m.count(this) >= m.goal) { this.done.add(m.id); this.earn(m.coins); this.onMission(m) } this.onChange() }

  // ---- Mr Raj ----
  /** The front page comes first, so it is out of the way before you have to run. */
  private hunt() {
    this.rest = 60; const { g } = this, id = g.town.id
    g.publish({ title: `Local teenager ${g.name} wanted for questioning`, body: `Discipline master Mr Raj is asking anyone who has seen ${g.name} to shout loudly. "I only want to talk," he said, while stretching his calves.` })
    setTimeout(() => { if (!this.raj && g.mode === 'play' && g.town.id === id && !g.talkingTo && !document.body.classList.contains('modal')) this.arrive() }, 5200)
  }
  private arrive() {
    const { g } = this, p = g.player, t = g.town, near = [...t.spots, { x: t.gate.x, z: t.gate.z }].map((s) => ({ ...s, d: Math.hypot(s.x - p.x, s.z - p.z) })).filter((s) => s.d > 24).sort((a, b) => a.d - b.d)[0] ?? { x: t.gate.x, z: t.gate.z }
    this.raj = new Chaser(new Person(RAJ, 52, 'mr-raj'), 'Mr Raj, discipline master', t, near.x, near.z); this.raj.shout(any(SHOUT), 3.5); this.safe = this.time = 0; this.onChase(true)
  }
  private leave() { this.raj?.remove(); this.raj = null; this.rest = 50; this.onChase(false) }
  /** You got away: by distance, or by train. */
  lose() { if (!this.raj) return; this.leave(); this.escapes++; this.suspicion = 25; this.earn(30); this.g.tell('toast', 'You lost Mr Raj. +30 coins'); this.check() }
  private chase(dt: number) {
    const r = this.raj!, p = this.g.player, now = performance.now(), d = r.far(p); this.time += dt; r.person.feeling = 'angry'
    if (d < 1.25) { this.caughtAt = now; r.v = 0; this.onCaught(); return }
    if ((this.safe = d > 42 ? this.safe + dt : 0) > 3.5 || this.time > 100) { this.lose(); return }
    r.go(p, dt, d > 25 ? 8.6 : 7.3, 0.5); if (now > r.sayUntil + 3000) r.shout(any(SHOUT), 2.6)
  }
  /** What you tell him decides what it costs. */
  answer(how: 'deny' | 'blame' | 'sorry') {
    this.leave(); this.g.player.vx = this.g.player.vz = 0
    if (how === 'sorry') { this.suspicion = 5; this.check(); return '"At least you are honest. The fine stays. Now go home."' }
    const lucky = Math.random() < (how === 'deny' ? 0.55 - this.denials++ * 0.12 : 0.5)
    if (how === 'blame') { const a = any(this.g.crowd.here()); if (a) { this.g.trust.set(a.p.id, 5); a.feel('angry', 9); if (lucky) { this.suspicion = 10; this.check(); return `"${a.p.name}? I should have known." He marches off. ${a.p.name} will remember this.` } } }
    else if (lucky) { this.suspicion = 30; this.check(); return '"Hmm. I am watching you." He walks off, slowly, backwards.' }
    const fine = this.pay(20); this.suspicion = 20; this.check(); return `"Do I look like I was born yesterday?" That is another ${fine} coins, for lying.`
  }
  /** Telling a neighbour it was not you. */
  deny(a: Agent) { const trust = this.g.trust.get(a.p.id) ?? 60, ok = Math.random() * 100 < trust * 0.8 + 12 - this.denials++ * 6; this.suspect(ok ? -22 : 10); this.g.trust.set(a.p.id, Math.max(0, Math.min(100, trust + (ok ? 2 : -12)))); a.feel(ok ? 'laugh' : 'angry', 4); return ok ? any(['Okay lah, okay lah. I believe you.', 'Ya, you don\'t look like that kind of person.', 'Then who? Must be the auntie upstairs.']) : any(['Your face is telling me everything.', 'Don\'t bluff. I got eyes, you know.', 'Later I tell Mr Raj, then you know.']) }

  update(dt: number) {
    const g = this.g, p = g.player, step = Math.hypot(p.x - this.was.x, p.z - this.was.z), speed = Math.hypot(p.vx, p.vz); this.was = { x: p.x, z: p.z }
    if (step < 0.8 && speed > 0.5) { this.jobs.add('walk', step); if (speed > 5) this.jobs.add('run', step) } // a longer step is a train or a new town, not walking
    if (this.raj && !document.body.classList.contains('caught')) this.chase(dt)
    if (this.rushFor > 0 && (this.rushFor -= dt) <= 0) g.crowd.rush = g.walkers.rush = null
    const a = this.asker // somebody walking over to have it out with you
    if (a) { const d = Math.hypot(a.x - g.player.x, a.z - g.player.z); if (a.town !== g.town.id || g.talkingTo === a || (!a.seek && !a.path.length && d > 3) || d > 40) this.asker = null; else if (d < 2.6) { this.asker = null; g.crowd.converse(a, g.player, 5); a.feel('angry', 5); a.say(any([`Oi, ${g.name}! You the one spreading stories ah?`, 'My whole block is talking because of you!', 'You told me rubbish! I believed you, you know!']), 5); this.suspect(4) } }
    if ((this.second += dt) < 1) return; this.second = 0; for (const s of g.town.spots) if (Math.hypot(s.x - p.x, s.z - p.z) < 9) this.jobs.once('explore', g.town.id + s.name); this.onChange()
    if (!this.raj) { this.rest--; if (this.suspicion > 0) this.suspect(this.suspicion > 60 ? -0.05 : -0.12); if (this.suspicion >= 60 && this.rest <= 0 && !g.police.busy && !g.talkingTo && !document.body.classList.contains('modal')) this.hunt() }
    if (--this.confront <= 0) { this.confront = 22 + Math.random() * 14; const near = g.crowd.here().map((o) => ({ o, d: Math.hypot(o.x - g.player.x, o.z - g.player.z) })).filter(({ o, d }) => d > 5 && d < 30 && !o.talk && (g.trust.get(o.p.id) ?? 60) < 60).sort((p, q) => p.d - q.d)[0]?.o; if (near && this.suspicion > 25) { this.asker = near; g.crowd.send(near, g.player) } }
  }
}

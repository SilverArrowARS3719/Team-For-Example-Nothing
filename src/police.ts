import type { Game } from './game.ts'
import type { Agent } from './npcs.ts'
import { Chaser } from './chaser.ts'
import { Person, type Look } from './people.ts'
import type { Rumour } from './rumours.ts'
import type { Town } from './world.ts'
import { pick } from './util.ts'
import type { Ending, Evidence } from './questions.ts'

const any = <T>(xs: readonly T[]) => pick(Math.random, xs)
export const LOOKS: [string, number, Look][] = [
  ['Sergeant Farah', 34, { sex: 'f', outfit: 'police', hair: 'bun', prop: 'none', skin: 3, build: 0.2 } as unknown as Look],
  ['Corporal Teo', 27, { sex: 'm', outfit: 'police', hair: 'buzz', prop: 'none', skin: 2, build: 0.3, tall: 1.04 } as unknown as Look],
]
/** Stories that could get somebody hurt or stop the trains. Gossip about lunch is not police business. */
export const SERIOUS = /\b(mrt|train|crocodile|snake|fire|flood|bomb|explo|collaps|earthquake|virus|poison|evacuat|escaped|danger|power cut|blackout|no water|shut(ting)? down|closing down|gold|emergency)/i

export interface Case { r: Rumour; at: string; steps: number; stage: 'go' | 'ask'; t: number; asked: boolean }

/** Two officers per town. They patrol, and when a serious rumour gets big they work backwards through who told whom until they reach you. */
export class Police {
  g: Game; cops: Chaser[] = []; open: Case | null = null; /** The story they want you for. */ about: Rumour | null = null; wanted = false; lost = 0
  /** Neighbours who promised to keep your name out of it. */
  quiet = new Set<string>()
  onChange = () => {}; onWanted = (_on: boolean) => {}; onCaught = (_c: Chaser) => {}
  private last = { x: 0, z: 0 }; private rest = 20; private beat = 0; private tip = 0; private route: ({ x: number; z: number; wait: number } | null)[] = [null, null]; private closed = new Set<string>()
  constructor(g: Game) { this.g = g }
  get busy() { return this.wanted || !!this.open }

  enter(t: Town) {
    for (const c of this.cops) c.remove(); this.route = [null, null]; if (this.open) this.open = { ...this.open, stage: 'go', t: 0, asked: false }
    this.cops = LOOKS.map(([name, age, look], i) => { const s = t.spots[(i * 5 + 2) % t.spots.length]; return new Chaser(new Person(look, age, name), name, t, s.x + 1.5, s.z + 1.5) })
  }

  /** Steps along the chain from you to this person. */
  private depth(r: Rumour, id: string) { let n = 0; for (let h = r.heard.get(id); h; h = r.heard.get(h.from)) { n++; if (h.from === 'you') break } return n }
  private begin(r: Rumour) {
    const here = [...r.heard.keys()].map((id) => ({ id, d: this.depth(r, id), here: this.g.crowd.byId.get(id)?.town === this.g.town.id })).filter((o) => o.d > 0 && o.d < 4).sort((a, b) => Number(b.here) - Number(a.here) || b.d - a.d)[0]
    if (!here) return
    this.open = { r, at: here.id, steps: here.d, stage: 'go', t: 0, asked: false }
    this.g.tell('toast', `Somebody called the police about "${r.text}". They are asking who started it.`); this.onChange()
  }
  private shut(why: string, rest = 70) { if (this.open) this.closed.add(this.open.r.id); this.open = null; this.rest = rest; this.g.tell('toast', why); this.onChange() }

  /** One link further back: from the person just asked to whoever told them. */
  private next(a: Agent) {
    const c = this.open!, from = c.r.heard.get(a.p.id)?.from
    if (from === 'you') {
      if (this.quiet.has(a.p.id)) { this.quiet.delete(a.p.id); this.shut(`${a.p.name} kept your name out of it. The police have given up, for now.`); return }
      this.open = null; this.about = c.r; this.closed.add(c.r.id); this.want(); return
    }
    if (!from) { this.shut('The police lost the trail.'); return }
    this.open = { ...c, at: from, steps: Math.max(1, c.steps - 1), stage: 'go', t: 0, asked: false }; this.onChange()
  }
  private want() { const p = this.g.player; this.wanted = true; this.lost = 0; this.last = { x: p.x, z: p.z }; for (const c of this.cops) c.shout(`${this.g.name}! Police! Stay where you are!`, 3.5); this.onWanted(true); this.onChange() }
  private calm(rest = 80) { this.wanted = false; this.rest = rest; this.route = [null, null]; for (const c of this.cops) c.person.feeling = ''; this.onWanted(false); this.onChange() }
  /** Out of sight for long enough, a change of clothes, or a train. */
  escape(how: string) { if (!this.wanted) return; this.calm(); this.g.play.escapes++; this.g.play.suspicion = Math.min(35, this.g.play.suspicion); this.g.play.earn(40); this.g.play.check(); this.g.tell('toast', `${how} +40 coins`) }
  disguise() { if (!this.wanted) return; if (this.lost > 1.5) this.escape('New clothes, new person. The police walked right past you.'); else this.g.tell('toast', 'They watched you change. That does not count!') }

  answer(how: 'truth' | 'joke' | Exclude<Ending, 'truth'>) {
    const { play } = this.g, p = this.g.player, mine = this.g.book.all.filter((r) => !r.over), fine = (n: number) => play.pay(n)
    this.calm(100); play.caughtAt = performance.now(); p.vx = p.vz = 0; play.check()
    if (how === 'truth') { for (const r of mine) r.over = true; play.suspicion = 0; this.g.tell('heard'); this.g.publish({ title: `${this.g.name} admits it: "I made it all up"`, body: `Police thanked ${this.g.name} for telling the truth. Neighbours are asked to check before they forward.` }); return '"Thank you for being honest. The fine stays, but we will tell everybody the story was false."' }
    if (how === 'joke' && Math.random() < 0.35) { play.suspicion = 25; return `The officer tries very hard not to laugh. "Take back ${(play.earn(25), 25)} coins. Last warning. Go home."` }
    if (how === 'lied') { play.suspicion = 45; return `"You lied to us more than once. That is another ${fine(40)} coins. We will be watching you."` }
    if (how === 'silent') { play.suspicion = 30; return `"Two hours and not one word. Fine. Another ${fine(20)} coins for wasting our time. Go home, it is late."` }
    if (how === 'warned') { play.suspicion = 20; return '"I cannot prove the rest, so this is a warning. Next time, check first. You can go."' }
    play.suspicion = 30; return `"Nobody is laughing." That is another ${fine(30)} coins.`
  }
  /** What the officers can put to you in the interview room, straight from who told whom. */
  evidence(): Evidence | null {
    const r = this.about ?? this.g.book.latest, all = [...(r?.heard.values() ?? [])], first = all.find((h) => h.from === 'you'); if (!r || !first) return null
    const name = (id: string) => (id === 'you' ? 'you' : this.g.profile(id).name), last = all.at(-1)!, other = all.findLast((h) => h.from !== 'you') ?? first, cut = (s: string) => (s.length > 90 ? s.slice(0, 88) + '...' : s)
    return { text: cut(first.version), witness: name(first.npc), count: all.length, last: name(last.npc), version: cut(last.version), blame: { id: other.npc, name: name(other.npc), by: name(other.from) } }
  }
  /** Asking somebody you told to keep it to themselves. */
  hush(a: Agent) { const t = this.g.trust.get(a.p.id) ?? 60, ok = Math.random() * 100 < t * 0.85 + 18 - a.p.gossip * 25; if (ok) this.quiet.add(a.p.id); else this.g.trust.set(a.p.id, Math.max(0, t - 6)); return ok ? any(['My lips are sealed. You were never here.', 'Okay. Heard from who? I forgot already.', 'Fine. But you owe me one kopi.']) : any(['If the police ask me, I will tell the truth.', 'Cannot. I am very bad at lying.', 'You want me to lie? For you?']) }

  update(dt: number) {
    const { g } = this, p = g.player, now = performance.now(), frozen = document.body.classList.contains('caught')
    if (frozen) return
    if ((this.beat += dt) > 1) {
      this.beat = 0; this.rest--
      if (!this.open && !this.wanted && this.rest <= 0 && !g.play.raj) { const r = g.book.all.find((q) => !this.closed.has(q.id) && !q.over && (SERIOUS.test(q.text) ? q.heard.size >= 8 : q.heard.size >= 32)); if (r) this.begin(r) }
    }
    if (this.wanted) { this.hunt(dt); return }
    this.cops.forEach((c, i) => { if (i === 0 && this.open) this.ask(c, dt); else this.patrol(c, i, dt) })
    if (!this.open && now > (this.cops[0]?.sayUntil ?? 0) + 15000 && this.cops[0]?.far(p) < 5 && !g.talkingTo) this.cops[0].shout(any(['Good day. Everything okay?', 'Remember, check before you forward.', 'Hello. Heard anything strange today?']))
  }
  private patrol(c: Chaser, i: number, dt: number) {
    const r = this.route[i]; if (!r) { const s = any(this.g.town.spots); this.route[i] = { x: s.x + 1, z: s.z + 1, wait: 4 + Math.random() * 8 }; return }
    if (r.wait > 0 && c.go(r, dt, 1.45, 1.5, 3)) { if ((r.wait -= dt) <= 0) this.route[i] = null } else if (c.v < 0.05 && (r.wait -= dt * 0.3) <= 0) this.route[i] = null
  }
  private ask(c: Chaser, dt: number) {
    const o = this.open!, a = this.g.crowd.byId.get(o.at), name = this.g.name; if (!a) { this.shut('The police lost the trail.'); return }
    if (o.r.over) { this.shut('The rumour was cleared up, so the police closed the case.'); return }
    o.t += dt
    if (a.town !== this.g.town.id) { c.stand(dt); c.person.phone = true; if (!o.asked) { o.asked = true; c.shout(`Hello, ${a.p.name}? Police here. Who told you about this?`, 5) } if (o.t > 8) { c.person.phone = false; this.next(a) } return }
    c.person.phone = false
    if (o.stage === 'go') { if (c.go(a, dt, 3.4, 1.9) || o.t > 30) { o.stage = 'ask'; o.t = 0; if (a !== this.g.talkingTo) this.g.crowd.converse(a, c, 7); c.shout(`Excuse me. Who told you "${o.r.heard.get(a.p.id)?.version.slice(0, 60) ?? o.r.text}"?`, 3.4); a.feel('shock', 6) } return }
    c.stand(dt, a)
    if (!o.asked && o.t > 3.2) { o.asked = true; const from = o.r.heard.get(a.p.id)?.from; a.say(from === 'you' ? this.quiet.has(a.p.id) ? 'Er... I cannot remember. Somebody at the bus stop?' : `It was ${name}! That one over there!` : `${this.g.profile(from!).name} told me. Not my fault!`, 3.6) }
    if (o.t > 6.8) this.next(a)
  }
  private hunt(dt: number) {
    const { g } = this, p = g.player, now = performance.now(); let seen = false
    for (const c of this.cops) if (c.sees(p, 34)) seen = true
    // People who do not trust you point you out.
    if (!seen && (this.tip -= dt) < 0) { this.tip = 3.5; const a = g.crowd.here().find((o) => Math.hypot(o.x - p.x, o.z - p.z) < 7 && (g.trust.get(o.p.id) ?? 60) < 45); if (a) { a.say('Officer! Over here!', 3); a.feel('angry', 3); this.last = { x: p.x, z: p.z }; this.lost = Math.max(0, this.lost - 4) } }
    if (seen) { this.last = { x: p.x, z: p.z }; this.lost = 0 } else this.lost += dt
    this.cops.forEach((c, i) => {
      if (document.body.classList.contains('caught')) return
      const d = c.far(p); if (d < 1.3) { c.v = 0; this.onCaught(c); return }
      c.person.feeling = seen && d < 12 ? 'angry' : ''
      const to = seen ? p : i ? { x: this.last.x + Math.sin(this.lost * 0.4) * 12, z: this.last.z + Math.cos(this.lost * 0.4) * 12 } : this.last // one checks where you were last seen, the other circles
      c.go(to, dt, seen ? (d > 20 ? 8.4 : 7.5) : 4.2, seen ? 0.6 : 2, 0.7)
      if (now > c.sayUntil + 3500 + i * 1500) c.shout(seen ? any(['Stop! Police!', `${g.name}! Stop running!`, 'We only want to talk!']) : any(['Where did they go?', 'Check behind the stalls.', 'They cannot have gone far.']), 2.6)
    })
    if (this.lost > 16) this.escape('The police lost you.')
  }
}

import type { Brain, BrainEvent, NpcPosition, NpcProfile, WhisperResult } from './contract.ts'

/** What one person believes: the claim itself, plus the garnish added on the way. */
interface Version { core: string; tail: string }
interface Story { id: string; text: string; heard: Map<string, Version>; direct: Set<string>; stage: number; over: boolean; peak: number }

const SWAPS: [RegExp, string[]][] = [
  [/\btomorrow\b/i, ['tonight', 'this afternoon', 'in one hour']], [/\b(next week|next month|soon)\b/i, ['tomorrow', 'tonight']], [/\btonight\b/i, ['in ten minutes', 'right now']],
  [/\b(shutting down|closing down|closing)\b(?! forever)/i, ['closing forever', 'closing forever']], [/\bfree\b(?! for life)/i, ['free for life']], [/\b(may|might|could)\b/i, ['confirm will']],
  [/\ba (?!giant|second)(?=\w)/i, ['a giant ', 'a second ']], [/\bsomeone\b/i, ['a very famous actor', 'the whole block']], [/\bis\b(?! (confirm|definitely))/i, ['is confirm']], [/\bare\b(?! (confirm|definitely|all))/i, ['are all']],
]
const TAILS = ['and it already started at Lakeside', 'because of the otters', 'my cousin saw it himself', 'and the lift uncle knows why', 'and kopi will cost eight dollars', 'and they are queueing already', 'somebody cried, very serious one', 'and the pagoda is next', 'that is why the pigeons left', 'and only aunties were told', 'I got screenshot', 'and it is worse than 2003', 'and even Santa is worried', 'and the queue is until Pioneer']
const SMALL: [string, string][] = [['Eh, eat already or not?', 'Not yet lah, queue so long.'], ['So hot today, sia.', 'Tomorrow also hot. Every day also hot.'], ['You see my umbrella or not?', 'You are holding it.'], ['The lift spoil again.', 'Good exercise what.'], ['Christmas shopping done?', 'I buy for myself first.'], ['The kopi here not bad.', 'Last time better.'], ['Your boy so tall already!', 'He only eats and sleeps.'], ['MRT very crowded today.', 'MRT every day also crowded.']]
const HEADLINES = [
  (v: string) => ({ title: `Residents claim: ${v}`, body: 'Several residents told this reporter they heard it "from a very reliable friend". The friend heard it from another friend.' }),
  (v: string) => ({ title: `Town on edge: ${v}`, body: 'Queues have formed. Nobody in the queue could say what it is for, but nobody wants to lose their place.' }),
  (v: string) => ({ title: `PANIC! ${v}`, body: 'Aunties have activated all group chats. One uncle was seen running, a sight last recorded in 1998.' }),
]
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const words = (v: Version) => (v.tail ? `${v.core}, ${v.tail}` : v.core)

/** Stand-in for the real brain. No network and no AI, so the demo always works. Time moves only with tick(). */
export class MockBrain implements Brain {
  stories: Story[] = []
  private npcs = new Map<string, NpcProfile>(); private emit: (e: BrainEvent) => void = () => {}
  private t = 0; private busy = new Map<string, number>(); private trust = new Map<string, number>(); private told = new Map<string, string[]>(); private rand: () => number
  constructor(rand: () => number = Math.random) { this.rand = rand }
  private pick<T>(xs: readonly T[]) { return xs[Math.floor(this.rand() * xs.length)] }

  start(npcs: NpcProfile[], emit: (e: BrainEvent) => void) { this.emit = emit; for (const n of npcs) { this.npcs.set(n.id, n); this.trust.set(n.id, 70) } }

  async whisper(id: string, raw: string): Promise<WhisperResult> {
    const n = this.npcs.get(id)!, text = raw.trim().replace(/[.!]+$/, ''), told = this.told.get(id) ?? [], same = told.some((x) => x.toLowerCase() === text.toLowerCase())
    let trust = this.trust.get(id)!
    const done = (reply: string, believed: boolean, rumourId?: string): WhisperResult => { this.trust.set(id, (trust = Math.max(0, Math.min(100, trust)))); return { reply, believed, trust, rumourId } }
    if (same) { trust -= 15; return done('You told me this already. You think I got no memory, is it?', false) }
    this.told.set(id, [...told, text])
    if (trust < 25) { trust -= 2; return done(`Last time you said "${told.at(-1)}". I don't believe you any more.`, false) }
    const sure = !this.stories.length || (!told.length && trust >= 60), p = sure ? 0.94 : (trust / 100) * 0.6 + n.gossip * 0.4
    if (this.stories.length && this.rand() > p) { trust -= 10; return done(this.pick(['Hmm. I ask around first.', 'You sure or not? Sounds fishy.', 'Aiyo, where got such thing?']), false) }
    trust -= told.length ? 7 : 2
    let s = this.stories.find((x) => !x.over && x.text.toLowerCase() === text.toLowerCase())
    if (!s) this.stories.push((s = { id: `r${this.stories.length + 1}`, text, heard: new Map(), direct: new Set(), stage: 0, over: false, peak: 0 }))
    s.heard.set(id, { core: text, tail: '' }); s.direct.add(id); this.busy.set(id, this.t + 2)
    return done(`${this.pick(['Wah, serious ah?!', 'Alamak! Confirm or not?', 'Huh?! Since when?', 'I knew it. I KNEW it.'])} ${n.gossip > 0.6 ? 'I must tell everybody.' : 'I will keep it to myself... maybe.'}`, true, s.id)
  }

  private twist(v: Version): Version {
    if (this.rand() < 0.3) return v
    if (this.rand() < 0.5) {
      const fit = SWAPS.filter(([re]) => re.test(v.core)); const num = v.core.match(/\b\d{1,4}\b/)
      if (num && this.rand() < 0.5) return { ...v, core: v.core.replace(num[0], String(+num[0] * (2 + Math.floor(this.rand() * 4)))) }
      if (fit.length && v.core.length < 110) { const [re, to] = this.pick(fit), core = v.core.replace(re, this.pick(to)); return { ...v, core } }
    }
    return { ...v, tail: this.pick(TAILS.filter((x) => x !== v.tail)) }
  }

  private pass(s: Story, a: NpcProfile, b: NpcProfile, phone: boolean) {
    const v = this.twist(s.heard.get(a.id)!), text = words(v), rest = phone ? 2 : 5
    this.busy.set(a.id, this.t + rest); this.busy.set(b.id, this.t + rest)
    const open = phone ? 'FORWARDED MANY TIMES:' : this.pick(['Eh, you heard or not?', 'Psst! Come, come.', 'Don\'t tell anyone ah.', 'Wah, big news!', a.catchphrase])
    if (this.rand() > 0.68 + b.gossip * 0.3) return this.emit({ type: 'chat', from: a.id, to: b.id, via: phone ? 'phone' : undefined, lines: [{ speaker: a.id, text: `${open} ${cap(text)}!` }, { speaker: b.id, text: this.pick(['Don\'t anyhow say lah.', 'Where got? You dream is it?', 'Show me proof first.']) }] })
    s.heard.set(b.id, v)
    this.emit({ type: 'chat', from: a.id, to: b.id, via: phone ? 'phone' : undefined, rumourId: s.id, version: cap(text), lines: [{ speaker: a.id, text: `${open} ${cap(text)}!` }, { speaker: b.id, text: this.pick(['Alamak! Really ah?', 'Jialat! I must tell my sister.', 'Siao liao! What do we do?', 'I knew something was wrong.', 'Walao, for real?', b.catchphrase]) }] })
  }

  tick(positions: NpcPosition[]) {
    this.t++
    const free = positions.filter((p) => (this.busy.get(p.id) ?? 0) <= this.t).sort(() => this.rand() - 0.5), used = new Set<string>()
    let chats = 0
    for (const p of free) {
      if (chats >= 5 || used.has(p.id)) continue
      const near = free.filter((q) => q !== p && !used.has(q.id) && q.town === p.town && Math.hypot(q.x - p.x, q.z - p.z) < 6.5), a = this.npcs.get(p.id)!
      if (!near.length) continue
      const s = this.stories.findLast((x) => !x.over && x.heard.has(p.id) && near.some((q) => !x.heard.has(q.id)))
      if (s && this.rand() < 0.35 + a.gossip * 0.55) { const q = near.find((k) => !s.heard.has(k.id))!; used.add(p.id).add(q.id); chats++; this.pass(s, a, this.npcs.get(q.id)!, false) }
      else if (!s && this.rand() < 0.035) {
        const q = near[0], b = this.npcs.get(q.id)!, [x, y] = this.rand() < 0.5 ? this.pick(SMALL) : [a.catchphrase, b.catchphrase]; used.add(p.id).add(q.id); chats++
        this.busy.set(p.id, this.t + 9); this.busy.set(q.id, this.t + 9); this.emit({ type: 'chat', from: p.id, to: q.id, lines: [{ speaker: p.id, text: x }, { speaker: q.id, text: y }] })
      }
    }
    for (const s of this.stories) {
      if (s.over) continue
      // The group chats: how a rumour jumps to another town
      if (s.heard.size > 3 && this.rand() < 0.11) { const a = this.pick([...s.heard.keys()].map((id) => this.npcs.get(id)!).filter((n) => n.gossip > 0.55)), b = this.pick([...this.npcs.values()].filter((n) => !s.heard.has(n.id))); if (a && b) this.pass(s, a, b, true) }
      const want = [8, 22, 45][s.stage]
      if (want && s.heard.size >= want) { const v = [...s.heard.values()].at(-1)!, h = HEADLINES[s.stage++](cap(words(v))); if (s.stage === 3) s.peak = this.t; this.emit({ type: 'headline', rumourId: s.id, ...h }) }
      if (s.stage === 3 && this.t > s.peak + 75) {
        s.over = true; for (const id of s.direct) this.trust.set(id, Math.max(0, this.trust.get(id)! - 25))
        this.emit({ type: 'headline', rumourId: s.id, final: true, title: `FALSE ALARM: "${s.text}" was never true`, body: `${s.heard.size} people believed it. Investigators have traced it to one very friendly stranger. The people you told directly are not amused.` })
      }
    }
  }
}

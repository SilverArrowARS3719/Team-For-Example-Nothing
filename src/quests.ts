import type { Game } from './game.ts'
import type { Agent } from './npcs.ts'
import type { TownId } from './brain/contract.ts'

/** One thing to do: talk to `who`, reach a `place`, or make `test` come true. */
interface Step { text: string; who?: string; say?: string; button?: string; place?: RegExp; town?: TownId; found?: string; count?: number; test?: (g: Game, since: number) => number }
export interface Quest { id: string; title: string; giver: string; ask: string; accept: string; steps: Step[]; coins: number; seconds?: number }

const heard = (topic: RegExp, who?: string) => (g: Game, since: number) => Math.max(0, ...g.book.all.filter((r) => topic.test(r.text) && r.started > since).map((r) => (who ? Number(r.heard.has(who)) : r.heard.size)))
export const QUESTS: Quest[] = [
  { id: 'kopi', title: 'One kopi-O, still hot', giver: 'uncle-lim', coins: 40, seconds: 150, ask: 'You free or not? My knees cannot make it today. Bring this kopi-O to Uncle Bala before it gets cold.', accept: 'Pass me the kopi', steps: [
    { who: 'uncle-bala', text: 'Bring the kopi to Uncle Bala', say: 'Wah, still hot! Lim remembered, no sugar. Tell him the 5 o\'clock bus is on me.', button: 'Hand over the kopi' }, { who: 'uncle-lim', text: 'Tell Uncle Lim it is done', say: 'Still hot, he said? Good. You are not as useless as they say. Here, for your trouble.', button: 'Take the coins' }] },
  { id: 'kuih', title: 'Three boxes of kuih', giver: 'grandma-fatimah', coins: 60, ask: 'I made too much kuih again. Can you help this old lady send three boxes? Two here, one all the way in Chinese Garden.', accept: 'Of course, Nenek', steps: [
    { who: 'encik-rahman', text: 'Give a box to Encik Rahman', say: 'For me? Alamak, ondeh-ondeh! I did not see anything, I did not eat anything.', button: 'Give him the kuih' }, { who: 'siti-zubaidah', text: 'Give a box to Siti Zubaidah', say: 'No food in the library! ...Okay, one piece. Nobody saw.', button: 'Give her the kuih' }, { who: 'haji-ismail', text: 'Take the last box to Haji Ismail', say: 'She still remembers how I like it, after fifty years. Tell her I said thank you.', button: 'Give him the kuih' }, { who: 'grandma-fatimah', text: 'Go back to Grandma Fatimah', say: 'Fifty years, he said? *She laughs until she has to sit down.* You are a good child.', button: 'Say you are welcome' }] },
  { id: 'notes', title: 'Notes for the big exam', giver: 'mei-ling', coins: 60, ask: 'PSLE is next week and I left my notes at tuition! Mrs Wong has them, in Boon Lay. My mum will not let me take the MRT alone. Please?', accept: 'I will get them', steps: [
    { who: 'mrs-wong-bee-lian', text: 'Get the notes from Mrs Wong', say: 'Mei Ling left them again? Tell her page 14 will definitely come out. I did not say that.', button: 'Take the notes' }, { who: 'mei-ling', text: 'Bring the notes to Mei Ling', say: 'Page 14? She said that?! You are the best! I am going to study right now. After this video.', button: 'Hand over the notes' }] },
  { id: 'ring', title: 'The missing ring', giver: 'amelia-foo', coins: 70, ask: 'I am getting married in an hour and I lost my ring! I had it at the Pagoda for photos. Please do not tell Darius I am crying.', accept: 'I will look for it', steps: [
    { place: /Pagoda/, town: 'chinesegarden', text: 'Search around the Pagoda', found: 'No ring, but there are small wet paw prints leading to the lake...' }, { who: 'dr-nadia-karim', text: 'Ask Dr Nadia about the paw prints', say: 'Smooth-coated otter, definitely. They love shiny things. Look near the lotus pond, that is where the pups play.', button: 'Thank her' }, { place: /lotus pond/, town: 'chinesegarden', text: 'Look near the lotus pond', found: 'Something glitters between two stones. You found the ring!' }, { who: 'amelia-foo', text: 'Return the ring to Amelia', say: 'You found it! Is it... wet? I do not care. You are invited to the wedding!', button: 'Give her the ring' }] },
  { id: 'bubble', title: 'Secret menu', giver: 'jia-hui', coins: 60, ask: 'No customers for two hours! Can you start a rumour that we have a secret bubble tea menu? Just until lunch.', accept: 'I am good at that', steps: [
    { text: 'Get 10 people to believe a rumour about bubble tea', count: 10, test: heard(/bubble tea|secret menu|milk tea/i) }, { who: 'jia-hui', text: 'Go back to Jia Hui', say: 'They keep asking for "the secret one". I just add more pearls. You are a genius!', button: 'Take your share' }] },
  { id: 'detective', title: 'The junior detective', giver: 'arjun-dev', coins: 80, ask: 'I am investigating who really starts all the rumours. You look like you know people. Will you be my partner?', accept: 'I am in, detective', steps: [
    { who: 'auntie-mei', text: 'Question Auntie Mei, the gossip queen', say: 'Me? I only repeat what I hear! Ask that boy Ravi. His phone never stops.', button: 'Write it down' }, { who: 'ravi-kumar', text: 'Question Ravi Kumar', say: 'I just forward, bro. Forwarding is not a crime. Eunice has screenshots of everything.', button: 'Write it down' }, { who: 'eunice-koh', text: 'Get the screenshots from Eunice', say: 'Eighty-six screenshots, sorted by date. Most of them say... your name. I will email you.', button: 'Gulp' }, { who: 'arjun-dev', text: 'Report to Arjun', say: 'So all the clues point to... you?! That is the best twist ever. Case closed, partner.', button: 'Shake hands' }] },
  { id: 'bird', title: 'Bring back Ah Huat', giver: 'uncle-seng', coins: 50, ask: 'My mata puteh flew away! Ah Huat likes children and noise. Try the dragon playground.', accept: 'I will find him', steps: [
    { place: /dragon playground/, town: 'lakeside', text: 'Look at the dragon playground', found: 'One small feather on the dragon\'s nose. Somebody here must have seen him.' }, { who: 'benjamin-tay', text: 'Ask Benjamin Tay', say: 'The bird? He likes my dragon! I gave him biscuit. He is sleeping in my bag. You can have him if you say I am the boss.', button: 'You are the boss' }, { who: 'uncle-seng', text: 'Carry Ah Huat home to Uncle Seng', say: 'Ah Huat! You naughty boy! ...Why does he smell like biscuit?', button: 'Hand him over' }] },
]
export const QUEST_FOLK = new Set(QUESTS.flatMap((q) => [q.giver, ...q.steps.map((s) => s.who)]).filter((x): x is string => !!x))

/** Which quest is on, how far along it is, and where to go next. */
export class Quests {
  g: Game; done = new Set<string>(); now: Quest | null = null; at = 0; left = 0; private since = 0
  onChange = () => {}; onDone = (_q: Quest) => {}
  constructor(g: Game) { this.g = g; for (const id of QUEST_FOLK) g.crowd.stay.add(id) }
  get step() { return this.now?.steps[this.at] ?? null }
  offer(id: string) { return this.now ? null : QUESTS.find((q) => q.giver === id && !this.done.has(q.id)) ?? null }
  /** What this person has to say about a quest, and the button that moves it on. */
  talk(a: Agent): { say: string; button: string; act: () => void } | null {
    const s = this.step; if (s?.who === a.p.id) return { say: s.say!, button: s.button!, act: () => this.next() }
    const q = this.offer(a.p.id); return q && { say: q.ask, button: q.accept, act: () => this.start(q) }
  }
  start(q: Quest) { this.now = q; this.at = 0; this.since = performance.now(); this.left = q.seconds ?? 0; this.onChange() }
  drop() { this.now = null; this.onChange() }
  private next() { const q = this.now!; this.left = 0; if (++this.at < q.steps.length) { this.onChange(); return } this.now = null; this.done.add(q.id); this.g.play.earn(q.coins); this.onDone(q); this.onChange() }
  get progress() { const s = this.step; return s?.test ? Math.min(s.count!, s.test(this.g, this.since)) : 0 }
  /** Where the marker should point. In another town, it points at the train. */
  target(): { x: number; z: number; town: TownId; label: string } | null {
    const s = this.step, { town, crowd } = this.g; if (!s) return null
    const gate = (to: TownId) => ({ x: town.gate.x, z: town.gate.z, town: to, label: 'Take the train' })
    if (s.who) { const a = crowd.byId.get(s.who)!; return a.town === town.id ? { x: a.x, z: a.z, town: a.town, label: a.p.name } : gate(a.town) }
    if (s.place) { if (s.town !== town.id) return gate(s.town!); const p = town.spots.find((q) => s.place!.test(q.name)); return p ? { x: p.x, z: p.z, town: town.id, label: p.name.replace(/^the /, '') } : null }
    return null
  }
  update(dt: number) {
    const s = this.step; if (!s) return
    if (s.place) { const t = this.target(); if (t && t.town === this.g.town.id && Math.hypot(t.x - this.g.player.x, t.z - this.g.player.z) < 4) { this.g.tell('toast', s.found!); this.next() } }
    else if (s.test && s.test(this.g, this.since) >= s.count!) this.next()
    if (this.left > 0 && !this.g.talkingTo && (this.left -= dt) <= 0) { const q = this.now!; this.drop(); this.g.tell('toast', `Too late. "${q.title}" is over. Go back and ask again.`) }
  }
}

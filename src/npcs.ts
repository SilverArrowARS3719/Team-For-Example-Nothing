import * as THREE from 'three'
import data from './data/npcs.json' with { type: 'json' }
import type { NpcProfile, TownId } from './brain/contract.ts'
import { Person, type Feeling, type Look } from './people.ts'
import type { Grid, Pt, Town } from './world.ts'
import { ease, pick, turn } from './util.ts'

export type Npc = NpcProfile & { look: Look }
export const NPCS = data as Npc[]
export const npcById = new Map(NPCS.map((n) => [n.id, n]))
/** Where people gather while you are in another town. */
const HUB: Record<TownId, Pt> = { boonlay: [-30, 183], lakeside: [-10, 55], chinesegarden: [-20, 125] }
const TOWNS: TownId[] = ['boonlay', 'lakeside', 'chinesegarden']

/** A* on a 2 m lattice, checking the ground between points so nobody walks through a wall. */
export function findPath(g: Grid, from: Pt, to: Pt, limit = 14000): Pt[] | null { const s = search(g, from, to, limit); for (;;) { const r = s.next(); if (r.done) return r.value } }
/** The same search in small slices, so a long route can be worked out over several frames without a hitch. */
export function* search(g: Grid, from: Pt, to: Pt, limit = 14000): Generator<void, Pt[] | null> {
  const N = g.half, key = (i: number, j: number) => (j + N) * 4096 + i + N, clear = (x0: number, z0: number, x1: number, z1: number) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / 0.45); for (let k = 1; k <= n; k++) if (!g.fits(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n, 0.3)) return false; return true }
  if (clear(...from, ...to)) return [to]
  const start: [number, number] = [Math.round(from[0] / 2), Math.round(from[1] / 2)], cost = new Map([[key(...start), 0]]), back = new Map<number, number>(), heap: [number, number, number][] = [[0, ...start]]
  const pos = (k: number): Pt => [((k % 4096) - N) * 2, (Math.floor(k / 4096) - N) * 2]
  for (let steps = 0; heap.length && steps < limit; steps++) {
    const top = heap[0], last = heap.pop()!; if (steps % 60 === 59) yield
    if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c } heap[i] = last }
    const [, i, j] = top, x = i === start[0] && j === start[1] ? from[0] : i * 2, z = i === start[0] && j === start[1] ? from[1] : j * 2, k = key(i, j), base = cost.get(k)!
    if (Math.hypot(x - to[0], z - to[1]) < 3.2 && clear(x, z, ...to)) {
      const raw: Pt[] = [to]; for (let q: number | undefined = k; q !== undefined && q !== key(...start); q = back.get(q)) raw.push(pos(q)); raw.reverse()
      const out: Pt[] = []; let at = from, n = 0 // straighten the zigzag, but keep to crossings
      while (n < raw.length) { let far = n; for (let m = n + 1; m < Math.min(raw.length, n + 9); m++) { if (g.kind[g.i(...raw[m])] === 1 || !clear(...at, ...raw[m])) break; far = m } out.push((at = raw[far])); n = far + 1 }
      return out
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue
      const X = (i + a) * 2, Z = (j + b) * 2, q = key(i + a, j + b), gi = g.i(X, Z); if (gi < 0 || g.blocked[gi]) continue
      const c = base + (a && b ? 1.414 : 1) * (g.kind[gi] === 1 ? 4 : g.kind[gi] === 2 ? 0.9 : 1.1)
      if (c >= (cost.get(q) ?? 1e9) || !clear(x, z, X, Z)) continue
      cost.set(q, c); back.set(q, k); const node: [number, number, number] = [c + Math.hypot(X - to[0], Z - to[1]) / 2, i + a, j + b]
      heap.push(node); let n = heap.length - 1; while (n > 0) { const p = (n - 1) >> 1; if (heap[p][0] <= node[0]) break; heap[n] = heap[p]; n = p } heap[n] = node
    }
  }
  return null
}

export class Agent {
  p: Npc; town: TownId; x: number; z: number; face = 0; person: Person | null = null
  path: Pt[] = []; seek: Generator<void, Pt[] | null> | null = null; v = 0; wait = 0; talk = 0; with: { x: number; z: number } | null = null; panic = false; hurry = false; goal = ''; leaving = false
  bubble = { text: '', until: 0 }; mood: Feeling = ''; moodUntil = 0
  feel(m: Feeling, seconds: number) { this.mood = m; this.moodUntil = performance.now() + seconds * 1000 }
  constructor(p: Npc, i: number) { this.p = p; this.town = p.town; const a = i * 2.4; this.x = HUB[p.town][0] + Math.cos(a) * 25; this.z = HUB[p.town][1] + Math.sin(a) * 25; this.wait = Math.random() * 6 }
  say(text: string, seconds: number) { this.bubble = { text, until: performance.now() + seconds * 1000 } }
}

/** Where each sort of person likes to be. People drift to other places too, just less often. */
const HABITS: [RegExp, RegExp, RegExp][] = [ // job, daytime, evening
  [/student|pupil|monitor|clown|captain|prodigy/i, /Library|void deck|main lawn/, /pasar|fair|Jurong Point/],
  [/kid|dragon|dinosaur|tycoon|detective|cosplayer/i, /playground|dice|ludo|Pagoda|Jurong Point/, /pasar|fair|playground/],
  [/bus captain|taxi/i, /bus interchange|MRT/, /Kopitiam|pasar/], [/train station|architect|engineer|lawyer|pilot/i, /MRT|Library/, /Kopitiam|pasar|fair/],
  [/librarian|teacher|principal|designer/i, /Library|path/, /Library|pasar|fair/], [/mall|phone shop|bubble|barber|santa|influencer|baker/i, /Jurong Point/, /Jurong Point|pasar|fair/],
  [/hawker|seller|cook|prata|kuih|noodle|kopi|ice cream|durian/i, /Kopitiam|picnic|pasar|void deck/, /pasar|fair|Kopitiam/],
  [/lake|otter|boat|fisherman|ranger|koi|bird|kite|cat/i, /lake|boardwalk|lotus|Boat/, /lake|path|Pagoda/], [/garden|bonsai|tai chi|yoga|runner|fitness|pagoda|photographer|bride|tour|painter/i, /garden|lawn|Pagoda|boardwalk/, /fair|Pagoda|pasar/],
]
const habit = (a: Agent, evening: boolean) => HABITS.find(([job]) => job.test(a.p.job))?.[evening ? 2 : 1] ?? (evening ? /pasar|fair|Kopitiam/ : a.p.age > 60 ? /Kopitiam|void deck|lawn/ : null)

/** Uncle Lim minds his stall; the opening hint sends you there. */
const home = (a: Agent, t: Town) => (a.p.id === 'uncle-lim' ? t.spots.find((s) => s.name.startsWith('Uncle Lim')) : undefined)

export class Crowd {
  agents = NPCS.map((p, i) => new Agent(p, i)); byId = new Map(this.agents.map((a) => [a.p.id, a])); town: Town | null = null
  /** Set by the game: has this person heard any rumour? */
  knows: (id: string) => boolean = () => false
  /** Where believers are running to right now. */
  rush: Pt | null = null; evening = false
  /** People with something for you to do stay in their own town, so you can find them. */
  stay = new Set<string>()
  /** Walks somebody straight over to a point. */
  send(a: Agent, to: { x: number; z: number }) { const g = this.town!.grid; a.talk = 0; a.with = null; a.path = []; a.hurry = true; a.goal = 'you'; a.seek = search(g, [a.x, a.z], g.snap(to.x, to.z), 6000) }

  here() { return this.agents.filter((a) => a.town === this.town?.id) }
  /** Bodies are built a few at a time so the loading bar can move. */
  async enter(town: Town, progress: (k: number) => void) {
    for (const a of this.agents) if (a.person) a.person.root.removeFromParent()
    this.town = town; const list = this.here()
    for (const [i, a] of list.entries()) {
      const s = home(a, town) ?? pick(Math.random, town.spots); this.settle(a, s.x, s.z, s.r)
      if (!a.person) { a.person = new Person(a.p.look, a.p.age, a.p.id); a.person.addFar(a.p.look, a.p.age, a.p.id); if (i % 3 === 0) { progress(i / list.length); await new Promise((r) => setTimeout(r)) } }
      town.group.add(a.person.root)
    }
  }
  private settle(a: Agent, x: number, z: number, r: number) {
    const g = this.town!.grid
    for (let k = 0; k < 14; k++) { const q = Math.random() * 6.3, d = Math.sqrt(Math.random()) * r, p: Pt = [x + Math.cos(q) * d, z + Math.sin(q) * d]; if (g.reachable(...p) && g.fits(...p) && !this.agents.some((o) => o !== a && o.town === a.town && Math.hypot(o.x - p[0], o.z - p[1]) < 1.1)) { [a.x, a.z] = p; break } if (k === 13) { a.x = x; a.z = z } }
    a.path = []; a.seek = null; a.wait = 2 + Math.random() * 12; a.face = Math.random() * 6.3
  }
  /** Two people stop and face each other. */
  converse(a: Agent, b: { x: number; z: number }, seconds: number) { a.with = b; a.talk = Math.max(a.talk, seconds); a.path = []; a.seek = null; a.wait = seconds + 0.5 }

  private plan(a: Agent) {
    const t = this.town!, g = t.grid; let to: Pt
    const fresh = this.knows(a.p.id) && Math.random() < 0.35 + a.p.gossip * 0.6
    const target = fresh && this.here().filter((o) => o !== a && !this.knows(o.p.id) && !o.talk).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[Math.floor(Math.random() * 2)]
    const rush = this.rush && this.knows(a.p.id) && Math.hypot(this.rush[0] - a.x, this.rush[1] - a.z) > 7 ? this.rush : null
    a.hurry = !!target || !!rush
    if (rush) { const q = Math.random() * 6.3, d = 1.5 + Math.random() * 4.5; to = g.snap(rush[0] + Math.cos(q) * d, rush[1] + Math.sin(q) * d); a.goal = 'the crowd' }
    else if (target) { const d = Math.atan2(a.x - target.x, a.z - target.z); to = g.snap(target.x + Math.sin(d) * 1.4, target.z + Math.cos(d) * 1.4); a.goal = target.p.name }
    else if (Math.random() < 0.035 && !this.stay.has(a.p.id) && a.p.id !== 'uncle-lim') { to = [t.gate.x, t.gate.z]; a.leaving = true; a.goal = 'the train' }
    else {
      // Uncle Lim minds his stall. Everyone else has their own haunts, and prefers somewhere close.
      const like = habit(a, this.evening)
      const s = home(a, t) ?? t.spots.map((s) => ({ s, k: Math.random() * 90 + Math.hypot(s.x - a.x, s.z - a.z) - (like?.test(s.name) ? 95 : 0) })).sort((p, q) => p.k - q.k)[Math.random() < 0.5 ? 0 : 1].s
      const q = Math.random() * 6.3, d = Math.sqrt(Math.random()) * s.r; to = g.snap(s.x + Math.cos(q) * d, s.z + Math.sin(q) * d); a.goal = s.name
    }
    a.seek = search(g, [a.x, a.z], to)
  }

  update(dt: number, player: { x: number; z: number }, cam: THREE.Vector3) {
    const until = performance.now() + 1.2 // at most this many milliseconds a frame on working out routes
    for (const a of this.agents) {
      const local = a.town === this.town?.id
      if (!local) { // elsewhere: drift between a handful of meeting points
        if (a.talk > 0) { a.talk -= dt; continue }
        if (!a.path.length) { a.wait -= dt; if (a.wait < 0) { const k = Math.floor(Math.random() * 5) * 1.257; const [hx, hz] = HUB[a.town]; a.path = [[hx + Math.cos(k) * 22 + Math.random() * 6, hz + Math.sin(k) * 22 + Math.random() * 6]]; a.wait = 4 + Math.random() * 10; if (Math.random() < 0.03 && !this.stay.has(a.p.id)) this.travel(a) } }
        else { const [x, z] = a.path[0], d = Math.hypot(x - a.x, z - a.z), s = 2 * dt; if (d < s) a.path = []; else { a.x += ((x - a.x) / d) * s; a.z += ((z - a.z) / d) * s } }
        continue
      }
      const g = this.town!.grid, b = a.person; if (!b) continue
      let v = 0
      if (a.talk > 0) { a.talk -= dt; if (a.with) a.face = turn(a.face, Math.atan2(a.with.x - a.x, a.with.z - a.z), ease(7, dt)); if (a.talk <= 0) a.with = null }
      else if (a.path.length) {
        const [x, z] = a.path[0], dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); v = a.panic ? 4.6 : a.goal === 'the crowd' ? 4.4 : a.hurry ? 2.5 : 1.25 + (a.p.age < 14 ? 0.5 : a.p.age > 65 ? -0.35 : 0)
        const near = Math.hypot(player.x - a.x - (dx / d) * 0.8, player.z - a.z - (dz / d) * 0.8) < 0.6
        if (near) v = 0
        if (d < 0.25 + v * dt) { a.path.shift(); if (!a.path.length) { if (a.leaving) { a.leaving = false; this.travel(a); continue } a.wait = a.hurry || a.panic ? 1.5 + Math.random() * 3 : 6 + Math.random() * 16 } }
        else { a.v += (v - a.v) * ease(6, dt); a.x += (dx / d) * a.v * dt; a.z += (dz / d) * a.v * dt; a.face = turn(a.face, Math.atan2(dx, dz), ease(8, dt)) }
      } else if (a.seek) { while (performance.now() < until) { const r = a.seek.next(); if (r.done) { a.seek = null; a.path = r.value ?? []; if (!a.path.length) { a.wait = 1 + Math.random() * 3; a.leaving = false } break } } }
      else { a.wait -= dt; if (a.wait <= 0) this.plan(a) }
      for (const o of this.agents) if (o !== a && o.town === a.town) { const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz); if (d < 0.75 && d > 0.01) { const x = a.x + (dx / d) * dt, z = a.z + (dz / d) * dt; if (g.fits(x, z)) { a.x = x; a.z = z } } }
      if (!v) a.v *= 1 - ease(8, dt); b.root.position.set(a.x, 0, a.z); b.root.rotation.y = a.face; b.speed = a.v; b.talking = a.talk > 0 && a.bubble.until > performance.now(); b.feeling = a.moodUntil > performance.now() ? a.mood : ''; b.panic = a.panic && (v > 0 || a.talk <= 0) ? 1 : 0
      const far = Math.hypot(cam.x - a.x, cam.z - a.z); b.root.visible = far < 130 && far > 0.7; if (far < 90) b.update(dt); b.near(far < 13, far < 45)
    }
  }
  private travel(a: Agent) {
    a.town = pick(Math.random, TOWNS.filter((t) => t !== a.town)); a.path = []; a.wait = 3
    if (a.town === this.town?.id) { a.x = this.town.gate.x; a.z = this.town.gate.z; if (!a.person) { a.person = new Person(a.p.look, a.p.age, a.p.id); a.person.addFar(a.p.look, a.p.age, a.p.id) } this.town.group.add(a.person.root) }
    else { a.person?.root.removeFromParent(); a.x = HUB[a.town][0] + Math.random() * 20; a.z = HUB[a.town][1] + Math.random() * 20 }
  }
}

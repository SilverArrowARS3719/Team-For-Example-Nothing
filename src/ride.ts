import * as THREE from 'three'
import type { TownId } from './brain/contract.ts'
import { NPCS } from './npcs.ts'
import { Person, type Look } from './people.ts'
import { model } from './model.ts'
import { plantMeshes } from './plants.ts'
import { PLAIN } from './walkers.ts'
import { Town, type Pt } from './world.ts'
import { clamp, ease, pick, rng, turn } from './util.ts'

const LINE: TownId[] = ['boonlay', 'lakeside', 'chinesegarden']
const NAME: Record<TownId, string> = { boonlay: 'Boon Lay', lakeside: 'Lakeside', chinesegarden: 'Chinese Garden' }, NO: Record<TownId, string> = { boonlay: 'EW27', lakeside: 'EW26', chinesegarden: 'EW25' }
const CARS = [-19.5, 0, 19.5], DOORS = CARS.flatMap((c) => [c - 6.4, c, c + 6.4]), W = 0.95
/** One stop to the next: metres, speed limit and how hard it pulls away and brakes. */
const RUN = 440, TOP = 20, PULL = 2, TILE = 220

type Phase = 'away' | 'coming' | 'open' | 'closing' | 'leaving'
interface Side { s: 1 | -1; group: THREE.Group; left: THREE.Group; right: THREE.Group; gateL: THREE.Group; gateR: THREE.Group; phase: Phase; t: number; open: number; x: number; ends: boolean }
interface Rider { person: Person; x: number; z: number; face: number; on: Side | null; path: Pt[]; gone: boolean }

/** The platform and the train. Riding works the way it feels: the train stays put and the island slides past the windows. */
export class Ride {
  town: Town; group = new THREE.Group(); at: TownId = 'boonlay'; aboard: Side | null = null; near = false; speed = 0; to: TownId | null = null
  say: (text: string, kind?: 'chime' | 'close' | 'info') => void = () => {}
  private steps!: THREE.Mesh; private platform = new THREE.Group(); private land = new THREE.Group(); private names = {} as Record<TownId, THREE.Group>; private sides: Side[] = []; private riders: Rider[] = []; private gone = 0; private slid = 0; private told = false

  constructor() {
    const t = (this.town = new Town('lakeside', { name: 'East-West Line', half: 64, buildings: [], roads: [], paths: [], rail: [], water: [], parks: [], busStops: [] }))
    this.scenery(t); this.hall(t); t.part(this.platform)
    for (const id of LINE) { this.boards(t, id); this.names[id] = t.part(); this.platform.add(this.names[id]) }
    for (const s of [1, -1] as const) {
      this.train(t, s); const side = { s, group: t.part(), phase: 'away', t: 0, open: 0, x: 0, ends: false } as unknown as Side
      const leaf = (k: number, gate: boolean) => { for (const d of DOORS) this.leaf(t, d, k, s, gate); return t.part() }
      side.left = leaf(-1, false); side.right = leaf(1, false); side.gateL = leaf(-1, true); side.gateR = leaf(1, true); side.group.add(side.left, side.right); this.platform.add(side.gateL, side.gateR); this.sides.push(side); this.group.add(side.group)
    }
    t.bare(); this.group.add(this.platform, this.land)
  }

  // ---- building it ----
  private scenery(t: Town) {
    const r = rng('line'), plants: Parameters<typeof plantMeshes>[0] = [], box = (x: number, z: number, w: number, d: number): Pt[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], half = TILE / 2
    t.box(0, -0.4, 0, TILE, 0.3, 900, '#6f9a45'); for (const [z, w, c] of [[24, 11, '#54565a'], [-28, 14, '#54565a'], [33, 3, '#b9b6ae'], [-38, 3, '#b9b6ae']] as const) t.box(0, -0.15, z, TILE, 0.12, w, c)
    for (let x = -half + 2; x < half; x += 5.5) for (const z of [24, -28]) t.box(x, -0.02, z, 2.4, 0.03, 0.16, '#efece4')
    let n = 201; for (const [z, step, d] of [[62, 73.33, 13], [-66, 73.33, 13], [112, 55, 14], [-118, 55, 14]] as const) for (let x = -half + step / 2; x < half; x += step) t.hdb({ poly: box(x, z + (r() - 0.5) * 8, step * 0.72, d), kind: 'residential', no: String(n++), h: 34 + r() * 26 })
    for (let i = 0; i < 90; i++) { const s = r() < 0.5 ? 1 : -1; plants.push({ x: (r() - 0.5) * TILE, z: s * pick(r, [14, 17, 40, 43, 46, 84, 90]), s: 0.8 + r() * 0.5, k: 'far' }) }
    for (let x = -half + 10; x < half; x += 36.66) for (const s of [1, -1]) { const z = s > 0 ? 17.5 : -20; t.cyl(x, 0, z, 0.09, 8, '#a7adb0', 0.06, 6); t.box(x, 7.9, z + s * 1.2, 0.2, 0.08, 2.4, '#fff8e4', 0, 'light') }
    for (let i = 0; i < 9; i++) { const x = -half + 12 + i * 24, z = i % 2 ? 21.5 : -31, c = pick(r, ['#f3efe6', '#c4302b', '#2f5a8c', '#d9a62f', '#2f6fd0']); t.box(x, 0.3, z, 4.2, 0.6, 1.75, c); t.box(x - 0.2, 0.9, z, 2.2, 0.55, 1.5, '#2b3a45') }
    // The viaduct: slab, walls, rails and sleepers
    for (const s of [1, -1]) { t.box(0, 6.7, 5.4 * s, TILE, 0.9, 7.8, '#cfcabf') ; // a slot in the middle for the escalator
      for (let x = -half; x < half; x += 10) t.box(x + 5, 7.6, 9.25 * s, 9.9, 1.15, 0.2, '#dedacf'); for (const q of [5.78, 7.22]) t.box(0, 7.72, q * s, TILE, 0.14, 0.08, '#8f8b84') }
    for (let x = -half; x < half; x += 0.75) for (const s of [1, -1]) t.box(x, 7.6, 6.5 * s, 0.26, 0.1, 2.3, '#8c877d')
    for (let x = -half + 10; x < half; x += 36.66) { t.cyl(x, 0, 0, 1.1, 6.7, '#c9c4b8', 1.1, 14); t.box(x, 5.6, 0, 2, 1.1, 15, '#c9c4b8') }
    const tile = t.part(); for (const m of plantMeshes(plants, r)) tile.add(m); tile.traverse((o) => (o.castShadow = false)); t.ghost()
    for (const k of [-1, 0, 1]) { const c = k ? tile.clone() : tile; c.position.x = k * TILE; this.land.add(c) } this.land.position.y = -8.7
  }
  private hall(t: Town) {
    const F = '#d9d7d0', H = 4.7; t.block(0, 0, 66, 9, 0, 0, H)
    for (const [x, w, z, d] of [[-12, 40, 0, 9.1], [24, 16, 0, 9.1], [12, 8, 3, 3.1], [12, 8, -3, 3.1]]) { t.box(x, -0.9, z, w, 0.88, d, '#b9b5ab'); t.flat([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], 0, F, true, 'tile') }
    // The escalator down to the gates, with a landing plate where the steps come out
    this.steps = model((a) => { for (let i = 0; i < 13; i++) { a(8.35 + i * 0.7, -0.5 - i * 0.5, 0, 0.7, 0.55, 2.6, '#596068'); a(8.67 + i * 0.7, -0.224 - i * 0.5, 0, 0.05, 0.012, 2.6, '#f0c02e') } }); this.platform.add(this.steps)
    t.box(8.35, -0.07, 0, 0.7, 0.08, 2.6, '#aab0b4')
    // The shaft around it, with the ticket hall floor at the bottom
    for (const z of [1.42, -1.42]) t.box(13, -6.6, z, 10, 5.8, 0.1, '#e4e0d6'); t.box(18, -6.6, 0, 0.1, 5.8, 2.9, '#e4e0d6'); t.box(13, -6.7, 0, 10, 0.1, 2.9, '#c9c4b8'); t.box(17.9, -3.2, 0, 0.06, 0.5, 2.4, '#fff6df')
    t.block(12.2, 0, 8, 3.4, 1.1); t.lifts.push({ x: 8.2, z: 0, c: 1, s: 0, L: 8.4, H: -6, wide: true }); for (const s of [1, -1]) { t.box(12, 0, 1.5 * s, 8.2, 1.05, 0.08, '#9fc9d6', 0, 'glass'); t.box(12, 1.05, 1.5 * s, 8.2, 0.07, 0.14, '#2b2f33') } t.box(16.05, 0, 0, 0.1, 1.1, 3, '#c9cdce')
    for (const s of [1, -1]) {
      t.box(0, 0.004, 3.65 * s, 64, 0.012, 0.32, '#e7b52c'); for (const d of DOORS) { t.box(d, 0.006, 3.1 * s, 1.5, 0.012, 0.5, '#2f7d4f'); for (const k of [-1.25, 1.25]) t.box(d + k, 0.006, 3.1 * s, 0.14, 0.012, 1.1, '#e7b52c') }
      // Waist-high glass gates along the edge
      let from = -31.5; for (const d of [...DOORS, 31.5 + W]) { const a = from, b = d - W, w = b - a; if (w > 0.1) { t.box((a + b) / 2, 0, 4.42 * s, w, 0.22, 0.16, '#8f979b'); t.box((a + b) / 2, 0.22, 4.42 * s, w - 0.1, 1, 0.04, '#bfe0e8', 0, 'glass'); t.box((a + b) / 2, 1.22, 4.42 * s, w, 0.12, 0.2, '#c9cdce'); for (const x of [a + 0.14, b - 0.14]) t.box(x, 0, 4.42 * s, 0.28, 1.36, 0.26, '#dfe3e3') } from = d + W }
      t.quad('seam', [[-33, 5.35, 0], [33, 5.35, 0], [33, 4.7, 8.9 * s], [-33, 4.7, 8.9 * s]], [0, 1, 0.07 * s], '#9a4a35', [[0, 0], [5, 0], [5, 3], [0, 3]]); t.quad('plain', [[-33, 5.2, 0], [33, 5.2, 0], [33, 4.58, 8.9 * s], [-33, 4.58, 8.9 * s]], [0, -1, 0], '#eceae3'); t.box(0, 4.5, 8.9 * s, 66, 0.3, 0.12, '#e8e4d8')
      for (let x = -29; x < 32; x += 5) t.box(x, 4.72, 2.4 * s, 3.4, 0.05, 0.2, '#fff6df', 0, 'light')
    }
    for (let x = -28; x <= 28; x += 8) { if (x > 7 && x < 17) continue; t.cyl(x, 0, 0, 0.32, 5.1, '#e9e6dd', 0.32, 18); t.cyl(x, 0, 0, 0.36, 0.5, '#6f777b', 0.36, 18); t.block(x, 0, 0.7, 0.7, 4) }
    for (const x of [-24, -16, -8, 20]) { t.solid(x + 4, 0, 2.6, 0.46, 0.55, '#c7a06a'); t.box(x + 4, 0.46, 0, 2.6, 0.05, 0.6, '#d9b47c') }
    for (const x of [-4.2, 27]) { t.solid(x, 1.4, 0.75, 0.9, 0.5, '#3f7d5a'); t.sign('Recycle', x, 0.62, 1.66, 0.6, 0.2, 0, '#3f7d5a', '#fff') }
    t.box(7.6, 2.75, 0, 0.12, 0.5, 2.4, '#22282d')
  }
  private boards(t: Town, id: TownId) {
    for (const x of [-22, -10, 2, 24]) for (const s of [1, -1]) { t.box(x, 3.35, 2.2 * s, 3.5, 0.62, 0.1, '#1f3d2d'); for (const k of [-1.4, 1.4]) t.cyl(x + k, 3.97, 2.2 * s, 0.02, 0.8, '#8f979b', 0.02, 5); for (const f of [0, Math.PI]) t.sign(`${NO[id]}  ${NAME[id]}`, x, 3.66, 2.2 * s + (f ? -0.06 : 0.06), 3.3, 0.5, f, '#0a7a42', '#ffffff') }
    for (const s of [1, -1] as const) { const ends = id === (s > 0 ? 'chinesegarden' : 'boonlay'), to = ends ? 'Trains end here' : `Platform ${s > 0 ? 'A' : 'B'}  To ${s > 0 ? 'Chinese Garden' : 'Boon Lay'}`; for (const x of [-16, 4.4, 19]) { t.box(x, 2.72, 3.5 * s, 4.1, 0.5, 0.08, '#22282d'); for (const k of [-1.8, 1.8]) t.cyl(x + k, 3.2, 3.5 * s, 0.018, 1.6, '#8f979b', 0.018, 5); t.sign(to, x, 2.97, 3.5 * s - s * 0.05, 3.9, 0.42, s > 0 ? Math.PI : 0, '#22282d', ends ? '#ff9a7a' : '#ffd257') } }
    for (const s of [1, -1]) for (const x of [-25, 25]) t.sign(NAME[id], x, 1.95, 9.05 * s, 6, 1.1, s > 0 ? Math.PI : 0, '#f4f1e8', '#1f3d2d')
    t.sign(`Exit to ${NAME[id]}`, 7.52, 3, 0, 2.3, 0.4, -Math.PI / 2, '#22282d', '#ffd257')
  }
  private train(t: Town, s: 1 | -1) {
    const WALL = '#f1f2ee', z = (v: number) => v * s, straps = new THREE.TorusGeometry(0.075, 0.013, 6, 12)
    t.block(0, z(6.5), 59, 4, 0, 0, 2.4); t.block(0, z(4.75), 60, 0.5, 2.5); t.block(0, z(8.25), 60, 0.5, 2.5)
    CARS.forEach((c, i) => {
      const seat = ['#c8372d', '#2f7d4f', '#2f5fa8'][i], box = (x: number, y: number, v: number, w: number, h: number, d: number, col: string, m: 'plain' | 'light' | 'glass' = 'plain') => t.box(c + x, y, z(v), w, h, d, col, 0, m)
      box(0, -0.12, 6.5, 19.3, 0.12, 3.1, '#7d858a'); box(0, -0.95, 6.5, 17, 0.8, 2.3, '#2b2f33'); for (const x of [-6.6, 6.6]) for (const k of [-0.9, 0.9]) for (const v of [5.78, 7.22]) t.shape(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 16), c + x + k, -0.6, z(v), '#4b4f54', [Math.PI / 2, 0, 0])
      box(0, 2.42, 6.5, 19.3, 0.05, 3.1, '#f4f5f2'); box(0, 2.47, 6.5, 19.3, 0.32, 2.9, '#c9cdca'); for (let x = -8; x <= 8; x += 3.2) for (const v of [5.95, 7.05]) box(x, 2.385, v, 2.5, 0.03, 0.16, '#fffdf2', 'light')
      for (const near of [true, false]) {
        const v = near ? 4.98 : 8.02, out = near ? -0.045 : 0.045, on = near ? 5.27 : 7.73, back = near ? 5.05 : 7.95
        for (const [a, b] of [[-9.6, -7.35], [-5.45, -W], [W, 5.45], [7.35, 9.6]]) {
          const m = (a + b) / 2, w = b - a; box(m, -0.3, v, w, 1.2, 0.08, WALL); box(m, 0.5, v + out, w, 0.17, 0.02, '#d2342c'); box(m, 2, v, w, 0.45, 0.08, WALL); box(m, 0.9, v, w, 1.1, 0.03, '#a9ccd6', 'glass'); for (const x of [a + 0.06, b - 0.06, ...(w > 3 ? [m] : [])]) box(x, 0.9, v, 0.12, 1.1, 0.09, '#3a4046')
          const n = Math.floor((w - 0.35) / 0.47); for (let k = 0; k < n; k++) { const x = m + (k - (n - 1) / 2) * 0.47; box(x, 0.38, on, 0.44, 0.07, 0.44, k % 7 === 0 ? '#e7b52c' : seat); box(x, 0.45, back, 0.44, 0.42, 0.06, k % 7 === 0 ? '#e7b52c' : seat) } box(m, 0.05, back, w - 0.5, 0.33, 0.1, '#9aa1a5'); t.block(c + m, z(near ? 5.25 : 7.75), w - 0.2, 0.5, 0.5)
          for (const x of [a + 0.1, b - 0.1]) { box(x, 0.38, on, 0.03, 0.9, 0.5, '#bfe0e8', 'glass'); t.cyl(c + x, 0.05, z(near ? 5.53 : 7.47), 0.018, 2.35, '#d5d8d8', 0.018, 8) }
          const y = 1.98, r = near ? 5.85 : 7.15; t.shape(new THREE.CylinderGeometry(0.016, 0.016, w + 1.6, 7), c + m, y, z(r), '#d5d8d8', [0, 0, Math.PI / 2]); for (let x = a + 0.3; x < b; x += 0.62) { box(x, 1.78, r, 0.018, 0.2, 0.03, '#33383d'); t.shape(straps, c + x, 1.71, z(r), '#f0c33c', [0, Math.PI / 2, 0]) }
          if (w > 3) t.sign(pick(t.r, ['Offer your seat to someone who needs it', 'Heard it from a friend? Check first', 'Boon Lay Kopitiam: 60 stalls, one uncle', 'No durians, even small ones']), c + m, 2.21, z(near ? 5.04 : 7.96), 2.6, 0.3, near === s > 0 ? 0 : Math.PI, '#ffffff', '#1d2440')
        }
        for (const d of [-6.4, 0, 6.4]) { box(d, 2.06, v, 1.9, 0.39, 0.08, WALL); t.sign('Boon Lay  •  Lakeside  •  Chinese Garden', c + d, 2.24, z(near ? 5.04 : 7.96), 1.8, 0.24, near === s > 0 ? 0 : Math.PI, '#0a7a42', '#ffffff'); if (!near) { for (const k of [-0.475, 0.475]) this.leaf(t, c + d + k, 0, s, false, 8.02); box(d, 0, 8.02, 0.02, 2.06, 0.09, '#22282d') } }
      }
      for (const d of [-6.4, 0, 6.4]) t.cyl(c + d + 1.35, 0, z(6.5), 0.02, 2.42, '#d5d8d8', 0.02, 10)
    })
    for (const x of [-9.75, 9.75]) { for (const v of [5.28, 7.72]) { t.box(x, 0, z(v), 0.55, 2.42, 0.55, '#4b5156'); t.block(x, z(v), 0.5, 0.6, 2.4) } t.box(x, 2.1, z(6.5), 0.55, 0.4, 3, '#4b5156') }
    for (const x of [-29.2, 29.2]) { t.box(x, -0.3, z(6.5), 0.12, 2.8, 3.1, '#dfe2dd'); t.box(x, 0.95, z(6.5), 0.16, 1.1, 2.5, '#1b1f23'); t.block(x, z(6.5), 0.6, 3.4, 2.5); for (const k of [-1, 1]) t.box(x + Math.sign(x) * 0.08, 0.25, z(6.5 + k), 0.06, 0.18, 0.4, Math.sign(x) === s ? '#fff6dc' : '#ff4a3a', 0, 'light') }
  }
  /** One sliding door leaf, on the train or on the platform gates. `k` is which half; 0 means it is centred where asked. */
  private leaf(t: Town, x: number, k: number, s: 1 | -1, gate: boolean, v = 4.98) {
    const X = x + k * (W / 2), z = (gate ? 4.42 : v) * s
    if (gate) { t.box(X, 0.1, z, W - 0.02, 1.1, 0.03, '#bfe0e8', 0, 'glass'); t.box(X, 0.06, z, W - 0.02, 0.1, 0.05, '#c9cdce'); t.box(X, 1.18, z, W - 0.02, 0.1, 0.06, '#e7b52c'); return }
    t.box(X, 0, z, W - 0.01, 0.82, 0.06, '#e3e6e2'); t.box(X, 1.86, z, W - 0.01, 0.2, 0.06, '#e3e6e2'); for (const q of [-1, 1]) t.box(X + q * (W / 2 - 0.09), 0.82, z, 0.17, 1.04, 0.06, '#e3e6e2'); t.box(X, 0.82, z, W - 0.34, 1.04, 0.02, '#a9ccd6', 0, 'glass'); t.box(X, 0.5, z, W - 0.01, 0.17, 0.075, '#d2342c')
  }

  // ---- running it ----
  private served(d: Side) { return this.at !== (d.s > 0 ? 'chinesegarden' : 'boonlay') }
  /** Comes up the escalator at a station. */
  enter(id: TownId) {
    this.at = id; this.aboard = null; this.to = null; this.gone = this.speed = 0; this.told = false; this.sign(); this.platform.position.x = 0
    this.sides.forEach((d, i) => { d.phase = 'away'; d.t = this.served(d) ? 5 + i * 11 : 1e9; d.ends = false; this.doors(d, 0); d.group.visible = false })
    if (!this.riders.length) this.hire(); this.settle()
  }
  private sign() { for (const id of LINE) this.names[id].visible = id === this.at }
  private hire() {
    const r = rng('commuters'); for (let i = 0; i < 18; i++) { const outfit = pick(r, PLAIN.filter((p) => p !== 'pinafore')), same = NPCS.filter((n) => n.look.outfit === outfit), base = pick(r, same.length ? same : NPCS), age = Math.round(17 + r() * 50), look = { ...base.look, prop: 'none', skin: 1 + Math.floor(r() * 6) } as unknown as Look, person = new Person(look, age, 'rider' + i); person.addFar(look, age, 'rider' + i); person.phone = r() < 0.4; this.riders.push({ person, x: 0, z: 0, face: 0, on: null, path: [], gone: false }) }
  }
  /** A few waiting on each side, the rest already sitting or standing on the trains. */
  private settle() {
    this.riders.forEach((q, i) => {
      const d = this.sides[i % 2], k = Math.floor(i / 2); q.path = []; q.gone = false; q.person.root.visible = true
      if (k < 3) { q.on = null; q.x = [-12.1, -19.5, 20][k] + 0.7; q.z = d.s * 2.7; q.face = d.s > 0 ? 0 : Math.PI; q.person.sit = false; this.platform.add(q.person.root) }
      else { const seated = k < 7; q.on = d; q.person.sit = seated; q.x = [-22.6, -3.2, 3.4, 16.5, -13.8, 8.6][k - 3] ; q.z = d.s * (seated ? (k % 2 ? 7.66 : 5.36) : 6.05); q.face = seated ? (k % 2 ? (d.s > 0 ? Math.PI : 0) : d.s > 0 ? 0 : Math.PI) : Math.PI / 2; d.group.add(q.person.root) }
    })
  }
  private doors(d: Side, k: number) {
    d.open = k; const m = k * 0.9; d.left.position.x = d.gateL.position.x = -m; d.right.position.x = d.gateR.position.x = m
    const g = this.town.grid, shut = k < 0.85; for (const x of DOORS) for (let u = -0.75; u < 1; u += 0.5) { const i = g.i(x + u, 4.75 * d.s); g.blocked[i] = shut ? 1 : 0; g.solid[i] = shut ? 25 : 0; g.ceil[i] = shut ? 0 : 24 }
  }

  update(dt: number, p: { x: number; z: number }) {
    { const k = ((performance.now() / 1000) * 0.7) % 1; this.steps.position.set(k * 0.7, k * -0.5, 0) }
    const deep = (d: Side) => p.z * d.s > 4.95
    for (const d of this.sides) {
      if (this.aboard && this.aboard !== d) { d.group.visible = false; continue }
      if (this.aboard === d && this.to) { this.roll(d, dt); continue }
      d.t -= dt
      if (d.phase === 'away') { d.group.visible = false; if (d.t < 5 && d.t + dt >= 5 && d.t < 1e8) this.say(`The train to ${d.s > 0 ? 'Chinese Garden' : 'Boon Lay'} is arriving at Platform ${d.s > 0 ? 'A' : 'B'}. Please mind the platform gap.`, 'info'); if (d.t <= 0) { d.phase = 'coming'; d.t = 7 } }
      if (d.phase === 'coming') { const k = clamp(d.t / 7, 0, 1); d.group.visible = true; d.group.position.x = -d.s * 118 * k * k; if (d.t <= 0) { d.phase = 'open'; d.t = 14; d.group.position.x = 0; this.say(`${NAME[this.at]}. Please let passengers alight first.`, 'chime'); this.board(d) } }
      else if (d.phase === 'open') {
        this.doors(d, clamp(d.open + dt * 1.1, 0, 1)); if (d.ends && deep(d)) d.t = Math.max(d.t, 4) // it waits for you at the end of the line
        if (d.t <= 0) { d.phase = 'closing'; d.t = 3.4; this.say('Doors are closing.', 'close') }
      } else if (d.phase === 'closing') {
        const inDoor = Math.abs(p.z * d.s - 4.75) < 0.55 && DOORS.some((x) => Math.abs(p.x - x) < 1.2); if (d.t < 1.4 && !inDoor) this.doors(d, clamp(d.open - dt * 1.1, 0, 1)); if (d.t <= 0 && d.open <= 0) {
          if (deep(d) && !d.ends) { this.aboard = d; this.to = LINE[LINE.indexOf(this.at) + d.s]; this.gone = 0; this.told = false; this.say(`Next station, ${NAME[this.to]}.${this.to === (d.s > 0 ? 'chinesegarden' : 'boonlay') ? ' This train ends there.' : ''}`, 'info') }
          d.phase = 'leaving'; d.t = 8
        }
      } else if (d.phase === 'leaving') { const k = clamp(1 - d.t / 8, 0, 1); d.group.position.x = d.s * 150 * k ** 2.2; if (d.t <= 0) { d.phase = 'away'; d.ends = false; d.group.visible = false; d.t = this.served(d) ? 14 + Math.random() * 6 : 1e9 } }
    }
    if (!this.aboard) this.speed = 0
    this.people(dt, p); this.near = !this.aboard && Math.hypot(p.x - 7, p.z) < 2.6
  }
  /** Between stations: the platform slides away, the island goes by, and the next platform slides in. */
  private roll(d: Side, dt: number) {
    const left = RUN - this.gone, brake = Math.sqrt(Math.max(0, 2 * PULL * left)); this.speed = Math.max(0.25, Math.min(this.speed + PULL * dt, TOP, brake)); const step = Math.min(left, this.speed * dt); this.gone += step; this.slid = (this.slid + step * d.s) % TILE; this.land.position.x = -this.slid
    d.group.visible = true; d.group.position.x = 0; const leaving = this.gone < RUN / 2; if (!leaving && this.at !== this.to) { this.at = this.to!; this.sign() }
    this.platform.position.x = -d.s * (leaving ? this.gone : this.gone - RUN)
    if (!this.told && left < 120) { this.told = true; this.say(`${NAME[this.to!]}.${this.served(d) ? '' : ' This train ends here. Thank you for travelling with us.'}`, 'info') }
    if (left <= 0.02) {
      this.platform.position.x = 0; this.speed = 0; this.to = null; this.aboard = null; d.phase = 'open'; d.t = 14; d.ends = !this.served(d); this.say(`${NAME[this.at]}. Mind the gap.`, 'chime'); this.board(d)
      for (const o of this.sides) if (o !== d) { o.phase = 'away'; o.t = this.served(o) ? 9 : 1e9 }
    }
  }
  /** Doors are open: someone gets off, and whoever was waiting gets on. */
  private board(d: Side) {
    const nearest = (x: number) => [...DOORS].sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0], off = this.riders.filter((q) => q.on === d && !q.gone).slice(0, 2)
    for (const q of off) { const x = nearest(q.x); q.person.sit = false; q.path = [[x, 6.5 * d.s], [x, 3 * d.s], [6, 0.9 * d.s]]; q.gone = true }
    if (!d.ends) for (const q of this.riders.filter((o) => !o.on && !o.gone && o.z * d.s > 0 && !o.path.length)) { const x = nearest(q.x); q.path = [[x + 0.75, 3 * d.s], [x, 3.4 * d.s], [x, 6.4 * d.s], [x + (q.x > x ? 2.3 : -2.3), 6.6 * d.s]] }
  }
  private people(dt: number, p: { x: number; z: number }) {
    for (const q of this.riders) {
      const b = q.person; let v = 0
      if (q.path.length) {
        const [x, z] = q.path[0], dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz), side = this.sides.find((d) => d.s * z > 0)!, wait = Math.abs(z) > 4.5 !== Math.abs(q.z) > 4.5 && side.open < 0.85
        if (l < 0.12) { q.path.shift(); if (!q.path.length && q.gone) b.root.visible = false } else if (!wait && Math.hypot(p.x - q.x - (dx / l) * 0.6, p.z - q.z - (dz / l) * 0.6) > 0.5) { v = 1.3; const s = Math.min(l, v * dt); q.x += (dx / l) * s; q.z += (dz / l) * s; q.face = turn(q.face, Math.atan2(dx, dz), ease(8, dt)) }
        const on = Math.abs(q.z) > 4.75 ? side : null; if (on !== q.on) { q.on = on; (on?.group ?? this.platform).add(b.root) }
      }
      if (q.gone && !q.path.length && !this.sides.some((d) => d.phase === 'open')) { const s = Math.random() < 0.5 ? 1 : -1; q.gone = false; q.on = null; q.x = DOORS[Math.floor(Math.random() * 9)] + 0.75; q.z = s * 2.7; q.face = s > 0 ? 0 : Math.PI; b.root.visible = true; this.platform.add(b.root) }
      b.speed = v; b.root.position.set(q.x, b.sit ? 0.02 : 0, q.z); b.root.rotation.y = q.face; const d = Math.hypot(p.x - q.x - (q.on ? 0 : this.platform.position.x), p.z - q.z); b.root.visible = !q.gone || !!q.path.length; if (b.root.visible) { b.update(dt); b.near(d < 7, d < 25) }
    }
  }
  /** What the next train is doing, for the display. */
  get trains() { return this.sides.filter((d) => this.served(d) || d.ends).map((d) => ({ name: d.s > 0 ? 'Chinese Garden' : 'Boon Lay', platform: d.s > 0 ? 'A' : 'B', wait: d.phase === 'away' ? Math.ceil(d.t + 7) : d.phase === 'coming' ? Math.ceil(d.t) : 0, phase: d.phase })) }
  /** The train rocks a little at speed. */
  sway(cam: THREE.Camera, t: number) { const k = this.speed / TOP; if (!k) return; cam.rotation.z += Math.sin(t * 2.1) * 0.0035 * k; cam.position.y += (Math.sin(t * 9.3) * 0.0035 + Math.sin(t * 5.1) * 0.004) * k }
  /** How much of the way to the next station is behind you. */
  get done() { return this.gone / RUN }
}

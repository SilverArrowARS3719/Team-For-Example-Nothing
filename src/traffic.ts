import * as THREE from 'three'
import { model } from './model.ts'
import { len, type Pt, type Town } from './world.ts'
import { busBody } from './landmarks.ts'
import { rng, pick, clamp, turn, ease } from './util.ts'

const car = (c: string, taxi = false) => model((a, w) => {
  a(0, 0.32, 0, 4.2, 0.55, 1.72, c); a(1.5, 0.8, 0, 1.2, 0.1, 1.6, c); a(-0.25, 0.87, 0, 2.3, 0.52, 1.5, '#2b3a45'); a(-0.25, 1.36, 0, 1.9, 0.09, 1.48, c)
  for (const x of [0.86, -0.3, -1.36]) a(x, 0.87, 0, 0.09, 0.5, 1.53, c); for (const z of [0.6, -0.6]) { a(2.09, 0.55, z, 0.06, 0.16, 0.36, '#fff6dc'); a(-2.09, 0.55, z, 0.06, 0.16, 0.36, '#ff3a30') }
  a(2.1, 0.33, 0, 0.08, 0.16, 1.7, '#3a3d42'); a(-2.1, 0.33, 0, 0.08, 0.16, 1.7, '#3a3d42'); if (taxi) a(-0.2, 1.45, 0, 0.3, 0.2, 0.9, '#7fe08a'); w(1.3, 0.34, 0.78); w(-1.3, 0.34, 0.78)
})
const bus = () => model((a, w) => { busBody(a); a(0, 0.4, 0, 11.2, 3.8, 2.3, '#30363b'); w(3.6, 0.5, 1.12); w(-3.6, 0.5, 1.12) })
const carriage = (front: boolean) => model((a) => {
  a(0, 0, 0, 17.4, 3.3, 3, '#f1f2ee'); a(0, 1.25, 0, 17.2, 1.15, 3.06, '#22282d'); a(0, 0.75, 0, 17.42, 0.25, 3.08, '#d2342c'); a(0, 3.3, 0, 16.8, 0.25, 2.5, '#c9cdca')
  for (let i = -2; i <= 2; i++) a(i * 3.3, 0.35, 0, 1.4, 2.4, 3.1, '#dfe2dd'); if (front) for (const s of [1, -1]) { a(s * 8.7, 0.9, 0, 0.1, 1.7, 2.5, '#1b1f23'); a(s * 8.72, 0.5, 0, 0.1, 0.2, 2.2, '#fff6dc') }
})

interface Car { mesh: THREE.Mesh; route: Pt[]; at: number[]; total: number; s: number; v: number; max: number; x: number; z: number; a: number; l: number; w: number; stop: number }

export class Traffic {
  cars: Car[] = []; private trains: { cars: THREE.Mesh[]; path: Pt[]; at: number[]; total: number; mid: number; t: number }[] = []
  private town: Town
  constructor(town: Town) {
    this.town = town
    const r = rng(town.id + 'cars'), H = town.data.half, routes = this.routes(r)
    const paint = ['#f3efe6', '#c4302b', '#2f5a8c', '#3a3d46', '#d9a62f', '#8fa3a8', '#4f7f5f']
    routes.slice(0, 15).forEach((route, i) => {
      const big = i % 5 === 1, taxi = i % 5 === 3, mesh = big ? bus() : car(taxi ? '#2f6fd0' : pick(r, paint), taxi), at = measure(route), total = at.at(-1)!
      town.group.add(mesh); this.cars.push({ mesh, route, at, total, s: r() * total, v: 0, max: big ? 8 : 10 + r() * 3, x: 0, z: 0, a: 0, l: big ? 11.6 : 4.3, w: big ? 2.6 : 1.8, stop: 0 })
    })
    for (const [k, line] of town.data.rail.entries()) {
      const near: Pt[] = []; for (let i = 1; i < line.length; i++) { const l = len(line[i - 1], line[i]); for (let t = 0; t < l; t += 10) { const p: Pt = [line[i - 1][0] + ((line[i][0] - line[i - 1][0]) * t) / l, line[i - 1][1] + ((line[i][1] - line[i - 1][1]) * t) / l]; if (Math.max(...p.map(Math.abs)) < H + 230) near.push(p) } }
      if (near.length < 5) continue
      if (k) near.reverse()
      const at = measure(near); let mid = 0, best = 1e9; near.forEach((p, i) => { const d = Math.hypot(p[0] - town.gate.x, p[1] - town.gate.z); if (d < best) { best = d; mid = at[i] } })
      const cars = [carriage(true), carriage(false), carriage(false), carriage(true)]; cars.forEach((c) => town.group.add(c)); this.trains.push({ cars, path: near, at, total: at.at(-1)!, mid, t: k * 19 })
    }
  }
  /** Drives through the real road graph, going as straight as possible at each junction, on the left. */
  private routes(r: () => number) {
    type Edge = { line: Pt[]; w: number; one: boolean }
    const H = this.town.data.half, from = new Map<string, Edge[]>(), key = (p: Pt) => p.join(), all: Edge[] = []
    for (const q of this.town.data.roads) if (q.kind !== 'service') for (const line of q.oneway ? [q.line] : [q.line, [...q.line].reverse()]) { const e = { line, w: q.w, one: q.oneway }; all.push(e); const k = key(line[0]); from.set(k, [...(from.get(k) ?? []), e]) }
    const out: Pt[][] = [], entry = all.filter((e) => Math.max(...e.line[0].map(Math.abs)) > H * 0.93)
    for (let tries = 0; tries < 160 && out.length < 15 && entry.length; tries++) {
      let e = pick(r, entry); const pts: Pt[] = [], seen = new Set<Edge>(), lane = r()
      while (e && !seen.has(e) && seen.size < 60) {
        seen.add(e); const lanes = Math.max(1, Math.round(e.w / 3.5)), off = e.one ? (Math.floor(lane * lanes) - (lanes - 1) / 2) * 3.3 : -e.w / 4
        e.line.forEach((p, i) => { const a = e.line[Math.max(0, i - 1)], b = e.line[Math.min(e.line.length - 1, i + 1)], l = len(a, b) || 1; if (i || !pts.length) pts.push([p[0] - ((b[1] - a[1]) / l) * off, p[1] + ((b[0] - a[0]) / l) * off]) })
        const n = e.line.length, h = Math.atan2(e.line[n - 1][1] - e.line[n - 2][1], e.line[n - 1][0] - e.line[n - 2][0])
        const next = (from.get(key(e.line[n - 1])) ?? []).map((q) => { const a = Math.atan2(q.line[1][1] - q.line[0][1], q.line[1][0] - q.line[0][0]) - h; return { q, a: Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) } }).filter((c) => c.a < 1.8).sort((a, b) => a.a - b.a)
        if (!next.length) break; e = next[r() < 0.3 && next[1] ? 1 : 0].q
      }
      if (measure(pts).at(-1)! > 260 && !pts.some((p) => this.town.grid.blocked[this.town.grid.i(...p)])) out.push(pts)
    }
    return out
  }
  update(dt: number, walkers: { x: number; z: number }[]) {
    for (const c of this.cars) {
      const C = Math.cos(c.a), S = Math.sin(c.a); let gap = 99
      const look = (x: number, z: number, wide: number, pad: number) => { const dx = x - c.x, dz = z - c.z, u = dx * C + dz * S, w = Math.abs(-dx * S + dz * C); if (u > 0 && w < wide) gap = Math.min(gap, u - c.l / 2 - pad) }
      walkers.forEach((w, i) => look(w.x, w.z, i ? 1.9 : 1.3, 0.6)) // the first one is you, seen a little later
      for (const o of this.cars) if (o !== c && Math.cos(o.a - c.a) > 0.2) look(o.x, o.z, 2, o.l / 2)
      c.stop = gap < 3 ? c.stop + dt : 0
      const want = c.stop > 12 ? 2 : clamp((gap - 2) * 1.4, 0, c.max); c.v += clamp(want - c.v, -8 * dt, 4 * dt) // real brakes: run out in front of a car and it cannot stop in time
      c.s += c.v * dt; if (c.s >= c.total) c.s = 0
      const [x, z, a] = along(c.route, c.at, c.s); c.a = Math.hypot(x - c.x, z - c.z) > 20 ? a : turn(c.a, a, ease(5, dt)); c.x = x; c.z = z
      c.mesh.position.set(x, 0, z); c.mesh.rotation.y = -c.a
    }
    for (const t of this.trains) {
      t.t = (t.t + dt) % 44
      const e = (k: number) => 1 - (1 - k) ** 3, s = t.t < 13 ? lerpTo(-80, t.mid + 36, e(t.t / 13)) : t.t < 21 ? t.mid + 36 : lerpTo(t.mid + 36, t.total + 160, ((t.t - 21) / 15) ** 2.4)
      t.cars.forEach((m, i) => { const q = s - i * 17.8, on = q > 0 && q < t.total; m.visible = on; if (on) { const [x, z, a] = along(t.path, t.at, q); m.position.set(x, 8.7, z); m.rotation.y = -a } })
    }
  }
}
const lerpTo = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, t)
const measure = (p: Pt[]) => p.reduce<number[]>((s, q, i) => (s.push(i ? s[i - 1] + len(p[i - 1], q) : 0), s), [])
function along(p: Pt[], at: number[], s: number): [number, number, number] {
  let lo = 0, hi = at.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; at[m] <= s ? (lo = m) : (hi = m) }
  const a = p[lo], b = p[hi], t = (s - at[lo]) / (at[hi] - at[lo] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]
}

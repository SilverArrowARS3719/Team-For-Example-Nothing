import type { Person } from './people.ts'
import { search } from './npcs.ts'
import type { Pt, Town } from './world.ts'
import { ease, turn } from './util.ts'

/** Somebody the game walks about by itself: Mr Raj and the police. */
export class Chaser {
  person: Person; name: string; town: Town; x: number; z: number; face = 0; v = 0; say = ''; sayUntil = 0
  private path: Pt[] = []; private seek: Generator<void, Pt[] | null> | null = null; private plan = 0
  constructor(person: Person, name: string, town: Town, x: number, z: number) { this.person = person; this.name = name; this.town = town; [this.x, this.z] = town.grid.snap(x, z); town.group.add(person.root); person.root.position.set(this.x, 0, this.z) }
  shout(text: string, seconds = 3) { this.say = text; this.sayUntil = performance.now() + seconds * 1000 }
  far(p: { x: number; z: number }) { return Math.hypot(p.x - this.x, p.z - this.z) }
  /** Moves towards a point along real paths. True once there. */
  go(to: { x: number; z: number }, dt: number, speed: number, near = 1, again = 0.6) {
    const g = this.town.grid, d = this.far(to); if (d < near) { this.path = []; this.seek = null; this.plan = 0; this.stand(dt, to); return true }
    if ((this.plan -= dt) < 0) { this.plan = again; this.seek ??= search(g, [this.x, this.z], g.snap(to.x, to.z), 9000) }
    if (this.seek) { const until = performance.now() + 1.2; while (performance.now() < until) { const s = this.seek.next(); if (s.done) { this.seek = null; this.path = s.value ?? this.path; break } } }
    const [x, z] = d < 3 ? [to.x, to.z] : this.path[0] ?? [this.x, this.z], dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz)
    if (this.path.length && l < 0.5) this.path.shift()
    this.v += ((l > 0.01 ? speed : 0) - this.v) * ease(2.5, dt)
    if (l > 0.01) { const s = Math.min(l, this.v * dt), nx = this.x + (dx / l) * s, nz = this.z + (dz / l) * s; if (g.fits(nx, this.z, 0.2)) this.x = nx; if (g.fits(this.x, nz, 0.2)) this.z = nz; this.face = turn(this.face, Math.atan2(dx, dz), ease(9, dt)) }
    this.pose(dt); return false
  }
  stand(dt: number, at?: { x: number; z: number }) { this.v *= 1 - ease(8, dt); if (at) this.face = turn(this.face, Math.atan2(at.x - this.x, at.z - this.z), ease(7, dt)); this.pose(dt) }
  private pose(dt: number) { const p = this.person; p.root.position.set(this.x, 0, this.z); p.root.rotation.y = this.face; p.speed = this.v; p.talking = this.sayUntil > performance.now(); p.update(dt) }
  /** Straight line of sight, in front, with nothing in between. */
  sees(p: { x: number; z: number }, range: number) {
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz); if (d < 4) return true; if (d > range || (Math.sin(this.face) * dx + Math.cos(this.face) * dz) / d < 0.15) return false
    for (let k = 1; k < d; k += 0.8) if (this.town.grid.hits(this.x + (dx / d) * k, 1.5, this.z + (dz / d) * k)) return false
    return true
  }
  remove() { this.person.dispose() }
}

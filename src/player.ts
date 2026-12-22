import * as THREE from 'three'
import type { Grid, Lift } from './world.ts'
import type { Person } from './people.ts'
import { clamp, ease, lerp, turn } from './util.ts'

/** Keyboard and mouse state. `on` is false while a menu has focus. */
export const input = { keys: new Set<string>(), on: false }
addEventListener('keydown', (e) => { if (!(e.target as HTMLElement).matches?.('input,textarea')) { input.keys.add(e.code); if (input.on && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault() } })
addEventListener('keyup', (e) => input.keys.delete(e.code))
addEventListener('blur', () => input.keys.clear())

export class Player {
  x = 0; z = 0; y = 0; vy = 0; vx = 0; vz = 0; yaw = 0; pitch = 0.12; face = 0; first = false; /** Breath left for sprinting, 0 to 1. */ breath = 1; private tired = false
  /** The escalator or upper floor you are on, and the height of the ground there. */
  lift: Lift | null = null; floor = 0; private hop = 0; private bend = 0
  /** Seconds left on the ground after being hit by a vehicle. */
  down = 0; private safe = 0; onHit = (_big: boolean) => {}
  person: Person | null = null; private dist = 4.4; private tmp = new THREE.Vector3()

  constructor(canvas: HTMLElement) {
    let drag = false
    canvas.addEventListener('mousedown', () => { if (!input.on) return; drag = true; try { void Promise.resolve(canvas.requestPointerLock()).catch(() => {}) } catch { /* drag still works */ } })
    addEventListener('mouseup', () => (drag = false))
    addEventListener('mousemove', (e) => { if (!input.on || !(drag || document.pointerLockElement)) return; this.yaw -= e.movementX * 0.0026; this.pitch = clamp(this.pitch + e.movementY * 0.0022, -0.9, 1.1) })
    canvas.addEventListener('wheel', (e) => { this.dist = clamp(this.dist + e.deltaY * 0.004, 2, 9) }, { passive: true })
  }
  place(x: number, z: number, face: number) { this.x = x; this.z = z; this.y = this.vy = this.vx = this.vz = this.floor = this.hop = this.bend = this.down = 0; this.lift = null; this.face = face; this.yaw = face + Math.PI; this.pitch = 0.12 }

  update(dt: number, g: Grid, cars: { x: number; z: number; a: number; l: number; w: number; v: number }[], lifts: Lift[] = []) {
    this.down = Math.max(0, this.down - dt); this.safe -= dt; const k = input.on && !this.down ? input.keys : new Set<string>(), has = (...c: string[]) => c.some((v) => k.has(v))
    if (has('ArrowLeft')) this.yaw += dt * 2; if (has('ArrowRight')) this.yaw -= dt * 2
    const f = +has('KeyW', 'ArrowUp') - +has('KeyS', 'ArrowDown'), s = +has('KeyD') - +has('KeyA'), l = Math.hypot(f, s) || 1
    const sprint = has('ShiftLeft', 'ShiftRight') && !!(f || s)
    this.breath = clamp(this.breath + (sprint && !this.tired ? -dt / 9 : dt / (sprint ? 9 : 4.5)), 0, 1); if (this.breath <= 0) this.tired = true; else if (this.breath > 0.35) this.tired = false
    const v = (f || s ? (sprint ? (this.tired ? 5.6 : 8.8) : 3.3) : 0) / l, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    const e = ease(this.down ? 2.4 : this.hop > 0 ? 1.2 : f || s ? 7 : 10, dt) // you cannot steer much in the air, and it takes a moment to get going
    this.vx = lerp(this.vx, (-sin * f + cos * s) * v, e); this.vz = lerp(this.vz, (-cos * f - sin * s) * v, e)
    // Small steps, one axis at a time, so you slide along walls and never tunnel through them.
    if (!this.climb(dt, g, lifts)) {
    const n = Math.ceil((Math.hypot(this.vx, this.vz) * dt) / 0.2) || 1
    for (let i = 0; i < n; i++) {
      const nx = this.x + (this.vx * dt) / n, nz = this.z + (this.vz * dt) / n
      if (g.fits(nx, this.z)) this.x = nx; else this.vx = 0
      if (g.fits(this.x, nz)) this.z = nz; else this.vz = 0
    }
    for (const c of cars) { // get nudged out of the way of vehicles
      const dx = this.x - c.x, dz = this.z - c.z, C = Math.cos(c.a), S = Math.sin(c.a), u = dx * C + dz * S, w = -dx * S + dz * C
      if (Math.abs(u) < c.l / 2 + 0.3 && Math.abs(w) < c.w / 2 + 0.35) { const o = (w < 0 ? -1 : 1) * (c.w / 2 + 0.36), x = c.x + u * C - o * S, z = c.z + u * S + o * C; if (g.fits(x, z)) { this.x = x; this.z = z; if (c.v > 2.4 && !this.down && this.safe < 0) { this.down = 2.1; this.safe = 6; this.hop = 0.02; this.vy = 2.6; const p = Math.min(8, c.v * 0.95); this.vx = C * p - o * S * 0.8; this.vz = S * p + o * C * 0.8; this.face = Math.atan2(-this.vx, -this.vz); c.v *= 0.25; this.onHit(c.l > 6) } } }
    }
    }
    // Knees first, then up: about half a metre, which is a good jump.
    if (this.bend > 0) { if ((this.bend -= dt) <= 0) { this.vy = 4.5; this.hop = 0.001 } } else if (has('Space') && !this.hop) this.bend = 0.09
    if (this.hop > 0) { this.vy -= 17.5 * dt; this.hop = Math.max(0, this.hop + this.vy * dt); if (!this.hop) this.vy = 0 }
    const roof = this.lift ? 0 : g.roof(this.x, this.z); if (roof && this.hop + 1.85 > roof) { this.hop = Math.max(0, roof - 1.85); this.vy = Math.min(0, this.vy) }
    this.y = this.floor + this.hop
    const sp = Math.hypot(this.vx, this.vz)
    if (sp > 0.4 && !this.down) this.face = turn(this.face, Math.atan2(this.vx, this.vz), ease(12, dt))
    const p = this.person
    if (p) { const flat = this.down > 0.65; p.root.position.set(this.x, this.y + (flat ? 0.12 : 0), this.z); p.root.rotation.y = this.face; p.speed = this.down ? 0 : sp; p.air = this.hop > 0.02 && !this.down; p.rise = this.vy; p.crouch = this.bend > 0 ? 0.55 : 0; p.fall = flat ? 1 : 0; p.update(dt); p.root.visible = !this.first }
  }

  /** Escalators and upper floors. True while you are on one, when the flat map no longer applies. */
  private climb(dt: number, g: Grid, lifts: Lift[]) {
    const local = (l: Lift): [number, number] => { const dx = this.x - l.x, dz = this.z - l.z; return [dx * l.c + dz * l.s, dz * l.c - dx * l.s] }
    if (!this.lift) { for (const l of lifts) { const [u, v] = local(l); if (u > -1.7 && u < 0 && Math.abs(v) < 1.5 && this.vx * l.c + this.vz * l.s > 0.4) { this.lift = l; break } } if (!this.lift) return false }
    const l = this.lift, { deck } = l, [u0, v0] = local(l), side = v0 < 0 ? -1 : 1, belt = u0 > 0 && u0 < l.L ? (l.wide || side > 0 ? 0.5 : -0.5) : 0
    let u = u0 + (this.vx * l.c + this.vz * l.s + belt) * dt, v = v0 + (this.vz * l.c - this.vx * l.s) * dt
    if (deck && u0 >= l.L && u < l.L + 0.35 && Math.abs(v) > 1.25) u = Math.max(u, l.L + 0.35) // the railing beside the opening
    if (deck && u > l.L + 0.3) v = clamp(v, 0.4 - deck.W, deck.W - 0.4)
    else if (u > -0.7) v = l.wide ? clamp(v, -1.1, 1.1) : side * clamp(Math.abs(v), 0.5, 1.1)
    else v = clamp(v, -1.4, 1.4)
    u = Math.min(u, deck ? l.L + deck.D - 0.4 : l.L)
    this.x = l.x + u * l.c - v * l.s; this.z = l.z + u * l.s + v * l.c; this.floor = l.H * clamp(u / l.L, 0, 1)
    if (u < -1.7) { this.lift = null; this.floor = 0; if (!g.fits(this.x, this.z)) [this.x, this.z] = g.snap(this.x, this.z) }
    return true
  }

  camera(cam: THREE.PerspectiveCamera, g: Grid, dt: number, snap = false) {
    const h = (this.person?.height ?? 1) * 1.68, eye = this.tmp.set(this.x, this.y + h, this.z)
    const cp = Math.cos(this.pitch), dx = Math.sin(this.yaw) * cp, dz = Math.cos(this.yaw) * cp, dy = Math.sin(this.pitch)
    if (this.first) { cam.position.copy(eye); this.cur = 0.3 }
    else {
      const sx = Math.cos(this.yaw) * 0.45, sz = -Math.sin(this.yaw) * 0.45, ox = g.hits(eye.x + sx, eye.y, eye.z + sz) ? 0 : sx, oz = ox ? sz : 0
      let d = 0.3; for (; d < this.dist; d += 0.15) if (eye.y + dy * d < 0.25 || g.hits(eye.x + ox + dx * (d + 0.25), eye.y + dy * d + 0.1, eye.z + oz + dz * (d + 0.25))) break
      this.cur = d < this.cur || snap ? d : lerp(this.cur, d, ease(4, dt)); d = this.cur
      cam.position.set(eye.x + ox + dx * d, Math.max(0.25, eye.y + dy * d + 0.1), eye.z + oz + dz * d)
      if (this.person) this.person.root.visible = d > 0.9
    }
    cam.rotation.set(-this.pitch, this.yaw, 0, 'YXZ')
  }
  private cur = 4
}

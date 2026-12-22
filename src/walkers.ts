import * as THREE from 'three'
import { buildGeometry, type Look } from './people.ts'
import { crowdMaterial, crowdShadow } from './fabric.ts'
import { NPCS, findPath } from './npcs.ts'
import type { Pt, Town } from './world.ts'
import { clamp, ease, pick, rng, turn } from './util.ts'

/** Passers-by. They only walk, jog, stand and chat among themselves, and run when the town panics. The 100 are the ones you can talk to.
 *  Each kind of person is one instanced mesh, and the limbs swing on the graphics card, so 200 of them cost less than a handful of full NPCs. */
const KINDS = 22, EACH = 10
export const PLAIN = ['tee', 'polo', 'shirt', 'dress', 'hoodie', 'office', 'floral', 'batik', 'sports', 'kurung', 'uniform', 'uniformskirt', 'singlet', 'dungarees', 'jersey', 'sweater', 'delivery', 'blazer', 'pinafore', 'tee', 'dress', 'polo']
interface Walker { k: number; x: number; z: number; face: number; v: number; pace: number; path: Pt[]; at: number; node: number; to: number; wait: number; phase: number; side: number; size: number; tint: THREE.Color; pal: Walker | null }
interface Net { nodes: Pt[]; links: Map<number, { to: number; path: Pt[] }[]> }

let kinds: { geo: THREE.BufferGeometry; tall: number }[] | null = null
const nets = new Map<string, Net>()

function cast() {
  return (kinds ??= Array.from({ length: KINDS }, (_, i) => {
    const r = rng('passer' + i), base = NPCS.filter((n) => n.look.outfit === PLAIN[i]), from = pick(r, base.length ? base : NPCS), child = PLAIN[i] === 'pinafore', age = child ? 9 : PLAIN[i].startsWith('uniform') ? 15 : Math.round(16 + r() * 55)
    const look: Look = { ...from.look, outfit: PLAIN[i], skin: 1 + Math.floor(r() * 6), prop: 'none' } as unknown as Look
    return { geo: buildGeometry(look, age, 'passer' + i, PLAIN[i] === 'kurung' ? 0.55 : 0.24), tall: child ? 0.76 : (look.sex === 'f' ? 0.93 : 1) + (r() - 0.5) * 0.08 }
  }))
}

/** Footpaths between meeting places and quiet corners, worked out once while the town loads. */
async function network(t: Town): Promise<Net> {
  const old = nets.get(t.id); if (old) return old
  const g = t.grid, r = rng(t.id + 'net'), nodes: Pt[] = t.spots.map((s) => [s.x, s.z]), links: Net['links'] = new Map()
  for (let i = 0; i < 6000 && nodes.length < t.spots.length + 34; i++) { const p: Pt = [(r() * 2 - 1) * 210 + t.spawn.x * 0.6, (r() * 2 - 1) * 210 + t.spawn.z * 0.6]; if (Math.abs(p[0]) > g.half * 0.46 || Math.abs(p[1]) > g.half * 0.46 || g.kind[g.i(...p)] !== 2 || !g.reachable(...p) || !g.fits(...p) || nodes.some((n) => Math.hypot(n[0] - p[0], n[1] - p[1]) < 24)) continue; nodes.push(p) }
  const link = (a: number, b: number) => { if (links.get(a)?.some((l) => l.to === b)) return; const path = findPath(g, nodes[a], nodes[b], 5000); if (!path) return; const full = [nodes[a], ...path]; links.set(a, [...(links.get(a) ?? []), { to: b, path: full }]); links.set(b, [...(links.get(b) ?? []), { to: a, path: [...full].reverse() }]) }
  for (let i = 0; i < nodes.length; i++) {
    const near = nodes.map((n, j) => ({ j, d: Math.hypot(n[0] - nodes[i][0], n[1] - nodes[i][1]) })).filter((o) => o.j !== i && o.d > 5).sort((a, b) => a.d - b.d); for (const o of near.slice(0, 3)) link(i, o.j)
    if (i % 4 === 0) await new Promise((q) => setTimeout(q))
  }
  const net = { nodes, links }; nets.set(t.id, net); return net
}

const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), O = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
const TINTS = ['#ffffff', '#ffd9c9', '#cfe6ff', '#d9ffd8', '#fff1b8', '#e8d4ff', '#9fb4c9', '#ffb7b0', '#b9d8c2', '#c9b79c']

export class Walkers {
  group = new THREE.Group(); private all: Walker[] = []; private town: Town | null = null; private net: Net | null = null; private meshes: { mesh: THREE.InstancedMesh; pose: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute }[] = []
  /** Where everyone is rushing to, if anywhere. */
  rush: Pt | null = null; private scare = 0
  get panic() { return this.scare > 0 }
  /** Everyone runs about with their hands up for a while. */
  alarm(seconds: number) { this.scare = seconds }

  async enter(t: Town) {
    this.group.removeFromParent(); this.net = await network(t); this.town = t; const list = cast(), net = this.net, busy = [...net.links.keys()]; if (!busy.length) { this.all = []; return }
    if (!this.meshes.length) for (const k of list) {
      const geo = k.geo, pose = new THREE.InstancedBufferAttribute(new Float32Array(EACH * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(EACH * 3), 3); pose.setUsage(THREE.DynamicDrawUsage); tint.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('pose', pose); geo.setAttribute('tint', tint)
      const mesh = new THREE.InstancedMesh(geo, crowdMaterial, EACH); mesh.customDepthMaterial = crowdShadow; mesh.castShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(mesh); this.meshes.push({ mesh, pose, tint })
    }
    this.all = Array.from({ length: KINDS * EACH }, (_, i): Walker => {
      const k = i % KINDS, w: Walker = { k, x: 0, z: 0, face: Math.random() * 6.3, v: 0, pace: PLAIN[k] === 'sports' ? 3.1 : 1 + Math.random() * 0.55, path: [], at: 0, node: pick(Math.random, busy), to: 0, wait: Math.random() * 3, phase: Math.random() * 6.3, side: (Math.random() - 0.5) * 1.5, size: list[k].tall * (0.95 + Math.random() * 0.1), tint: new THREE.Color(pick(Math.random, TINTS)), pal: null }
      this.next(w); w.at = 1 + Math.floor(Math.random() * Math.max(1, w.path.length - 1)); const a = w.path[w.at - 1], b = w.path[Math.min(w.at, w.path.length - 1)], q = Math.random(); w.x = a[0] + (b[0] - a[0]) * q; w.z = a[1] + (b[1] - a[1]) * q; w.wait = 0; return w
    })
    // Some stand about in pairs, chatting.
    for (let i = 0; i + 1 < this.all.length; i += 9) { const a = this.all[i], b = this.all[i + 1]; if (Math.random() < 0.75) { const s = this.town.spots[(i / 9) % this.town.spots.length | 0], q = Math.random() * 6.3, [x, z] = t.grid.snap(s.x + Math.cos(q) * s.r, s.z + Math.sin(q) * s.r); this.pair(a, b, x, z) } }
    t.group.add(this.group)
  }
  private pair(a: Walker, b: Walker, x: number, z: number) { if (!this.town!.grid.fits(x + 0.95, z)) return; a.x = x; a.z = z; b.x = x + 0.95; b.z = z; a.pal = b; b.pal = a; a.path = []; b.path = []; a.wait = b.wait = 1e9; a.face = Math.PI / 2; b.face = -Math.PI / 2 }
  private next(w: Walker) {
    const ls = this.net!.links.get(w.node) ?? [], to = this.rush; if (!ls.length) return
    const far = (n: number) => { const p = this.net!.nodes[n]; return to ? Math.hypot(p[0] - to[0], p[1] - to[1]) : 0 }
    const l = to ? [...ls].sort((a, b) => far(a.to) - far(b.to))[0] : pick(Math.random, ls); if (to && far(w.node) <= far(l.to)) { w.wait = 1 + Math.random() * 3; w.path = []; return }
    w.path = l.path; w.at = 1; w.to = l.to
  }

  update(dt: number, player: { x: number; z: number }, cam: THREE.Camera, talking = false) {
    this.scare = Math.max(0, this.scare - dt); const g = this.town?.grid; if (!g || !this.all.length) return
    const n = new Array<number>(KINDS).fill(0), e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], cx = e[12], cz = e[14], fl = Math.hypot(fx, fz) || 1, scared = this.panic || !!this.rush
    for (const w of this.all) {
      if (w.pal && scared) { w.pal = null; w.wait = Math.random() * 1.5; let best = 0, d = 1e9; for (const k of this.net!.links.keys()) { const p = this.net!.nodes[k], l = Math.hypot(p[0] - w.x, p[1] - w.z); if (l < d) { d = l; best = k } } w.node = best; w.path = findPath(g, [w.x, w.z], this.net!.nodes[best], 300) ?? []; w.path = w.path.length ? [[w.x, w.z], ...w.path] : []; w.at = 1; w.to = best }
      let want = 0
      if (w.wait > 0) w.wait -= dt
      else if (w.at >= w.path.length) { if (w.path.length) w.node = w.to; w.path = []; this.next(w); if (!scared && Math.random() < 0.3) w.wait = 2 + Math.random() * 7 }
      else {
        // Keep to one side of the path when there is room, so people do not walk in single file.
        const a = w.path[w.at - 1] ?? [w.x, w.z], b = w.path[w.at], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = (-(b[1] - a[1]) / l) * w.side, oz = ((b[0] - a[0]) / l) * w.side, open = g.fits(b[0] + ox, b[1] + oz), tx = b[0] + (open ? ox : 0), tz = b[1] + (open ? oz : 0), dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz)
        want = scared ? 3.4 + w.pace : w.pace
        const px = player.x - w.x, pz = player.z - w.z, pd = Math.hypot(px, pz); if (pd < 1 && px * dx + pz * dz > 0) want = 0
        if (d < 0.35) w.at++
        else { const s = Math.min(w.v * dt, d), nx = w.x + (dx / d) * s, nz = w.z + (dz / d) * s; if (g.fits(nx, nz, 0.15)) { w.x = nx; w.z = nz } else { w.x += ((b[0] - w.x) / (Math.hypot(b[0] - w.x, b[1] - w.z) || 1)) * s; w.z += ((b[1] - w.z) / (Math.hypot(b[0] - w.x, b[1] - w.z) || 1)) * s } w.face = turn(w.face, Math.atan2(dx, dz), ease(7, dt)) }
      }
      w.v += (want - w.v) * ease(5, dt)
      const amp = w.v > 0.05 ? clamp(0.2 + w.v * 0.17, 0, 0.85) : 0; w.phase += amp ? (w.v * Math.PI * dt) / (2 * 0.78 * w.size * Math.sin(amp)) : dt * 1.6
      const dx = w.x - cx, dz = w.z - cz, d = Math.hypot(dx, dz); if (talking && Math.hypot(w.x - player.x, w.z - player.z) < 3.2) continue // nobody photobombs a conversation
      if (d > 130 || (d > 14 && (dx * fx + dz * fz) / fl < d * 0.2)) continue
      const m = this.meshes[w.k], i = n[w.k]++; O.setFromAxisAngle(UP, w.face); m.mesh.setMatrixAt(i, M.compose(P.set(w.x, 0, w.z), O, S.setScalar(w.size)))
      m.pose.setXYZW(i, w.phase, amp * Math.min(1, w.v * 2), this.panic && w.v > 2.5 ? 1 : 0, w.pal ? 1 : 0); m.tint.setXYZ(i, w.tint.r, w.tint.g, w.tint.b)
    }
    this.meshes.forEach((m, k) => { m.mesh.count = n[k]; m.mesh.visible = n[k] > 0; if (n[k]) { m.mesh.instanceMatrix.needsUpdate = m.pose.needsUpdate = m.tint.needsUpdate = true } })
  }
  get size() { return this.all.length }
}

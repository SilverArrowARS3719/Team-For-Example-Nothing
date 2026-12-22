import * as THREE from 'three'
import { rng, pick, clamp, lerp, ease } from './util.ts'
import { CLOTH, LOW, O, P, SKIN, type Look, type Outfit, type Pattern, type Prim } from './wardrobe.ts'
import { material } from './fabric.ts'
import { HIP, KNEE, LEG, SHAPE } from './shape.ts'
export { SHAPE } from './shape.ts'
export type { Look } from './wardrobe.ts'

// ---- bones -------------------------------------------------------------
const B = { root: 0, hips: 1, spine: 2, head: 3, mouth: 4, lids: 5, brows: 6, armL: 7, foreL: 8, armR: 9, foreR: 10, legL: 11, shinL: 12, legR: 13, shinR: 14, jaw: 15, bag: 16 }
const EYE = { x: 0.0398, y: 1.624, z: 0.0885, r: 0.0238 }
/** 1 for the full model, less for the copy seen from far away. */
let Q = 1
const fewer = (n: number, least: number) => (Q === 1 ? n : Math.max(least, Math.round(n * Q)))
const JOINTS: [parent: number, x: number, y: number, z: number][] = [
  [-1, 0, 0, 0], [0, 0, 0.9, 0], [1, 0, 1.02, 0], [2, 0, 1.46, 0], [3, 0, 1.549, 0.1], [3, 0, EYE.y, EYE.z], [3, 0, 1.655, 0.1],
  [2, 0.168, 1.355, 0], [7, 0.21, 1.11, 0], [2, -0.168, 1.355, 0], [9, -0.21, 1.11, 0],
  [1, 0.088, 0.87, 0], [11, 0.095, KNEE, 0], [1, -0.088, 0.87, 0], [13, -0.095, KNEE, 0], [3, 0, 1.6, 0.0],
  [2, 0.155, 1.41, 0], // a shoulder bag hangs from here
]
type V3 = [number, number, number]
type Weights = [number, number, number] // bone a, bone b, share of b
type Skin = number | ((x: number, y: number, z: number) => Weights)
type Paint = string | ((x: number, y: number, z: number) => string)
type Fx = [kind: number, pattern: number, alt: string]
// What the shader in fabric.ts should treat each part as.
const CLOTHING = 0, FLESH = 1, HAIR = 2, SHINY = 3, EYEBALL = 4, MATT = 5
const PAT: Record<Pattern, number> = { plain: 0, stripe: 1, floral: 2, batik: 3, camo: 4, check: 5, dots: 6, denim: 7, knit: 8, star: 9, heart: 10, smile: 11, band: 12 }

const colorCache = new Map<string, THREE.Color>()
const col = (c: string) => { let v = colorCache.get(c); if (!v) colorCache.set(c, (v = new THREE.Color(c))); return v }
const step = (a: number, b: number, v: number) => clamp((v - a) / (b - a), 0, 1)
const smooth = (a: number, b: number, v: number) => { const t = step(a, b, v); return t * t * (3 - 2 * t) }
const shade = (c: string, f: number) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString()
const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()

class Body {
  pos: number[] = []; nor: number[] = []; col: number[] = []; fx: number[] = []; alt: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = []
  private look: Fx = [CLOTHING, 0, '#000']
  /** Sets what everything added after this is made of. */
  as(kind: number, pattern = 0, alt = '#000') { this.look = [kind, pattern, alt]; return this }
  add(g: THREE.BufferGeometry, paint: Paint, skin: Skin, m?: THREE.Matrix4) {
    if (m) g.applyMatrix4(m)
    const p = g.attributes.position, n = g.attributes.normal, base = this.pos.length / 3, [k, pat, a] = this.look, ac = col(a)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      this.pos.push(x, y, z); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.fx.push(k, pat); this.alt.push(ac.r, ac.g, ac.b)
      const c = col(typeof paint === 'string' ? paint : paint(x, y, z)); this.col.push(c.r, c.g, c.b)
      const w: Weights = typeof skin === 'number' ? [skin, 0, 0] : skin(x, y, z)
      this.si.push(w[0], w[1], 0, 0); this.sw.push(1 - w[2], w[2], 0, 0)
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i))
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i)
    g.dispose()
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, paint: Paint, skin: Skin, seg = 14, rot?: V3) {
    if (Q < 1) { if (Math.max(rx, ry, rz) < 0.012) return; seg = fewer(seg, 6) }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), new THREE.Vector3(rx, ry, rz))
    this.add(new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7)), paint, skin, m)
  }
  /** Smooth tube through rings of [y, centreX, centreZ, radiusX, radiusZ, squareness]. */
  loft(rings: number[][], paint: Paint, skin: Skin, seg = 24, sub = 4, caps = true, warp?: (p: V3, a: number) => V3) {
    seg = fewer(seg, 8); sub = fewer(sub, 1); rings = rings.map((r) => (r.length < 6 ? [...r, 2] : r))
    const at = (i: number) => rings[clamp(i, 0, rings.length - 1)], rows: number[][] = []
    for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sub; s++) {
      const t = s / sub
      rows.push(at(i).map((_, k) => {
        const a = at(i - 1)[k], b = at(i)[k], c = at(i + 1)[k], d = at(i + 2)[k]
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
      }))
    }
    rows.push(at(rings.length - 1))
    const pos: number[] = [], idx: number[] = []
    for (const [y, cx, cz, rx, rz, n] of rows) for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / n
      let p: V3 = [cx + Math.sign(c) * Math.abs(c) ** e * rx, y, cz + Math.sign(s) * Math.abs(s) ** e * rz]
      if (warp) p = warp(p, a); pos.push(...p)
    }
    const up = rows.at(-1)![0] > rows[0][0]
    const tri = (a: number, b: number, c: number) => (up ? idx.push(a, b, c) : idx.push(a, c, b))
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg
      tri(a, c, b); tri(b, c, d)
    }
    if (caps) for (const e of [0, rows.length - 1]) {
      const r = rows[e], k = pos.length / 3
      pos.push(r[1], r[0], r[2])
      for (let j = 0; j < seg; j++) { const a = e * seg + j, b = e * seg + ((j + 1) % seg); e ? tri(k, b, a) : tri(k, a, b) }
    }
    this.mesh(pos, idx, paint, skin)
  }
  /** Tapered strip along a curve: hair, straps, fingers. `out` is the way its flat side faces. */
  lock(pts: V3[], r0: number, r1: number, paint: Paint, skin: Skin, o: { flat?: number; seg?: number; rows?: number; out?: (p: THREE.Vector3) => THREE.Vector3; blunt?: boolean; r?: (t: number) => number } = {}) {
    if (Q < 1 && !o.r && Math.max(r0, r1) < 0.005) return
    const { flat = 0.42, blunt = false } = o, seg = fewer(o.seg ?? 6, 4), rows = fewer(o.rows ?? 7, 3), curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pos: number[] = [], idx: number[] = []
    const T = new THREE.Vector3(), N = new THREE.Vector3(), Bi = new THREE.Vector3(), C = new THREE.Vector3()
    for (let i = 0; i <= rows; i++) {
      const t = i / rows; curve.getPoint(t, C); curve.getTangent(t, T); N.copy(o.out ? o.out(C) : C.clone().sub(HEAD_C)); N.addScaledVector(T, -N.dot(T)).normalize(); Bi.crossVectors(T, N)
      const r = o.r ? o.r(t) : lerp(r0, r1, t) * (blunt ? Math.sqrt(Math.min(1, (1 - t) * 9 + 0.12)) : Math.sqrt(Math.max(0, 1 - t ** 3))) * Math.min(1, 0.45 + t * 5) + 0.0004
      for (let j = 0; j < seg; j++) { const a = (j / seg) * 6.2832, c = Math.cos(a) * r, s = Math.sin(a) * r * flat; pos.push(C.x + Bi.x * c + N.x * s, C.y + Bi.y * c + N.y * s, C.z + Bi.z * c + N.z * s) }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg) }
    for (const e of [0, rows]) { const k = pos.length / 3; curve.getPoint(e / rows, C); pos.push(C.x, C.y, C.z); for (let j = 0; j < seg; j++) { const a = e * seg + j, b = e * seg + ((j + 1) % seg); e ? idx.push(k, a, b) : idx.push(k, b, a) } }
    this.mesh(pos, idx, paint, skin)
  }
  mesh(pos: number[], idx: number[], paint: Paint, skin: Skin) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); this.add(g, paint, skin)
  }
  build() {
    for (let i = 0; i < this.pos.length; i += 3) { const k = this.si[(i / 3) * 4]; if (this.pos[i + 1] < HIP && !(k >= B.armL && k <= B.foreR)) this.pos[i + 1] = HIP - (HIP - this.pos[i + 1]) * LEG }
    const g = new THREE.BufferGeometry()
    for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['fx', this.fx, 2], ['alt', this.alt, 3], ['skinWeight', this.sw, 4]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.idx)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2.2, 1))
    return g
  }
}

const geo: Record<Prim[0], () => THREE.BufferGeometry> = {
  b: () => new THREE.BoxGeometry(1, 1, 1), c: () => new THREE.CylinderGeometry(1, 1, 1, 18), s: () => new THREE.SphereGeometry(1, 14, 10),
  k: () => new THREE.ConeGeometry(1, 1, 18), t: () => new THREE.TorusGeometry(1, 0.14, 7, 20),
}

/** Half-sizes and middle of the skull. */
const H = { y: 1.625, x: 0.1015, h: 0.141, z: 0.121 }, HEAD_C = new THREE.Vector3(0, H.y - 0.01, -0.012)

/** Build and age, worked out once and shared by the mesh and its skeleton. */
function figure(look: Look, age: number, seed: string) {
  const r = rng(seed), kid = age < 13, fem = look.sex === 'f'
  const fat = look.build ?? (kid ? -0.25 : (r() - 0.45) * 0.7 + (age > 45 ? r() * 0.6 : 0) + (look.outfit === 'santa' ? 1.5 : 0))
  const girth = (kid ? 0.92 : 1) * (1 + fat * 0.13), arms = Math.max(0, girth - 1) * 0.19 + (fem ? -0.012 : 0.004) + (kid ? -0.012 : 0)
  return { kid, fem, fat, girth, arms }
}

/** `detail` below 1 gives the light copy used at a distance and for passers-by. */
export function buildGeometry(look: Look, age: number, seed: string, detail = 1) { Q = detail; try { return sculpt(look, age, seed) } finally { Q = 1 } }
function sculpt(look: Look, age: number, seed: string) {
  const r = rng(seed + 'b'), b = new Body(), o: Outfit = { ...(O[look.outfit] ?? O.tee), ...look.wear }
  const { kid, fem, fat, girth, arms } = figure(look, age, seed), limb = (kid ? 0.92 : 1) + fat * 0.1
  const skin = SKIN[look.skin - 1] ?? SKIN[1], deep = mix(skin, '#8a2f1c', 0.3)
  const tops = Array.isArray(o.top) ? o.top : o.top ? [o.top] : CLOTH, top = look.wear?.top as string ?? look.topColor ?? pick(r, tops)
  const alt = o.alt ?? pick(r, CLOTH.filter((c) => c !== top)), bottom = o.bottom === 'same' ? top : o.bottom ?? top
  const old = age > 68, hairColor = look.hairColor ?? (look.hair === 'pink' ? '#ee7fb2' : old ? '#dcd9d2' : age > 58 ? '#8f8c87' : pick(r, ['#17120f', '#1d1613', '#2b1c14', '#241812']))
  const pat = !look.wear && o.pattern === 'stripe' && r() < 0.4 ? 0 : PAT[o.pattern ?? 'plain'], cloth = (p = pat, c = CLOTHING) => b.as(c, p, p ? alt : shade(top, 0.8))

  const torsoW: Skin = (x, y) => (y < 0.9 ? [B.hips, x > 0 ? B.legL : B.legR, step(0.9, 0.74, y) * 0.62 * smooth(0, 0.07, Math.abs(x))] : [B.spine, B.hips, step(1.08, 0.9, y)])
  const armW = (s: number): Skin => (_x, y) => { const arm = s > 0 ? B.armL : B.armR, fore = s > 0 ? B.foreL : B.foreR; return y > 1.2 ? [arm, B.spine, smooth(1.32, 1.43, y) * 0.8] : [arm, fore, smooth(1.17, 1.05, y)] }
  const legW = (s: number): Skin => (_x, y) => { const leg = s > 0 ? B.legL : B.legR, shin = s > 0 ? B.shinL : B.shinR; return y > 0.7 ? [leg, B.hips, step(0.76, 0.92, y) * 0.85] : [leg, shin, smooth(0.54, 0.4, y)] }

  // ---- torso ----
  const belly = clamp(fat * 0.05, 0, 0.1), bust = fem && !kid ? 1 : 0
  const core = (fem && !kid
    ? [[0.79, 0.172, 0.124, -0.004, 2.3], [0.88, 0.17, 0.126, -0.006, 2.2], [0.97, 0.146, 0.106, 0, 2.1], [1.05, 0.135, 0.098, 0.002, 2.1], [1.14, 0.143, 0.104, 0.006, 2.2], [1.225, 0.155, 0.112, 0.014, 2.3], [1.3, 0.157, 0.1, 0.006, 2.4], [1.355, 0.14, 0.084, -0.002, 2.3], [1.395, 0.1, 0.07, -0.003, 2.1], [1.432, 0.058, 0.057, -0.002, 2]]
    : [[0.79, 0.164, 0.118, 0, 2.4], [0.88, 0.163, 0.12, -0.004, 2.3], [0.97, 0.153, 0.108, 0, 2.3], [1.06, 0.153, 0.106, 0.002, 2.3], [1.15, 0.166, 0.112, 0.005, 2.4], [1.24, 0.177, 0.119, 0.008, 2.5], [1.31, 0.175, 0.11, 0.002, 2.5], [1.362, 0.152, 0.092, -0.004, 2.3], [1.403, 0.108, 0.075, -0.004, 2.1], [1.44, 0.064, 0.062, -0.002, 2]]
  ).map(([y, rx, rz, cz, n]) => { const w = belly * Math.exp(-(((y - 1.0) / 0.13) ** 2)); return [y, 0, cz + w * 0.8, rx * girth + w * 0.35, rz * girth + w * 0.55, n] })
  const ring = (y: number, grow = 0) => {
    let i = core.findIndex((k) => k[0] >= y); if (i < 1) i = i < 0 ? core.length - 1 : 1
    const at = (k: number) => core[clamp(k, 0, core.length - 1)], t = step(at(i - 1)[0], at(i)[0], y)
    const v = at(i).map((_, k) => { const [a, b, c, d] = [at(i - 2)[k], at(i - 1)[k], at(i)[k], at(i + 1)[k]]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t) })
    v[0] = y; v[3] += grow; v[4] += grow; return v
  }
  const front = (y: number, x = 0) => { const q = ring(y), k = Math.max(0, 1 - Math.abs(x / q[3]) ** q[5]) ** (1 / q[5]); return q[2] + q[4] * k + chest([x, y, 0]) }
  /** Bust, pushed out of the front of whatever is worn over it. */
  const chest = (p: V3) => (bust ? 0.026 * girth * Math.exp(-(((Math.abs(p[0]) - 0.066) / 0.05) ** 2) - ((p[1] - 1.222) / 0.052) ** 2) : 0)
  const bustWarp = (p: V3): V3 => (p[2] > 0 ? [p[0], p[1], p[2] + chest(p) * step(0, 0.06, p[2])] : p)

  const gown = o.legs === 'gown', fit = (o.fit ?? 0) + 0.011, tucked = !!o.belt && !o.fur || !!o.bib || o.legs === 'skirt', hem = tucked ? 0.93 : o.hem ?? (gown ? 0.96 : 0.79)
  const bPat = o.denim ? PAT.denim : o.pattern === 'camo' ? PAT.camo : o.bottom === 'same' ? pat : 0
  /** How far the top stands off the body at height y; it hangs looser below the waist. */
  const out = (y: number) => fit + (tucked ? 0 : 0.007 * smooth(1.04, 0.95, y))
  /** Flat piece of cloth laid over the front: bibs, pockets, shirt fronts. */
  const panel = (lo: number, hi: number, half: (y: number) => number, lift: number, c: string, rows = 14) => {
    const pos: number[] = [], idx: number[] = [], N = 14
    for (let i = 0; i <= rows; i++) { const y = lerp(lo, hi, i / rows), w = half(y); for (let j = 0; j <= N; j++) { const x = lerp(-w, w, j / N); pos.push(x, y, front(Math.max(0.8, y), x) + out(y) + lift) } }
    for (let i = 0; i < rows; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1) }
    b.mesh(pos, idx, c, torsoW)
  }
  // Hips of the trousers or skirt, always there so no gap can open at the waist.
  b.as(CLOTHING, bPat, bPat ? alt : shade(bottom, 0.8)).loft([[0.742, 0, -0.004, 0.05, 0.05, 2], [0.765, 0, -0.004, 0.095 * girth, 0.068 * girth, 2.1], ...[0.8, 0.85, 0.9, 0.97, 1.0].map((y) => { const q = ring(y, tucked ? 0.012 : 0.004); if (y > 0.82 && y < 0.88) q[4] *= 0.93; if (y < 0.82) { q[3] *= 0.9; q[4] *= 0.74 } return q })], gown ? top : bottom, torsoW, 32, 3)
  const rows = [hem, ...core.map((k) => k[0]).filter((y) => y > hem + 0.025 && y < 1.42), 1.425].map((y) => {
    const q = ring(Math.max(0.79, y), y > 1.38 ? 0.012 : tucked && y < 1 ? 0.004 : out(y)); q[0] = y
    if (y < 0.86 && !gown) { const f = step(0.86, 0.5, y) * (o.fur ? 0.05 : 0.035); q[3] += f + 0.004; q[4] += f + 0.004 }
    return q
  })
  cloth().loft(rows, top, torsoW, kid ? 30 : 38, 4, false, bustWarp)
  // Turned-up edge at the bottom of the top
  if (!tucked && !gown) { const rib = o.collar === 'hood' || look.outfit === 'bomber' || o.pattern === 'knit', e = rows[0]; cloth(rib ? PAT.knit : 0).loft([[hem - (rib ? 0.022 : 0.002), 0, e[2], e[3] - (rib ? 0.008 : 0.001), e[4] - (rib ? 0.008 : 0.001), e[5]], [hem + (rib ? 0.012 : 0.01), 0, e[2], e[3] + 0.003, e[4] + 0.003, e[5]]], o.fur ? '#fbfaf6' : shade(top, 0.9), torsoW, 38, 1, false) }
  if (o.fur) { b.as(HAIR); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, e = rows[0]; b.ball(Math.cos(a) * (e[3] + 0.004), hem, e[2] + Math.sin(a) * (e[4] + 0.004), 0.032, 0.03, 0.028, '#fbfaf6', B.hips, 8) } for (let i = 0; i < 9; i++) b.ball(0, hem + 0.05 + i * 0.066, front(Math.max(0.8, hem + 0.05 + i * 0.066)) + fit, 0.028, 0.038, 0.016, '#fbfaf6', torsoW, 8) }
  const strip = (x: number, y0: number, y1: number, w: number, c: string, lift = 0.003, sk: Skin = torsoW) => b.lock(Array.from({ length: 13 }, (_, i) => lerp(y0, y1, i / 12)).map((y): V3 => [x, y, front(y, x) + out(y) + lift]), w, w, c, sk, { flat: 0.16, seg: 6, rows: 22, blunt: true, out: () => new THREE.Vector3(0, 0, 1) })
  if (o.inner) { // open jacket: a wedge of shirt between the lapels
    b.as(CLOTHING, 0, shade(o.inner, 0.8)); panel(1.1, 1.4, (y) => 0.004 + (y - 1.1) * 0.2, 0.0035, o.inner, 20)
    b.as(CLOTHING); for (const s of [1, -1]) b.lock([[s * 0.006, 1.08, front(1.08) + fit + 0.004], [s * 0.05, 1.2, front(1.2, 0.05) + fit + 0.006], [s * 0.074, 1.31, front(1.31, 0.074) + fit + 0.006], [s * 0.06, 1.41, 0.05], [s * 0.05, 1.45, 0]], 0.02, 0.022, shade(top, 1.18), torsoW, { flat: 0.18, rows: 14, seg: 8, blunt: true, out: (p) => new THREE.Vector3(p.x, 0, p.z + 0.02) })
    b.as(CLOTHING); strip(0, 1.13, 1.385, 0.013, o.tie || '#7a2733', 0.005)
    b.as(SHINY); for (const y of [1.0, 0.92]) b.ball(0.012, y, front(y) + fit + 0.003, 0.008, 0.008, 0.004, shade(top, 0.5), torsoW, 8)
  }
  const y0 = Math.max(hem + 0.02, 0.8)
  if (o.close === 'button') { b.as(CLOTHING); strip(0, y0, 1.4, 0.013, shade(top, 0.95), 0.0035); b.as(SHINY); for (let y = 1.355; y > y0 + 0.03; y -= 0.083) b.ball(0, y, front(y) + out(y) + 0.0068, 0.0062, 0.0062, 0.003, mix(top, '#fff8e8', 0.65), torsoW, 8) }
  if (o.close === 'zip') { b.as(SHINY); strip(0, y0, 1.41, 0.0055, '#b9bec6', 0.003); b.ball(0, 1.34, front(1.34) + fit + 0.007, 0.006, 0.014, 0.004, '#dfe3e8', torsoW, 8) }
  if (o.belt) { const w = o.fur ? 1.0 : 0.948; b.as(SHINY).loft([w - 0.018, w + 0.018].map((y) => ring(y, o.fur ? fit + 0.012 : 0.017)), o.belt, torsoW, 34, 1, false); b.add(new THREE.BoxGeometry(o.fur ? 0.07 : 0.042, o.fur ? 0.055 : 0.034, 0.008), '#d2a640', torsoW, new THREE.Matrix4().makeTranslation(0, w, front(w) + (o.fur ? fit + 0.014 : 0.02))) }
  if (o.vest) { // sleeveless over-vest with an open front
    const wrap = (ys: number[], grow: number, c: string) => {
      const pos: number[] = [], idx: number[] = [], N = 34
      for (const [y, , cz, rx, rz, n] of ys.map((y) => ring(y, out(y) + grow))) for (let j = 0; j <= N; j++) { const gap = 0.16 + step(1.2, 1.36, y) * 0.5, a = Math.PI / 2 + gap + (j / N) * (Math.PI * 2 - gap * 2), c0 = Math.cos(a), s = Math.sin(a), e = 2 / n; pos.push(...bustWarp([Math.sign(c0) * Math.abs(c0) ** e * rx, y, cz + Math.sign(s) * Math.abs(s) ** e * rz])) }
      for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2) }
      b.mesh(pos, idx, c, torsoW)
    }
    b.as(CLOTHING, 0, shade(o.vest, 0.8)); wrap([0.8, 0.84, 0.88, 0.925, 0.97, 1.015, 1.06, 1.105, 1.15, 1.195, 1.24, 1.28, 1.32, 1.345, 1.365], 0.011, o.vest)
    if (o.stripes) { b.as(SHINY); for (const y of [0.95, 1.12]) wrap([y, y + 0.04], 0.0135, o.stripes) }
  } else if (o.stripes) for (const y of o.legs === 'trousers' && look.outfit !== 'sports' ? [1.0, 1.14] : []) b.as(SHINY).loft([y - 0.018, y + 0.018].map((k) => ring(k, out(k) + 0.004)), o.stripes, torsoW, 34, 1, false, bustWarp)
  if (o.badge) { b.as(SHINY).ball(0.08 * girth, 1.265, front(1.265, 0.08) + fit, 0.017, 0.013, 0.004, '#d9ad38', torsoW, 10); b.add(new THREE.BoxGeometry(0.052, 0.015, 0.004), '#20242e', torsoW, new THREE.Matrix4().makeTranslation(-0.08 * girth, 1.262, front(1.262, 0.08) + fit + 0.002)) }
  if (o.apron || o.bib) {
    const c = o.apron ?? o.bib!, pos: number[] = [], idx: number[] = [], N = 16, R = 16, lo = o.apron ? 0.56 : 0.92
    b.as(CLOTHING, o.denim ? PAT.denim : 0, shade(c, 0.8))
    for (let i = 0; i <= R; i++) { const y = lerp(lo, 1.3, i / R), half = y > 1.06 ? lerp(0.155, 0.092, smooth(1.06, 1.16, y)) * girth : 0.17 * girth, q = ring(Math.max(0.8, y)); for (let j = 0; j <= N; j++) { const x = lerp(-half, half, j / N), k = Math.max(0, 1 - Math.abs(x / (q[3] + 0.03)) ** 2.2) ** 0.45; pos.push(x, y, q[2] + (q[4] + fit + 0.012) * k + chest([x, y, 0]) + (y < 0.85 ? 0.012 : 0)) } }
    for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1) }
    b.mesh(pos, idx, c, torsoW)
    if (o.apron) { b.lock([[-0.075, 0.95, front(0.95, 0.075) + fit + 0.013], [0, 0.945, front(0.945) + fit + 0.02], [0.075, 0.95, front(0.95, 0.075) + fit + 0.013]], 0.006, 0.006, shade(c, 0.8), torsoW, { rows: 8, blunt: true }); b.loft([1.005, 1.022].map((y) => ring(y, fit + 0.006)), shade(c, 0.86), torsoW, 30, 1, false) }
    for (const s of [1, -1]) b.lock([[s * 0.082, 1.285, front(1.285, 0.082) + fit + 0.013], [s * 0.085, 1.33, front(1.33, 0.085) + fit + 0.01], [s * 0.084, 1.375, front(1.375, 0.084) + fit + 0.01], [s * 0.08, 1.418 + fit, 0.02], [s * 0.074, 1.375, -0.085 - fit], [s * 0.04, 1.25, -ring(1.25)[4] - fit - 0.004], [s * -0.03, 1.02, -ring(1.02)[4] - fit - 0.004]], 0.012, 0.012, c, torsoW, { flat: 0.25, rows: 26, blunt: true, out: (p) => new THREE.Vector3(0, p.y > 1.33 ? 1 : 0.1, p.z) })
    if (o.bib) { b.as(SHINY); for (const s of [1, -1]) b.ball(s * 0.076, 1.275, front(1.275, 0.076) + fit + 0.016, 0.009, 0.009, 0.004, '#d8b24a', torsoW, 10) }
  }
  if (o.sash) { b.as(CLOTHING, PAT.batik, '#a8293f'); const w = fit + 0.014; b.lock([[-0.15 * girth, 0.93, 0.05], [-0.06, 1.06, front(1.06, 0.06) + w], [0.04, 1.2, front(1.2, 0.04) + w], [0.105, 1.34, front(1.34, 0.105) + w], [0.115, 1.415 + fit, 0.0], [0.11, 1.34, -0.1 - fit], [0.12, 1.1, -0.15], [0.12, 0.72, -0.19], [0.12, 0.45, -0.2]], 0.075, 0.085, o.sash, torsoW, { flat: 0.09, rows: 34, seg: 10, blunt: true, out: (p) => new THREE.Vector3(p.x * 0.6, p.y > 1.33 ? 0.12 : 0, p.z) }) }
  if (o.tie && !o.inner) { b.as(CLOTHING, 0, shade(o.tie, 0.8)); strip(0, 1.08, 1.37, 0.017, o.tie, 0.006); b.ball(0, 1.392, 0.077, 0.014, 0.013, 0.011, shade(o.tie, 0.9), B.spine, 10) }

  // ---- collar and neck ----
  b.as(FLESH).loft([[1.37, 0, -0.006, 0.058, 0.058], [1.42, 0, -0.006, 0.049, 0.052], [1.47, 0, -0.004, 0.046 * (fem || kid ? 0.92 : 1.06), 0.05], [1.54, 0, 0.002, 0.048 * (fem || kid ? 0.92 : 1.06), 0.055]], skin, (_x, y) => [B.spine, B.head, step(1.42, 1.5, y)], 22, 3)
  const neckRing = (y: number, rx: number, rz: number, cz = -0.004) => [y, 0, cz, rx, rz], c0 = o.collar ?? 'crew', edge = o.pattern === 'band' ? alt : shade(top, 0.88)
  if (c0 === 'v' || c0 === 'lapel') b.as(FLESH).add(new THREE.CircleGeometry(1, 3), skin, B.spine, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.375, 0.079), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62, 0, -Math.PI / 2)), new THREE.Vector3(0.062, 0.046, 1)))
  cloth(0)
  if (c0 === 'crew' || c0 === 'v') b.loft([neckRing(1.414, 0.076, 0.07), neckRing(1.43, 0.064, 0.062), neckRing(1.436, 0.0515, 0.0545)], edge, B.spine, 28, 2, false)
  if (c0 === 'mandarin') b.loft([neckRing(1.414, 0.075, 0.07), neckRing(1.43, 0.064, 0.063), neckRing(1.462, 0.06, 0.061), neckRing(1.464, 0.055, 0.056)], edge, B.spine, 28, 2, false)
  if (c0 === 'shirt' || c0 === 'polo') {
    b.loft([neckRing(1.416, 0.073, 0.068), neckRing(1.445, 0.062, 0.062), neckRing(1.47, 0.058, 0.06, -0.008)], edge, B.spine, 28, 2, false)
    const pos: number[] = [], idx: number[] = [], N = 40, R = 5
    for (let i = 0; i <= R; i++) for (let j = 0; j <= N; j++) {
      const t = i / R, a = lerp(0.1 + t * 0.2, Math.PI * 2 - 0.1 - t * 0.2, j / N), f = Math.min(a, Math.PI * 2 - a), low = 1.428 - 0.036 * smooth(1.25, 0.25, f), y = lerp(1.471, low, t), q = ring(Math.min(1.43, y)), k = Math.sin((t * Math.PI) / 2)
      pos.push(Math.sin(a) * lerp(0.0565, Math.max(0.078, q[3] * 0.72 + 0.016), k), y, Math.cos(a) * lerp(0.0585, f < 1.4 ? Math.max(0.076, front(y, 0.03) + fit + 0.009) : 0.082, k) - 0.004)
    }
    for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2) }
    b.mesh(pos, idx, shade(top, 0.98), B.spine)
  }
  if (c0 === 'hood') {
    b.lock([[0.05, 1.42, 0.072], [0.098, 1.425, 0.02], [0.088, 1.425, -0.06], [0, 1.41, -0.115], [-0.088, 1.425, -0.06], [-0.098, 1.425, 0.02], [-0.05, 1.42, 0.072]], 0.033, 0.033, shade(top, 0.96), B.spine, { flat: 0.75, seg: 10, rows: 26, blunt: true, out: () => new THREE.Vector3(0, 1, 0) })
    b.ball(0, 1.375, -0.112, 0.095, 0.07, 0.04, shade(top, 0.94), B.spine, 18); b.as(MATT); for (const s of [1, -1]) { b.lock([[s * 0.032, 1.41, 0.09], [s * 0.036, 1.33, front(1.33, 0.036) + fit + 0.006], [s * 0.034, 1.23, front(1.23, 0.034) + fit + 0.007]], 0.0038, 0.0038, '#f4f1ea', torsoW, { flat: 1, rows: 10, blunt: true }); b.as(SHINY).ball(s * 0.034, 1.225, front(1.225, 0.034) + fit + 0.007, 0.005, 0.01, 0.005, '#c9ced6', torsoW, 8); b.as(MATT) }
    // Kangaroo pocket
    cloth(0); panel(0.87, 1.0, (y) => lerp(0.105, 0.075, smooth(0.93, 1.0, y)) * girth, 0.006, shade(top, 0.95), 8)
  }
  if (o.scarf) b.as(CLOTHING, 0, shade(o.scarf, 0.8)).loft([neckRing(1.4, 0.088, 0.084), neckRing(1.43, 0.084, 0.082), neckRing(1.455, 0.064, 0.064)], o.scarf, B.spine, 26, 2, false)

  // ---- arms and hands ----
  const f = (fem || kid ? 0.86 : 1.02) * limb
  for (const s of [1, -1]) {
    const w = armW(s), fore = s > 0 ? B.foreL : B.foreR, X = (x: number) => s * (x + arms)
    const arm = [[1.388, 0.116, -0.004, 0.015, 0.028], [1.368, 0.135, -0.004, 0.026, 0.038], [1.337, 0.153, -0.002, 0.034, 0.043], [1.29, 0.171, 0, 0.04, 0.046], [1.225, 0.188, 0, 0.0405, 0.045], [1.14, 0.204, 0, 0.0365, 0.0405], [1.08, 0.213, 0, 0.0375, 0.04], [1.0, 0.221, 0.004, 0.038, 0.04], [0.93, 0.229, 0.007, 0.031, 0.034], [0.868, 0.234, 0.01, 0.0235, 0.0285]].map(([y, x, z, rx, rz]) => [y, X(x), z, rx * f, rz * f])
    const sl = o.sleeve ?? 0.42, end = lerp(1.4, 0.882, sl), at = (y: number) => { const i = arm.findIndex((a) => a[0] <= y), a = arm[Math.max(0, i - 1)], c = arm[i < 0 ? arm.length - 1 : i], t = step(a[0], c[0], y); return a.map((q, k) => lerp(q, c[k], t)) }
    b.as(FLESH).loft(sl ? [at(end + 0.03), ...arm.filter((a) => a[0] < end + 0.02)] : arm, skin, w, 16, 3)
    if (sl) {
      const g = fit + 0.003, loose = sl < 0.7 ? 0.009 : 0.002, sr = [...arm.filter((a) => a[0] > end + 0.03), [...at(end)].map((q, k) => (k === 0 ? end : q))].map(([y, x, z, rx, rz]) => { const e = step(1.39, end, y) * loose; return [y + (y > 1.38 ? 0.006 : 0), x, z, rx + g + e, rz + g + e] })
      cloth(o.inner ? 0 : pat).loft(sr, top, w, 20, 4)
      const q = sr.at(-1)!, rib = c0 === 'hood' || look.outfit === 'bomber' || o.pattern === 'knit'
      if (o.fur) { b.as(HAIR); for (let i = 0; i < 9; i++) { const a = i * 0.698; b.ball(q[1] + Math.cos(a) * q[3], end + 0.01, q[2] + Math.sin(a) * q[4], 0.021, 0.026, 0.021, '#fbfaf6', fore, 7) } }
      else cloth(rib ? PAT.knit : 0).loft(rib ? [[end + 0.012, ...q.slice(1, 3), q[3] + 0.002, q[4] + 0.002], [end - 0.018, ...q.slice(1, 3), q[3] - 0.004, q[4] - 0.004]] : [[end + 0.012, ...q.slice(1, 3), q[3] + 0.0025, q[4] + 0.0025], [end - 0.002, ...q.slice(1, 3), q[3] + 0.0025, q[4] + 0.0025]], o.pattern === 'band' || look.outfit === 'sports' ? o.stripes ?? alt : edge, w, 18, 1, false)
      if (o.stripes && sl === 1) b.as(SHINY).loft([1.0, 0.97].map((y) => { const a = at(y); return [y, a[1], a[2], a[3] + g + 0.004, a[4] + g + 0.004] }), o.stripes, w, 18, 1, false)
    }
    // Hand: palm, curled fingers, thumb and nails
    b.as(FLESH); const hx = X(0.235), k = fem || kid ? 0.88 : 1
    b.loft([[0.875, hx, 0.01, 0.0215 * k, 0.026 * k], [0.845, hx, 0.012, 0.0165 * k, 0.033 * k, 2.4], [0.812, hx, 0.013, 0.0165 * k, 0.038 * k, 2.6], [0.788, hx - s * 0.002, 0.013, 0.013 * k, 0.036 * k, 2.6]], skin, fore, 16, 3)
    for (let i = 0; i < 4; i++) { const z = 0.013 + (i - 1.5) * 0.0188 * k, L = [0.058, 0.068, 0.064, 0.052][3 - i] * k; b.lock([[hx - s * 0.001, 0.8, z], [hx - s * 0.004, 0.79 - L * 0.42, z], [hx - s * 0.013, 0.79 - L * 0.8, z + 0.001], [hx - s * 0.026, 0.79 - L, z + 0.002]], 0.0098 * k, 0.0082 * k, skin, fore, { flat: 1, seg: 8, rows: 8, blunt: true, out: () => new THREE.Vector3(s, 0, 0) }) }
    b.lock([[hx - s * 0.002, 0.848, 0.036 * k + 0.004], [hx - s * 0.008, 0.822, 0.055 * k + 0.003], [hx - s * 0.014, 0.795, 0.06 * k + 0.003]], 0.0125 * k, 0.0088 * k, skin, fore, { flat: 1, seg: 8, rows: 7, blunt: true, out: () => new THREE.Vector3(s, 0, 0) })
    if (s > 0 && sl < 0.9 && (look.wear ? look.wear.watch : r() < 0.4)) { b.as(SHINY).loft([[0.893, X(0.2325), 0.009, 0.0275 * f, 0.0325 * f], [0.872, X(0.234), 0.01, 0.0265 * f, 0.031 * f]], '#22252c', fore, 18, 1, false); b.ball(X(0.233) + 0.026 * f, 0.882, 0.01, 0.005, 0.016, 0.016, '#c9ced6', fore, 12) }
  }

  // ---- legs and shoes ----
  const leg = (s: number) => [[0.9, 0.068, -0.004, 0.074, 0.098], [0.8, 0.086, -0.002, 0.086, 0.109], [0.68, 0.092, 0.002, 0.072, 0.086], [0.52, 0.095, 0.006, 0.052, 0.057], [0.46, 0.095, 0.006, 0.0475, 0.053], [0.35, 0.096, -0.006, 0.05, 0.055], [0.22, 0.097, -0.004, 0.036, 0.04], [0.09, 0.098, 0, 0.029, 0.034]].map(([y, x, z, rx, rz]) => [y, s * (x * (kid ? 0.93 : 1) + Math.max(0, girth - 1) * 0.06), z, rx * limb * (fem ? 1.02 : 1), rz * limb])
  const kind = o.legs ?? 'trousers', style = o.shoes ?? 'sneaker', c = o.shoe ?? pick(r, ['#f3f0ea', '#2d2a28', '#a8452f', '#3f5f94']), flash = pick(r, ['#c8452f', '#2b7a80', '#3f64a6', '#333d4c'])
  for (const s of [1, -1]) {
    const w = legW(s), L = leg(s), shin = s > 0 ? B.shinL : B.shinR, foot = L[7][1] + s * 0.003
    if (kind === 'shorts' || kind === 'skirt' || kind === 'long' || kind === 'gown') b.as(FLESH).loft(kind === 'shorts' ? L.filter((l) => l[0] < 0.7) : L, skin, w, 18, 3)
    if (kind === 'trousers' || kind === 'wide' || kind === 'shorts') {
      const end = kind === 'shorts' ? 0.5 : style === 'boot' && kind !== 'wide' ? 0.2 : 0.075, g = kind === 'wide' ? 0.03 : 0.012
      const pr = L.filter((l) => l[0] > end + 0.04).map(([y, x, z, rx, rz]) => { const low = step(0.6, 0.1, y); return [y, x, z, Math.max(rx + g, kind === 'wide' ? 0.076 : 0.052) + low * (kind === 'wide' ? 0.02 : 0.005), Math.max(rz + g, kind === 'wide' ? 0.082 : 0.056) + low * (kind === 'wide' ? 0.02 : 0.009)] })
      const x = L[5][1]; pr.push(kind === 'shorts' ? [end, x, 0.006, 0.079 * limb, 0.085 * limb] : kind === 'wide' ? [end, x, 0.004, 0.1, 0.108] : [end, x + s * 0.002, 0.003, 0.055, 0.066])
      b.as(CLOTHING, bPat, bPat === PAT.camo ? alt : shade(bottom, 0.8)).loft(pr, bottom, w, 22, 5)
      if (kind !== 'wide') { const q = pr.at(-1)!; b.as(CLOTHING, bPat).loft([[end + 0.02, q[1], q[2], q[3] + 0.003, q[4] + 0.003], [end - 0.003, q[1], q[2], q[3] + 0.003, q[4] + 0.003]], o.fur ? '#fbfaf6' : shade(bottom, bPat === PAT.denim ? 1.35 : 0.9), w, 20, 1, false) }
      if (look.outfit === 'sports') b.as(CLOTHING).lock([0.86, 0.7, 0.5, 0.3, 0.12].map((y): V3 => { let q = pr[0]; for (const p of pr) if (p[0] >= y) q = p; return [q[1] + s * (q[3] + 0.002), y, 0] }), 0.013, 0.013, o.stripes!, w, { flat: 0.15, rows: 18, blunt: true, out: () => new THREE.Vector3(s, 0, 0) })
      else if (o.stripes && kind === 'trousers') b.as(SHINY).loft([[0.31, x, -0.004, 0.066 * limb, 0.074 * limb], [0.28, x, -0.004, 0.066 * limb, 0.074 * limb]], o.stripes, w, 20, 1, false)
    }
    const pale = new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }).l > 0.75
    if (style === 'slipper') {
      const strap = look.wear?.shoe ?? '#2a66a0'; b.as(FLESH).loft([[0.018, foot, 0.044, 0.036, 0.098, 2.3], [0.04, foot, 0.036, 0.036, 0.088, 2.2], [0.062, foot, 0.008, 0.031, 0.052], [0.1, foot, 0, 0.029, 0.035]], skin, shin, 18, 3)
      for (let i = 0; i < 5; i++) b.ball(foot + s * (0.026 - i * 0.0135), 0.024, 0.133 - i * i * 0.001 + (i === 4 ? 0.004 : 0) - (4 - i) * 0.007, i === 4 ? 0.0095 : 0.0068, 0.009, 0.014, skin, shin, 8)
      b.as(SHINY).loft([[0, foot, 0.046, 0.045, 0.118, 2.5], [0.018, foot, 0.046, 0.046, 0.12, 2.5]], strap, shin, 22, 1)
      for (const e of [1, -1]) b.lock([[foot + e * 0.04, 0.022, 0.03], [foot + e * 0.03, 0.055, 0.06], [foot - s * 0.008, 0.04, 0.104]], 0.0085, 0.007, shade(strap, 0.85), shin, { flat: 0.5, rows: 7, blunt: true, out: () => new THREE.Vector3(0, 1, 0) })
    } else {
      const slim = style === 'mary' || style === 'formal' ? 0.92 : 1, hi = style === 'boot' ? 0.27 : style === 'sneaker' ? 0.108 : style === 'mary' ? 0.05 : 0.085
      const sole = style === 'sneaker' ? (pale ? '#e4e0d6' : '#f5f2ea') : style === 'boot' ? '#2a2521' : shade(c, 0.55)
      b.as(SHINY, 0).loft([[0, foot, 0.043, 0.043 * slim, 0.122, 2.7], [0.012, foot, 0.043, 0.0465 * slim, 0.126, 2.7], [0.026, foot, 0.043, 0.045 * slim, 0.124, 2.6]], sole, shin, 24, 1)
      const up = [[0.022, foot, 0.043, 0.0425 * slim, 0.12, 2.5], [0.045, foot, 0.036, 0.0425 * slim, 0.11, 2.3], [0.066, foot, 0.014, 0.039 * slim, 0.078, 2.1]]; if (hi > 0.06) up.push([0.088, foot, 0.0, 0.037, 0.054]); if (hi > 0.1) up.push([hi, foot, -0.004, style === 'boot' ? 0.052 : 0.038, style === 'boot' ? 0.058 : 0.047])
      b.as(style === 'sneaker' ? MATT : SHINY); if (style === 'mary') { b.as(FLESH).loft([[0.04, foot, 0.02, 0.034, 0.07], [0.07, foot, 0.004, 0.031, 0.046], [0.1, foot, 0, 0.029, 0.035]], skin, shin, 16, 2); b.as(SHINY).loft(up, c, shin, 24, 3, false); b.lock([[foot + 0.04, 0.05, 0.03], [foot, 0.078, 0.034], [foot - 0.04, 0.05, 0.03]], 0.008, 0.008, c, shin, { flat: 0.4, rows: 8, blunt: true, out: () => new THREE.Vector3(0, 1, 0.2) }) }
      else b.loft(up, c, shin, 24, 3)
      if (style === 'sneaker' || style === 'boot') { b.as(MATT); for (let i = 0; i < 4; i++) { const z = 0.1 - i * 0.017, y = 0.056 + i * 0.0105; b.lock([[foot - 0.02, y - 0.004, z], [foot, y + 0.004, z], [foot + 0.02, y - 0.004, z]], 0.0036, 0.0036, style === 'boot' ? shade(c, 1.6) : pale ? '#cfcabf' : '#fbfaf6', shin, { flat: 0.7, rows: 4, seg: 5, blunt: true, out: () => new THREE.Vector3(0, 1, 0.6) }) } }
      if (style === 'sneaker') { b.as(MATT); for (const e of [1, -1]) b.lock([[foot + e * 0.041, 0.034, 0.055], [foot + e * 0.042, 0.055, 0.02], [foot + e * 0.037, 0.082, -0.01]], 0.009, 0.007, pale ? flash : '#fbfaf6', shin, { flat: 0.22, rows: 6, blunt: true, out: () => new THREE.Vector3(e, 0, 0) }) }
    }
  }
  if (kind === 'skirt' || kind === 'long' || gown) {
    const wed = look.outfit === 'wedding', end = kind === 'skirt' ? 0.5 : wed ? 0.03 : gown ? 0.42 : 0.1, flare = wed ? 0.42 : kind === 'long' ? 0.178 : 0.255, c = gown ? top : bottom, p = gown ? pat : kind === 'long' ? o.bottom === 'same' ? pat : look.outfit === 'kebaya' ? PAT.batik : 0 : 0, pleat = kind === 'skirt' || gown
    const under = !gown && !tucked, sr = [ring(1.0, gown ? fit : under ? 0.003 : 0.013), ring(0.92, gown ? fit + 0.004 : under ? 0.004 : 0.018), under ? ring(0.8, 0.008) : [0.8, 0, 0, 0.19 * girth, 0.156 * girth, 2.1], [lerp(0.8, end, 0.5), 0, 0, lerp(0.19 * girth, flare, 0.55), lerp(0.156 * girth, flare * 0.84, 0.55), 2], [end, 0, 0, flare * Math.max(1, girth), flare * 0.84 * Math.max(1, girth), 2]]
    b.as(CLOTHING, p, p ? (look.outfit === 'kebaya' ? '#e8b45a' : alt) : shade(c, 0.75)).loft(sr, c, (x, y) => { const k = step(0.86, 0.5, y) * 0.74; return [B.hips, x > 0 ? B.legL : B.legR, k * smooth(0.0, 0.06, Math.abs(x))] }, pleat ? 72 : 40, 6, false, pleat ? ([x, y, z], a) => { const k = 1 + Math.sin(a * (gown ? 14 : 24)) * 0.035 * step(0.92, end, y); return [x * k, y, z * k] } : undefined)
    if (wed) { b.as(SHINY); for (let i = 0; i < 30; i++) b.ball(Math.cos(i * 0.21) * 0.345, 0.2 + Math.sin(i * 1.7) * 0.03, Math.sin(i * 0.21) * 0.29, 0.007, 0.007, 0.007, '#fff', B.hips, 6) }
  }

  head(b, look, o, { kid, fem, age, skin, deep, hairColor, girth, top }, r)

  // ---- things carried ----
  const prop = look.prop
  if (prop === 'schoolbag' || prop === 'fieldpack' || prop === 'backpack') {
    const c = prop === 'fieldpack' ? '#4c5a34' : look.wear?.bag ?? pick(r, ['#2a5488', '#b32c27', '#d47a25', '#333d4c']), back = ring(1.2)[4] + fit
    b.as(CLOTHING, 0, shade(c, 0.8)).loft([[0.97, 0, -back - 0.062, 0.115, 0.05, 3], [0.985, 0, -back - 0.064, 0.14, 0.063, 3.4], [1.15, 0, -back - 0.068, 0.148, 0.068, 3.6], [1.3, 0, -back - 0.06, 0.138, 0.058, 3.2], [1.385, 0, -back - 0.05, 0.1, 0.04, 2.6], [1.4, 0, -back - 0.048, 0.06, 0.022, 2]], c, B.spine, 32, 4)
    b.loft([[0.995, 0, -back - 0.125, 0.1, 0.022, 3], [1.01, 0, -back - 0.13, 0.112, 0.028, 3.4], [1.12, 0, -back - 0.13, 0.112, 0.028, 3.4], [1.15, 0, -back - 0.125, 0.1, 0.018, 3]], shade(c, 0.88), B.spine, 26, 2); b.as(SHINY).lock([[-0.09, 1.135, -back - 0.158], [0, 1.137, -back - 0.16], [0.09, 1.135, -back - 0.158]], 0.003, 0.003, '#d8dce2', B.spine, { rows: 4, blunt: true })
    b.as(CLOTHING, 0, shade(c, 0.6)); for (const s of [1, -1]) b.lock([[s * 0.085, 1.37, -back - 0.03], [s * 0.1, 1.418 + fit, -0.03], [s * 0.103, 1.408 + fit, 0.035], [s * 0.11, 1.33, front(1.33, 0.112) + fit + 0.007], [s * 0.128, 1.2, front(1.2, 0.128) + fit + 0.006], [s * (ring(1.08)[3] + 0.012), 1.08, 0.02], [s * 0.12, 1.02, -back - 0.02]], 0.019, 0.017, shade(c, 0.72), torsoW, { flat: 0.24, rows: 24, seg: 7, blunt: true, out: (p) => new THREE.Vector3(p.x * 0.4, p.y > 1.38 ? 0.3 : 0, p.z) })
  } else if (prop === 'deliverybag') {
    const z = -ring(1.2)[4] - fit - 0.17; b.as(MATT).add(new THREE.BoxGeometry(0.4, 0.42, 0.32), '#12997a', B.spine, new THREE.Matrix4().makeTranslation(0, 1.2, z)); b.as(SHINY).add(new THREE.BoxGeometry(0.404, 0.05, 0.324), '#e9fff7', B.spine, new THREE.Matrix4().makeTranslation(0, 1.3, z))
    b.as(CLOTHING); for (const s of [1, -1]) b.lock([[s * 0.09, 1.38, z + 0.15], [s * 0.1, 1.418 + fit, -0.03], [s * 0.103, 1.408 + fit, 0.035], [s * 0.11, 1.33, front(1.33, 0.114) + fit + 0.008], [s * 0.13, 1.18, front(1.18, 0.13) + fit + 0.007], [s * (ring(1.06)[3] + 0.012), 1.06, 0]], 0.02, 0.018, '#0d5c49', torsoW, { flat: 0.24, rows: 22, seg: 7, blunt: true, out: (p) => new THREE.Vector3(p.x * 0.4, p.y > 1.38 ? 0.3 : 0, p.z) })
  } else if (prop === 'tote' || prop === 'sling') {
    const c = look.wear?.bag ?? (prop === 'tote' ? '#efe6d2' : '#2d3340'), side = prop === 'tote', x = side ? 0.225 + arms : -(ring(0.95)[3] + 0.045)
    if (side) { b.as(CLOTHING, 0, shade(c, 0.8)).loft([[0.84, x + 0.045, -0.02, 0.022, 0.13, 3.4], [0.86, x + 0.05, -0.02, 0.03, 0.15, 3.6], [1.14, x + 0.05, -0.02, 0.022, 0.16, 3.6]], c, B.bag, 24, 3); const sx = 0.152 + arms, sy = 1.424 + fit; for (const o of [0.03, 0.068]) { const e = (o - 0.05) * 0.5; b.lock([[x + o, 1.1, 0.075], [x + o - 0.008, 1.22, 0.072], [sx + 0.062 + e, 1.345, 0.058], [sx + 0.03 + e, sy - 0.018, 0.034], [sx + e, sy, -0.004], [sx + 0.03 + e, sy - 0.018, -0.044], [sx + 0.062 + e, 1.345, -0.07], [x + o - 0.008, 1.22, -0.088], [x + o, 1.1, -0.095]], 0.011, 0.011, shade(c, 0.85), B.bag, { flat: 0.35, rows: 40, blunt: true, out: (p) => new THREE.Vector3(p.x > sx + 0.05 ? 1 : 0.3, p.y > 1.38 ? 1 : 0.1, 0) }) } }
    else { b.as(SHINY).loft([[0.86, x, 0.02, 0.028, 0.07, 3], [0.875, x, 0.02, 0.036, 0.085, 3.4], [0.99, x, 0.02, 0.036, 0.085, 3.4], [1.005, x, 0.02, 0.026, 0.07, 3]], c, torsoW, 22, 2); b.as(CLOTHING).lock([[x + 0.02, 1.0, 0.06], [-0.07, 1.1, front(1.1, 0.07) + fit + 0.007], [0.03, 1.26, front(1.26, 0.03) + fit + 0.008], [0.096, 1.38, front(1.38, 0.096) + fit + 0.006], [0.1, 1.416 + fit, -0.005], [0.07, 1.36, -0.1], [-0.04, 1.15, -ring(1.15)[4] - fit - 0.006], [x + 0.02, 1.0, -0.03]], 0.012, 0.012, shade(c, 0.8), torsoW, { flat: 0.24, rows: 34, blunt: true, out: (p) => new THREE.Vector3(p.x * 0.3, p.y > 1.4 ? 0.3 : 0, p.z) }) }
  } else {
    // In the bind pose the hand points down; raised, it points forward. Turn raised props to match.
    const toBind = LOW.has(prop) ? new THREE.Matrix4() : new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1)
    toBind.setPosition(-0.228 - arms, 0.785, 0.02)
    for (const [k, sx, sy, sz, x, y, z, c, rx = 0, rz = 0] of P[prop] ?? [])
      b.as(SHINY).add(geo[k](), c, B.foreR, toBind.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz))))
  }
  return b.build()
}
interface Traits { kid: boolean; fem: boolean; age: number; skin: string; deep: string; hairColor: string; girth: number; top: string }

/** Sculpts the head: one smooth surface for skull, sockets, nose, cheeks and chin, then lids, lips, hair and hats on top of it. */
function head(b: Body, look: Look, o: Outfit, T: Traits, r: () => number) {
  const { kid, fem, age, skin, deep, hairColor, girth } = T, F = look.face ?? {}, own = !!look.wear
  const jaw = F.jaw ?? (fem ? 0.93 : 1.06) + (kid ? -0.02 : (r() - 0.5) * 0.14), nose = F.nose ?? (kid ? 0.72 : fem ? 0.88 : 1) * (0.88 + r() * 0.3), big = F.eyes ?? (kid ? 1.12 : fem ? 1.05 : 0.98) * (0.96 + r() * 0.08), heavy = F.brow ?? (fem || kid ? 0.7 : 1.05) * (0.85 + r() * 0.35)
  const g2 = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)
  const wide = (y: number) => 1 + (jaw - 1) * smooth(1.61, 1.53, y) + 0.05 * smooth(1.63, 1.7, y), push = (y: number) => 0.024 * smooth(1.61, 1.5, y)
  /** How far the face sticks out at (x, y) beyond a plain egg. */
  const dent = (x: number, y: number) => {
    const ax = Math.abs(x), t = step(1.648, 1.591, y), ridge = lerp(0.0035, 0.0235, t ** 1.25) * nose * smooth(1.574, 1.589, y) * step(1.665, 1.64, y)
    return ridge * Math.exp(-((x / lerp(0.0075, 0.0125, t)) ** 2)) + 0.0075 * nose * g2(ax, y, 0.0132, 1.5868, 0.0062, 0.0068)
      - 0.0175 * g2(ax, y, EYE.x, EYE.y - 0.0005, 0.0225, 0.0165) + 0.003 * g2(ax, y, 0.032, 1.658, 0.026, 0.009) + 0.0045 * g2(ax, y, 0.052, 1.589, 0.02, 0.019)
      + 0.009 * g2(ax, y, 0, 1.507, 0.02, 0.015) - 0.003 * g2(ax, y, 0, 1.531, 0.02, 0.007) + 0.0045 * g2(ax, y, 0, 1.551, 0.026, 0.013) - (age > 60 && !own ? 0.003 * g2(ax, y, 0.034, 1.565, 0.006, 0.014) : 0)
  }
  /** Front surface of the face at (x, y). */
  const surf = (x: number, y: number) => H.z * Math.sqrt(Math.max(0, 1 - (x / (H.x * wide(y))) ** 2 - ((y - H.y) / H.h) ** 2)) + push(y) + dent(x, y)
  const COLS = fewer(kid ? 52 : 60, 16), ROWS = fewer(kid ? 44 : 50, 12), dirs: V3[] = []
  for (let i = 0; i <= ROWS; i++) { const u = (i / ROWS) * 2 - 1, e = (Math.PI / 2) * (0.52 * u + 0.48 * u ** 3); for (let j = 0; j <= COLS; j++) { const v = (j / COLS) * 2 - 1, a = Math.PI * (0.42 * v + 0.58 * v ** 3); dirs.push([Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]) } }
  const skull = dirs.map(([x, y, z]): V3 => { const Y = H.y + y * H.h, X = x * H.x * wide(Y), f = smooth(0, 0.35, z); return [X, Y, z * H.z + (push(Y) + dent(X, Y)) * f] })
  const quads = (keep?: (k: number) => boolean) => { const out: number[] = []; for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const a = i * (COLS + 1) + j, c = a + COLS + 1; for (const t of [[a, a + 1, c], [a + 1, c + 1, c]]) if (!keep || t.some(keep)) out.push(...t) } return out }
  /** A layer lying over the skull. `lift` gives its height above the skin; below zero it is hidden, which makes clean edges. */
  const shell = (lift: (x: number, y: number, z: number, a: number) => number, paint: Paint, skinTo: Skin = B.head) => {
    const up = skull.map(([x, y, z]) => lift(x, y, z, Math.atan2(x, z + 0.004))), pos: number[] = []
    skull.forEach((p, i) => { const [dx, dy, dz] = dirs[i], n = Math.hypot(dx / H.x, dy / H.h, dz / H.z), l = Math.max(-0.005, up[i]); pos.push(p[0] + (dx / H.x / n) * l, p[1] + (dy / H.h / n) * l, p[2] + (dz / H.z / n) * l) })
    b.mesh(pos, quads((k) => up[k] > -0.0035), paint, skinTo)
  }

  // ---- face ----
  const beard = F.beard ?? (own || fem || kid || age < 22 || look.outfit === 'santa' ? 'none' : look.hair === 'turban' ? 'full' : r() < 0.2 ? 'moustache' : r() < 0.16 ? 'goatee' : r() < 0.1 ? 'full' : r() < 0.25 ? 'stubble' : 'none')
  const jawed = (x: number, y: number, z: number) => { const line = lerp(1.545, 1.6, smooth(0.03, 0.085, Math.abs(x))); return smooth(line + 0.012, line - 0.01, y) * smooth(-0.02, 0.03, z) }
  const blush = mix(skin, '#d1493c', fem || kid ? 0.24 : 0.13), shadow = mix(skin, hairColor, 0.28)
  const jawW: Skin = (_x, y, z) => [B.head, B.jaw, smooth(1.5515, 1.543, y) * smooth(-0.01, 0.06, z)]
  b.as(FLESH).mesh(skull.flat(), quads(), (x, y, z) => {
    let c = skin; if (z < 0.02) return c; const ax = Math.abs(x)
    const ch = Math.max(g2(ax, y, 0.058, 1.59, 0.022, 0.018), 0.7 * g2(ax, y, 0, 1.589, 0.012, 0.01)); if (ch > 0.04) c = mix(c, blush, ch)
    const sh = g2(ax, y, EYE.x, EYE.y + 0.012, 0.021, 0.009) * (fem && !kid ? 0.55 : 0.28); if (sh > 0.04) c = mix(c, deep, sh)
    if (beard !== 'none' && beard !== 'moustache') { const s = jawed(x, y, z) + g2(ax, y, 0, 1.566, 0.026, 0.006); if (s > 0.05) c = mix(c, shadow, Math.min(1, s) * 0.8) }
    return c
  }, jawW)
  for (const s of [1, -1]) {
    if (look.hair !== 'hijab' && o.hat !== 'dino') {
    b.ball(s * 0.1015, 1.612, -0.006, 0.0085, 0.031, 0.019, skin, B.head, 12, [0.12, s * 0.35, s * -0.12])
    b.lock([[s * 0.0985, 1.606, 0.01], [s * 0.1085, 1.634, 0.008], [s * 0.1155, 1.643, -0.012], [s * 0.1155, 1.622, -0.025], [s * 0.1085, 1.594, -0.018], [s * 0.1015, 1.582, -0.002]], 0.0046, 0.0058, skin, B.head, { flat: 0.9, rows: 14, seg: 7, blunt: true })
    }
    b.ball(s * 0.0062, 1.5798, surf(0.0062, 1.582) - 0.004, 0.0042, 0.0026, 0.0052, mix(skin, '#2a0d08', 0.72), B.head, 8)
  }
  // Eyes: a real ball in the socket with lids that close over it
  const er = EYE.r * big, tilt = (own ? 0.08 : 0.03 + r() * 0.12) * (fem ? 1.25 : 1), iris = F.eyeColor ?? (r() < 0.8 ? '#3a2114' : '#5a3a1e')
  const arch = own ? 0.0005 : (r() - 0.35) * 0.0045
  for (const s of [1, -1]) {
    b.as(EYEBALL, 0, iris).ball(s * EYE.x, EYE.y, EYE.z, er, er, er, '#fff', B.head, 26)
    const lid = (bone: number, up: boolean) => {
      const R = er * (up ? 1.105 : 1.075), open = up ? (fem || kid ? 0.66 : 0.6) : 0.58, g = new THREE.SphereGeometry(R, 26, 10, 0, Math.PI * 2, 0, Math.PI / 2 - open); if (!up) g.rotateX(Math.PI)
      const lash = up && !kid ? Math.sin(open) * R + (fem ? 0.0019 : 0.0009) : -1, lc = up ? mix(skin, deep, fem ? 0.45 : 0.25) : mix(skin, deep, 0.12)
      b.as(FLESH).add(g, (_x, y) => (up && y < EYE.y + lash ? '#1a0f0b' : lc), bone, new THREE.Matrix4().makeRotationZ(s * tilt).setPosition(s * EYE.x, EYE.y, EYE.z))
    }
    lid(B.lids, true); lid(B.head, false)
    if (fem) { b.as(MATT); for (const [k, l] of [[0.62, 0.0062], [0.92, 0.0068]]) { const x = EYE.x + Math.sin(k) * er * 1.08, z = EYE.z + Math.cos(k) * er * 1.05, y = EYE.y + er * 0.47 + Math.sin(k) * tilt * er; b.lock([[s * x, y, z], [s * (x + l * 0.4), y + l * 0.35, z + l * 0.6], [s * (x + l * 0.8), y + l * 0.95, z + l * 0.7]], 0.0009, 0.0004, '#140c0a', B.lids, { flat: 1, seg: 4, rows: 3 }) } }
    const bc = look.hair === 'pink' ? '#8a4a62' : new THREE.Color(hairColor).getHSL({ h: 0, s: 0, l: 0 }).l > 0.7 ? '#b9b5ad' : shade(hairColor, 0.9), by = 1.6655, on = (x: number, y: number): V3 => [s * x, y, surf(x, y) + 0.0012]
    b.as(HAIR).lock([on(0.0145, by - 0.001 + arch), on(0.027, by + 0.0025), on(0.041, by + 0.004), on(0.057, by - 0.0025)], 0.0056 * heavy, 0.0032 * heavy, bc, B.brows, { flat: 0.34, rows: 9, seg: 6, out: (p) => new THREE.Vector3(p.x * 0.5, 0.1, 0.1) })
  }
  // Mouth: teeth and dark inside sit behind the lips and show when the jaw drops
  const lipC = F.lips || mix(skin, fem && !kid ? '#b5303a' : '#9c4a40', fem && !kid ? 0.62 : 0.36), lz = surf(0, 1.55), corner = 0.0285 + (jaw - 1) * 0.02, lift = own ? 0.0075 : 0.0055 + r() * 0.004
  b.as(MATT).ball(0, 1.5475, lz - 0.0035, corner * 0.8, 0.0125, 0.005, '#3a0d10', B.mouth, 14)
  b.ball(0, 1.5512, lz - 0.0055, corner * 0.66, 0.0036, 0.0038, '#f7f2ea', B.head, 12)
  const lipR = (k: number) => (t: number) => k * Math.sin(Math.PI * clamp(t, 0.02, 0.98)) ** 0.62, along = (x: number, y: number, d: number): V3 => [x, y, surf(x, y) + d - 0.0015]
  b.as(SHINY).lock([along(-corner, 1.5505 + lift, 0), along(-corner * 0.5, 1.5535, 0.001), along(0, 1.5533, 0.0018), along(corner * 0.5, 1.5535, 0.001), along(corner, 1.5505 + lift, 0)], 1, 1, lipC, B.head, { r: lipR(fem ? 0.0043 : 0.0034), flat: 0.85, rows: 14, seg: 8, out: () => new THREE.Vector3(0, 0, 1) })
  b.lock([along(-corner, 1.5503 + lift, -0.0005), along(-corner * 0.5, 1.5478, 0.0008), along(0, 1.5465, 0.0014), along(corner * 0.5, 1.5478, 0.0008), along(corner, 1.5503 + lift, -0.0005)], 1, 1, mix(lipC, skin, 0.14), (x) => [B.head, B.jaw, 1 - (Math.abs(x) / corner) ** 3], { r: lipR(fem ? 0.0052 : 0.0042), flat: 0.9, rows: 14, seg: 8, out: () => new THREE.Vector3(0, 0, 1) })
  if (F.freckles) { b.as(FLESH); for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 0.13, y = 1.596 + (r() - 0.5) * 0.026; b.ball(x, y, surf(x, y), 0.0011 + r() * 0.0007, 0.0012, 0.0006, mix(skin, '#7a3a1c', 0.6), B.head, 5) } }

  // ---- facial hair ----
  const hid = o.hat, tash = (w: number, h: number, c = hairColor) => { b.as(HAIR); for (const s of [1, -1]) b.lock([along(s * 0.001, 1.564, 0.002), along(s * 0.014, 1.5635, 0.0025), along(s * w, 1.555, 0.0015)], h, h * 0.4, c, B.head, { flat: 0.55, rows: 8, seg: 7, out: () => new THREE.Vector3(0, 0, 1) }) }
  if (beard === 'moustache' || beard === 'goatee' || beard === 'full' || beard === 'long') tash(beard === 'moustache' ? 0.032 : 0.028, 0.0055)
  if (beard === 'goatee') b.as(HAIR).lock([along(0, 1.533, 0.001), along(0, 1.518, 0.004), [0, 1.496, surf(0, 1.5) + 0.004], [0, 1.483, surf(0, 1.5) - 0.002]], 0.0165, 0.013, hairColor, B.jaw, { flat: 0.5, rows: 8, seg: 10, out: () => new THREE.Vector3(0, 0, 1) })
  if (beard === 'full' || beard === 'long') {
    b.as(HAIR); shell((x, y, z, a) => { const hole = Math.hypot(x / 0.033, (y - 1.549) / 0.014) - 1, line = Math.abs(a) < 0.35 ? 1.541 + smooth(0.012, 0.03, Math.abs(x)) * 0.02 : lerp(1.566, 1.63, step(0.35, 1.2, Math.abs(a))); return Math.abs(a) > 1.5 || z < -0.01 ? -0.01 : 0.0115 * Math.min(smooth(-0.004, 0.02, line - y), smooth(-0.05, 0.5, hole)) - 0.0022 }, hairColor, jawW)
    if (beard === 'long') for (let i = 0; i < 13; i++) { const x = (i / 12 - 0.5) * 0.11, z = surf(x, 1.51); b.lock([[x, 1.515, z - 0.004], [x * 0.95, 1.46, z + 0.012], [x * 0.7, 1.385 + Math.abs(x) * 0.5, z + 0.028]], 0.015, 0.008, hairColor, B.jaw, { flat: 0.6, rows: 7, out: () => new THREE.Vector3(x * 4, 0, 1) }) }
  }
  if (look.outfit === 'santa') { b.as(HAIR); shell((x, y, z, a) => { const hole = Math.hypot(x / 0.034, (y - 1.549) / 0.013) - 1; return Math.abs(a) > 1.55 || z < -0.01 ? -0.01 : 0.03 * Math.min(smooth(-0.004, 0.03, lerp(1.56, 1.64, step(0.3, 1.2, Math.abs(a))) - y), smooth(0, 0.6, hole)) - 0.003 }, '#fbfaf6', jawW); tash(0.045, 0.012, '#ffffff'); for (let i = 0; i < 15; i++) { const x = (i / 14 - 0.5) * 0.17; b.lock([[x, 1.525, surf(x * 0.9, 1.52) + 0.012], [x * 1.05, 1.44, 0.135 - Math.abs(x) * 0.3], [x * 0.6, 1.33 + Math.abs(x) * 0.9, 0.165]], 0.021, 0.012, i % 2 ? '#fbfaf6' : '#efece4', B.jaw, { flat: 0.7, rows: 8, out: () => new THREE.Vector3(x * 4, 0, 1) }) } }

  // ---- hair ----
  const h = look.hair, cover = !!hid && !['bow', 'flower', 'headphones', 'veil', 'crown'].includes(hid) || h === 'songkok' || h === 'beanie'
  /** Point over the head: angle round it (0 is the face), height, and distance off the skin. */
  const at = (a: number, y: number, off: number): V3 => { const Y = clamp(y, 1.562, H.y + H.h * 0.995), k = Math.sqrt(Math.max(0.0001, 1 - ((Y - H.y) / H.h) ** 2)), up = Math.max(0, (y - 1.72) / 0.05); return [Math.sin(a) * (H.x * k * 1.04 + off * (1 - up * 0.4)), y + off * Math.min(1, up), Math.cos(a) * (H.z * k + off * (1 - up * 0.4)) - 0.004] }
  const hangs: Skin = (_x, y) => [B.head, B.spine, smooth(1.5, 1.2, y) * 0.85], tone = () => shade(hairColor, 0.86 + r() * 0.34)
  const lineY = (a: number, front = 1.708) => { a = Math.abs(a); const P: [number, number][] = [[0, front], [0.55, front - 0.003], [0.9, 1.672], [1.12, 1.622], [1.42, 1.612], [1.62, 1.632], [1.85, 1.59], [2.4, 1.552], [3.2, 1.545]]; for (let i = 1; i < P.length; i++) if (a <= P[i][0]) return lerp(P[i - 1][1], P[i][1], smooth(P[i - 1][0], P[i][0], a)); return 1.545 }
  const capHair = (top: number, side: number, c: Paint = hairColor, front?: number) => { b.as(HAIR); shell((_x, y, _z, a) => { const m = y - lineY(a, front); return smooth(-0.004, 0.02, m) * lerp(side, top, smooth(1.66, 1.74, y)) - 0.004 * smooth(0.006, -0.006, m) }, c) }
  /** A row of locks from angle a0 to a1. Each path point is [height, distance off the head, sideways drift]. */
  const row = (n: number, a0: number, a1: number, path: (t: number, a: number) => [number, number, number?][], w: number, end = w * 0.45, sk: Skin = B.head, rows = 8) => { b.as(HAIR); for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5, a = lerp(a0, a1, t) + (r() - 0.5) * 0.05; b.lock(path(t, a).map(([y, off, da = 0]) => at(a + da, y, off + (r() - 0.5) * 0.002)), w * (0.88 + r() * 0.24), end, tone(), sk, { rows }) } }
  const sweep = (dir: number, up = 0.016) => row(9, -0.78, 0.78, () => [[1.752, 0.012], [1.747, up + 0.006, dir * 0.12], [1.722, up, dir * 0.3], [1.695, 0.01, dir * 0.42]], 0.021, 0.009)
  const band = (y: number, c: string, z = -0.13, rad = 0.02) => b.as(MATT).add(new THREE.TorusGeometry(rad, 0.0065, 8, 18), c, B.head, new THREE.Matrix4().makeRotationX(0.5).setPosition(0, y, z))
  const long = (n: number, end: number, wave: number, w = 0.021) => row(n, 1.05, 2 * Math.PI - 1.05, (_t, a) => { const back = -Math.cos(a), ph = r() * 6; return [[1.752, 0.008], [1.7, 0.017], [1.62, 0.019 + Math.sin(ph) * wave * 0.3], [1.52, 0.021 + back * 0.004 + Math.sin(ph + 1.6) * wave], [1.42, 0.026 + back * 0.012 + Math.sin(ph + 3.2) * wave, Math.sin(ph) * wave * 3], [lerp(1.42, end, 0.6), 0.03 + back * 0.012 + Math.sin(ph + 4.8) * wave], [end + r() * 0.03, 0.026 + back * 0.006]] }, w, 0.007, hangs, 14)
  const part = (f0 = 0.05) => { for (const s of [1, -1]) row(5, s * f0, s * 0.95, (t) => [[1.762, 0.01], [1.742, 0.016, s * 0.16], [1.7, 0.016, s * 0.36], [1.655 - t * 0.03, 0.013, s * 0.42]], 0.021, 0.01) }
  const bangs = (y: number, n = 11, w = 0.0175) => row(n, -0.82, 0.82, (_t, a) => [[1.763, 0.006], [1.748, 0.017], [1.715, 0.017], [y + Math.abs(a) * 0.012 + r() * 0.007, 0.0105]], w, 0.008)

  if (h === 'hijab') {
    const c = look.wear?.hatColor ?? pick(r, ['#2c6a75', '#a14a6b', '#bd9b66', '#54497d', '#33573f', '#d8cbb0', '#7a2f35', '#3f64a6']); b.as(CLOTHING, 0, shade(c, 0.8))
    shell((x, y, z) => { const m = z > 0.01 ? Math.hypot(x / 0.079, (y - 1.606) / 0.094) - 1 : 1; return smooth(-0.02, 0.2, m) * lerp(0.014, 0.019, smooth(1.6, 1.74, y)) - 0.004 * smooth(0.03, -0.04, m) }, c)
    const j = o.inner ? 0.014 : 0; b.loft([[1.53, 0, 0.002, 0.092, 0.1], [1.485, 0, 0.004, 0.084, 0.092], [1.44, 0, 0.008, 0.1, 0.1], [1.4, 0, 0.012, 0.145 * girth, 0.124 * girth + j], [1.33, 0, 0.018, 0.19 * girth, 0.147 * girth + j], [1.25, 0, 0.022, 0.188 * girth, 0.162 * girth + j], [1.17, 0, 0.024, 0.168 * girth, 0.162 * girth + j]], c, (_x, y) => [B.head, B.spine, smooth(1.54, 1.44, y)], 40, 5, false, ([x, y, z], a) => { const k = step(1.42, 1.18, y); return [x * (1 + Math.sin(a * 9 + 1) * 0.02 * k), y + k * 0.1 * Math.cos(a) ** 2 * (z > 0 ? 1 : 0.7) + (z < 0 ? k * 0.03 : 0), z * (1 + Math.sin(a * 9 + 1) * 0.02 * k)] })
    b.lock([[-0.07, 1.555, 0.07], [-0.02, 1.488, 0.106], [0.05, 1.44, 0.108], [0.11, 1.37, 0.115]], 0.018, 0.026, shade(c, 0.94), B.spine, { flat: 0.3, rows: 12, blunt: true, out: (p) => new THREE.Vector3(p.x, 0.2, p.z) }); b.as(SHINY).ball(0.055, 1.436, 0.119, 0.008, 0.008, 0.005, '#d8b24a', B.spine, 8)
  } else if (h === 'turban') {
    const c = look.wear?.hatColor ?? pick(r, ['#26437a', '#b4342c', '#1d1b22', '#d98a24']); b.as(CLOTHING, 0, shade(c, 0.8)); shell((_x, y, _z, a) => { const m = y - (1.7 - smooth(0.4, 1.7, Math.abs(a)) * 0.055); return smooth(-0.004, 0.02, m) * 0.026 - 0.004 * smooth(0.004, -0.01, m) }, c)
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const y0 = 1.7 + i * 0.013; b.lock([-0.12, 0.35, 0.9, 1.6, 2.3, 3.1].map((a) => at(a * s, Math.min(1.785, y0 + (1 - smooth(-0.1, 1.5, a)) * (0.028 - i * 0.002) - smooth(1, 3, a) * 0.03 + i * 0.002), 0.019 - i * 0.0012)), 0.0185, 0.017, shade(c, i % 2 ? 0.9 : 1.06), B.head, { flat: 0.55, rows: 18, seg: 8, blunt: true }) }
    b.ball(0, 1.772, -0.01, 0.075, 0.03, 0.085, c, B.head, 18)
  } else if (h !== 'bald' && hid !== 'dino') {
    if (cover || h === 'buzz') capHair(cover ? 0.0045 : 0.0035, 0.004, hairColor)
    else if (h === 'balding') { b.as(HAIR); shell((_x, y, _z, a) => { const m = Math.min(y - lineY(a), 1.69 - y + smooth(2, 3, Math.abs(a)) * 0.02, (Math.abs(a) - 0.95) * 0.1); return smooth(-0.004, 0.014, m) * 0.011 - 0.004 * smooth(0.004, -0.006, m) }, hairColor) }
    else if (h === 'fade' || h === 'undercut' || h === 'mohawk') { capHair(h === 'fade' ? 0.015 : 0.006, 0.0022, (_x, y) => mix(mix(skin, hairColor, 0.55), hairColor, smooth(1.65, 1.71, y))) }
    else if (h === 'perm' || h === 'afro') { const n = h === 'afro' ? 230 : 190, R = h === 'afro' ? 0.045 : 0.013; capHair(R, R * 0.7); for (let i = 0; i < n; i++) { const y = 1 - (i / n) * 1.5, a = i * 2.39996, q = Math.sqrt(1 - Math.min(1, y * y)), p = at(a, H.y + y * H.h, R), an = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (q > 0 && p[1] > lineY(an) + 0.004 && p[1] > (h === 'perm' ? 1.56 : 1.6)) { const s = (h === 'afro' ? 0.0185 : 0.0155) * (0.85 + r() * 0.4); b.ball(p[0], p[1], p[2], s, s * 0.8, s, tone(), B.head, 8, [r() * 3, r() * 3, 0]) } } }
    else capHair(h === 'pixie' ? 0.014 : 0.012, h === 'short' || h === 'side' || h === 'spiky' || h === 'pompadour' ? 0.0055 : 0.0085)

    if (!cover) {
      if (h === 'short') { row(12, -0.72, 0.72, () => [[1.76, 0.008], [1.752, 0.02], [1.728, 0.018, 0.08], [1.704, 0.009, 0.14]], 0.0165, 0.007); row(16, 0, 6.28, () => [[1.768, 0.006], [1.752, 0.014, 0.2], [1.72, 0.0115, 0.3]], 0.021, 0.01) }
      if (h === 'side') { sweep(1); row(16, 0.7, 5.6, () => [[1.768, 0.008], [1.75, 0.014, 0.15], [1.71, 0.011, 0.25]], 0.021, 0.01) }
      if (h === 'messy') for (let k = 0; k < 3; k++) row(15, k * 0.2, 6.28 + k * 0.2, () => { const d = (r() - 0.5) * 0.9; return [[1.772 - k * 0.012, 0.006], [1.76 - k * 0.018, 0.022 + r() * 0.012, d * 0.5], [1.725 - k * 0.018, 0.02 + r() * 0.014, d]] }, 0.017, 0.005)
      if (h === 'spiky' || h === 'mohawk') for (let i = 0; i < 46; i++) { const a = i * 2.4, q = Math.sqrt(i / 46) * 0.085, x = h === 'mohawk' ? (r() - 0.5) * 0.03 : Math.cos(a) * q, z = h === 'mohawk' ? 0.095 - i * 0.0042 : Math.sin(a) * q + 0.004, y = H.y + H.h * Math.sqrt(Math.max(0.05, 1 - (x / H.x) ** 2 - (z / H.z) ** 2)), L = h === 'mohawk' ? 0.068 : 0.034 + r() * 0.012; b.as(HAIR).lock([[x, y - 0.006, z], [x * 1.12, y + L * 0.5, z * 1.05 + 0.003], [x * 1.3, y + L, z * 1.1 + 0.012]], 0.0125, 0.003, tone(), B.head, { flat: 0.8, rows: 5 }) }
      if (h === 'pompadour' || h === 'undercut') { for (let k = 0; k < 2; k++) row(11, -0.62 + k * 0.06, 0.62 + k * 0.06, (t) => { const m = 1 - Math.abs(t - 0.5) * 0.9; return [[1.708, 0.006], [1.738, 0.024 * m + 0.006], [1.765, 0.03 * m + 0.006], [1.772, 0.016 * m]] }, 0.018, 0.012); row(9, 2.2, 4.1, () => [[1.772, 0.012], [1.755, 0.018], [1.71, 0.008]], 0.024, 0.012); b.as(HAIR).ball(0, 1.768, -0.012, 0.07, 0.022, 0.08, hairColor, B.head, 16) }
      if (h === 'fade') row(14, -0.75, 0.75, () => [[1.762, 0.012], [1.752, 0.02], [1.73, 0.017, 0.05], [1.708, 0.009, 0.08]], 0.0155, 0.007)
      if (h === 'curtain') { part(0.03); row(18, 0.9, 5.4, (_t, a) => [[1.768, 0.008], [1.74, 0.02], [1.68, 0.021], [Math.abs(a - Math.PI) < 1 ? 1.57 : 1.625, 0.012]], 0.022, 0.01) }
      if (h === 'pixie') { sweep(1, 0.014); row(20, 0.8, 5.5, (_t, a) => [[1.768, 0.008], [1.735, 0.018], [1.67, 0.016], [Math.abs(a - Math.PI) < 1 ? 1.555 : 1.602, 0.007]], 0.021, 0.008) }
      if (h === 'bowl') { row(26, -0.95, 0.95, () => [[1.766, 0.006], [1.745, 0.02], [1.7, 0.02], [1.672, 0.014]], 0.013, 0.01); row(24, 0.95, 5.33, () => [[1.766, 0.008], [1.735, 0.02], [1.68, 0.021], [1.622, 0.013]], 0.021, 0.014) }
      if (h === 'topknot') { row(18, 0, 6.28, () => [[1.72, 0.008], [1.755, 0.012], [1.778, 0.008]], 0.02, 0.014); b.as(HAIR).ball(0, 1.806, -0.02, 0.034, 0.032, 0.034, hairColor, B.head, 14); band(1.782, '#20242e', -0.02, 0.022) }
      if (h === 'bob' || h === 'lob') { const e = h === 'bob' ? 1.548 : 1.47; r() < 0.5 || own ? bangs(1.682) : part(); for (let k = 0; k < 2; k++) row(20 - k * 3, 0.98, 2 * Math.PI - 0.98, () => [[1.764 - k * 0.01, 0.007], [1.72, 0.02 - k * 0.004], [1.64, 0.026 - k * 0.006], [e + 0.045, 0.027 - k * 0.006], [e + r() * 0.012, 0.012]], 0.0225, 0.013, B.head, 10) }
      if (h === 'long') { own || r() < 0.6 ? part() : bangs(1.684); long(26, 1.2, 0.002) }
      if (h === 'wavy') { part(); long(28, 1.22, 0.009, 0.023) }
      if (h === 'pink' || h === 'twintails') { bangs(1.68); row(16, 0.95, 5.33, () => [[1.766, 0.006], [1.735, 0.015], [1.7, 0.009]], 0.022, 0.012); for (const s of [1, -1]) { band(1.712, '#fbfaf6', 0, 0.001); b.as(HAIR); for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283, w = 0.024, c = Math.cos(a) * w, d = Math.sin(a) * w; b.lock([[s * 0.1, 1.715, -0.035], [s * (0.14 + c * 0.5), 1.72 + d * 0.3, -0.04 + d], [s * (0.172 + c), 1.62, -0.04 + d * 1.3], [s * (0.178 + c), 1.46, -0.03 + d * 1.3], [s * (0.185 + c * 0.4), 1.28 + r() * 0.05, -0.02 + d * 0.5]], 0.016, 0.005, tone(), hangs, { rows: 12, out: () => new THREE.Vector3(c, 0, d) }) } b.as(MATT).ball(s * 0.112, 1.717, -0.036, 0.018, 0.022, 0.022, '#e2486f', B.head, 12) } }
      if (h === 'ponytail') { r() < 0.5 ? sweep(1, 0.012) : bangs(1.688); row(22, 0.9, 5.38, () => [[1.716, 0.0075, 0], [1.735, 0.0125, 0]], 0.02, 0.016); band(1.712, own ? '#e2486f' : pick(r, ['#d8503f', '#3f64a6', '#e6a92f']), -0.129); b.as(HAIR); for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283, c = Math.cos(a) * 0.026, d = Math.sin(a) * 0.022; b.lock([[c * 0.3, 1.712, -0.118], [c * 0.8, 1.722 + d * 0.4, -0.165], [c * 1.25, 1.63, -0.19 + d], [c * 1.2, 1.51, -0.182 + d], [c * 0.5, 1.4 + r() * 0.03, -0.17 + d * 0.5]], 0.016, 0.005, tone(), hangs, { rows: 12, out: () => new THREE.Vector3(c, 0, d) }) } }
      if (h === 'bun') { age > 50 ? row(12, -0.8, 0.8, () => [[1.708, 0.005], [1.74, 0.013], [1.766, 0.012]], 0.019, 0.012) : part(); row(22, 0.95, 5.33, () => [[1.64, 0.006], [1.7, 0.011], [1.745, 0.012]], 0.021, 0.015); b.as(HAIR); for (let i = 0; i < 7; i++) { const a = i * 0.9; b.lock([[Math.cos(a) * 0.04, 1.735 + Math.sin(a) * 0.036, -0.13], [Math.cos(a + 0.9) * 0.038, 1.735 + Math.sin(a + 0.9) * 0.034, -0.148], [Math.cos(a + 1.8) * 0.026, 1.735 + Math.sin(a + 1.8) * 0.024, -0.16], [Math.cos(a + 2.6) * 0.008, 1.735 + Math.sin(a + 2.6) * 0.008, -0.165]], 0.017, 0.012, tone(), B.head, { flat: 0.8, rows: 8, out: () => new THREE.Vector3(0, 0, -1) }) } b.ball(0, 1.735, -0.128, 0.046, 0.042, 0.032, hairColor, B.head, 16); band(1.726, pick(r, ['#c9648a', '#b8322c', '#d8b24a']), -0.115, 0.036) }
      if (h === 'braids') { part(0.04); row(16, 1, 5.28, () => [[1.76, 0.007], [1.7, 0.014], [1.6, 0.009]], 0.022, 0.014); for (const s of [1, -1]) { b.as(HAIR); for (let i = 0; i < 12; i++) { const y = 1.585 - i * 0.0235, x = s * (0.108 + smooth(0, 5, i) * 0.02), z = 0.0 + smooth(0, 6, i) * 0.055, k = 1 - i * 0.03; for (const e of [1, -1]) b.ball(x + e * 0.0085, y - (e > 0 ? 0.008 : 0), z, 0.0135 * k, 0.017 * k, 0.014 * k, tone(), hangs, 8, [0, 0, e * 0.6]) } b.as(MATT).ball(s * 0.128, 1.302, 0.055, 0.013, 0.01, 0.013, '#e2563c', hangs, 10); b.as(HAIR).lock([[s * 0.128, 1.305, 0.055], [s * 0.13, 1.262, 0.057]], 0.011, 0.004, hairColor, hangs, { flat: 1, rows: 4 }) } }
    } else if (['long', 'wavy', 'pink'].includes(h)) long(22, 1.24, h === 'wavy' ? 0.008 : 0.002)
    else if (['bob', 'lob', 'bun', 'ponytail', 'braids', 'twintails', 'curtain'].includes(h)) row(18, 1.12, 2 * Math.PI - 1.12, () => [[1.69, 0.004], [1.64, 0.017], [1.585, 0.018], [h === 'ponytail' || h === 'bun' ? 1.56 : 1.545, 0.009]], 0.021, 0.012)
    if (h === 'songkok') { b.as(MATT).loft([[1.692, 0, -0.006, 0.112, 0.128], [1.7, 0, -0.006, 0.1145, 0.1305], [1.785, 0, -0.012, 0.108, 0.124], [1.793, 0, -0.012, 0.101, 0.116]], look.wear?.hatColor ?? '#1a171d', B.head, 34, 2) }
  }
  const knitHat = (c: string) => { b.as(CLOTHING, PAT.knit, shade(c, 0.8)); shell((_x, y, _z, a) => { const m = y - (1.69 - smooth(0.6, 1.8, Math.abs(a)) * 0.05); return smooth(-0.004, 0.012, m) * lerp(0.017, 0.024, smooth(1.72, 1.77, y)) - 0.004 * smooth(0.003, -0.006, m) }, c); b.loft([[1.682, 0, -0.002, 0.121, 0.139], [1.712, 0, -0.004, 0.121, 0.138], [1.72, 0, -0.004, 0.113, 0.129]], shade(c, 0.9), B.head, 34, 2, false, ([x, y, z]) => [x, y - smooth(0.06, -0.1, z) * 0.036, z]) }
  if (h === 'beanie') { knitHat(look.wear?.hatColor ?? '#d8503f'); b.as(HAIR).ball(0, 1.802, -0.012, 0.024, 0.024, 0.024, '#fbfaf5', B.head, 12) }

  // ---- glasses ----
  const gl = F.glasses ?? (look.glasses || (!own && r() < (age > 45 ? 0.38 : 0.16)) ? pick(r, ['round', 'square']) : 'none')
  if (gl !== 'none') {
    const dark = gl === 'shades' || gl === 'aviator', metal = gl === 'aviator' || gl === 'thin', c = metal ? '#c9a45a' : dark ? '#17171b' : own ? '#1d1a1a' : pick(r, ['#1d1a1a', '#4a2a1a', '#20304a']), z = EYE.z + er * 1.1 + 0.0085, w = 0.0265, hh = gl === 'square' || gl === 'shades' ? 0.0195 : gl === 'aviator' ? 0.024 : 0.0245, sq = gl === 'square' || gl === 'shades' ? 4 : 2, tube = metal ? 0.0011 : 0.0024
    for (const s of [1, -1]) {
      const pts = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * 6.2832, c0 = Math.cos(a), s0 = Math.sin(a), e = 2 / sq, x = Math.sign(c0) * Math.abs(c0) ** e * w, y = Math.sign(s0) * Math.abs(s0) ** e * hh - (gl === 'aviator' ? 0.004 : 0); return new THREE.Vector3(s * (EYE.x + 0.001 + x), EYE.y - 0.002 + y, z - (x > 0 ? x * 0.16 : 0)) })
      b.as(SHINY).add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, tube, 6, true), c, B.head)
      if (dark) b.ball(s * (EYE.x + 0.001), EYE.y - 0.002 - (gl === 'aviator' ? 0.004 : 0), z - 0.0015, w * 0.97, hh * 0.97, 0.0035, gl === 'aviator' ? '#2f3a2c' : '#0c0c10', B.head, 22, [0, s * 0.08, 0])
      b.lock([[s * (EYE.x + w), EYE.y + 0.004, z - 0.005], [s * 0.094, EYE.y + 0.005, 0.066], [s * 0.109, EYE.y + 0.006, 0.0], [s * 0.107, EYE.y - 0.012, -0.024]], tube * 1.05, tube, c, B.head, { flat: 1, rows: 10, seg: 6, blunt: true })
    }
    b.lock([[-(EYE.x - w) - 0.0035, EYE.y + 0.004, z], [0, EYE.y + 0.0085, z + 0.0035], [EYE.x - w + 0.0035, EYE.y + 0.004, z]], tube, tube, c, B.head, { flat: 1, rows: 5, seg: 6, blunt: true })
  }

  // ---- hats ----
  if (look.prop === 'headphones' || hid === 'headphones') { const c = o.hatColor ?? '#e2563c'; b.as(SHINY).lock([-1.55, -1.1, -0.5, 0, 0.5, 1.1, 1.55].map((a): V3 => [Math.sin(a) * 0.129, 1.632 + Math.cos(a) * 0.17, -0.006]), 0.011, 0.011, c, B.head, { flat: 0.55, rows: 24, seg: 8, blunt: true }); for (const s of [1, -1]) { b.ball(s * 0.124, 1.615, -0.006, 0.017, 0.036, 0.032, '#24262d', B.head, 16); b.ball(s * 0.137, 1.615, -0.006, 0.01, 0.028, 0.025, c, B.head, 14) } }
  const hc = o.hatColor ?? '#333d4c', crownAt = (y0: number, back: number, t: number, top = t) => shell((_x, y, _z, a) => { const m = y - (y0 - smooth(0.5, 2, Math.abs(a)) * back); return smooth(-0.003, 0.006, m) * lerp(t, top, smooth(1.71, 1.765, y)) - 0.004 * smooth(0.002, -0.004, m) }, hc)
  const brim = (dir: number, len: number) => { b.as(CLOTHING, 0, shade(hc, 0.8)); const pos: number[] = [], idx: number[] = [], N = 20; for (const up of [0.0022, -0.0022]) for (let k = 0; k <= 5; k++) for (let j = 0; j <= N; j++) { const a = lerp(-1.02, 1.02, j / N), t = k / 5, L = len * Math.cos((a / 1.02) * 1.5) ** 0.55; pos.push(Math.sin(a) * (0.112 + t * L * 0.42), 1.7 - t * 0.012 - Math.abs(Math.sin(a)) ** 2 * 0.016 + up, dir * (Math.cos(a) * 0.112 + 0.004 + t * L)) } for (const f of [0, 1]) for (let k = 0; k < 5; k++) for (let j = 0; j < N; j++) { const a = f * 6 * (N + 1) + k * (N + 1) + j, c = a + N + 1; (f === 0) === dir > 0 ? idx.push(a, c, a + 1, a + 1, c, c + 1) : idx.push(a, a + 1, c, a + 1, c + 1, c) } b.mesh(pos, idx, shade(hc, 0.86), B.head) }
  if (hid === 'cap' || hid === 'backcap') { b.as(CLOTHING, 0, shade(hc, 0.8)); crownAt(1.7, 0.03, 0.0125, 0.021); const d = hid === 'cap' ? 1 : -1; brim(d, 0.082); b.as(SHINY).ball(0, 1.791, -0.002, 0.0075, 0.004, 0.0075, shade(hc, 0.8), B.head, 10); if (d > 0) b.ball(0, 1.735, 0.112, 0.016, 0.014, 0.005, o.badge ? '#e0b83c' : '#f6f2e8', B.head, 12, [-0.45, 0, 0]) }
  if (hid === 'beanie') knitHat(hc)
  if (hid === 'bucket') { b.as(CLOTHING, 0, shade(hc, 0.8)); crownAt(1.7, 0.02, 0.0145, 0.022); b.loft([[1.655, 0, 0, 0.165, 0.18], [1.688, 0, -0.002, 0.13, 0.145], [1.708, 0, -0.004, 0.118, 0.133]], shade(hc, 0.94), B.head, 36, 3, false) }
  if (hid === 'helmet') { b.as(SHINY); crownAt(1.695, 0.03, 0.026, 0.034); const work = look.outfit === 'hivis' || look.outfit === 'fire'; if (work) { b.loft([[1.692, 0, 0.012, 0.142, 0.17], [1.699, 0, 0.01, 0.143, 0.172], [1.706, 0, 0.004, 0.128, 0.148]], shade(hc, 0.92), B.head, 34, 1, false); b.lock([at(0, 1.72, 0.036), [0, 1.812, 0.045], [0, 1.814, -0.045], at(Math.PI, 1.72, 0.036)], 0.011, 0.011, shade(hc, 1.12), B.head, { flat: 0.5, rows: 14, blunt: true }) } else { b.lock([[-0.112, 1.7, 0.08], [0, 1.712, 0.148], [0.112, 1.7, 0.08]], 0.014, 0.014, '#20242e', B.head, { flat: 0.4, rows: 12, blunt: true }) } b.as(MATT); for (const s of [1, -1]) b.lock([[s * 0.118, 1.68, 0.01], [s * 0.108, 1.56, 0.035], [s * 0.03, 1.487, 0.07], [0, 1.484, 0.073]], 0.005, 0.005, '#22252c', B.head, { flat: 0.4, rows: 12, blunt: true }) }
  if (hid === 'chef') { b.as(CLOTHING, 0, '#ddd8cc').loft([[1.69, 0, -0.004, 0.115, 0.131], [1.77, 0, -0.006, 0.117, 0.133]], hc, B.head, 34, 2); for (let i = 0; i < 9; i++) b.ball(Math.cos(i * 0.698) * 0.072, 1.822, Math.sin(i * 0.698) * 0.078 - 0.006, 0.062, 0.056, 0.062, hc, B.head, 14); b.ball(0, 1.852, -0.006, 0.07, 0.045, 0.07, hc, B.head, 14) }
  if (hid === 'santa') { b.as(CLOTHING, 0, shade(hc, 0.8)); crownAt(1.7, 0.03, 0.02, 0.034); b.lock([[0, 1.785, -0.01], [0.05, 1.85, -0.03], [0.125, 1.835, -0.05], [0.165, 1.76, -0.055], [0.17, 1.71, -0.052]], 0.075, 0.018, hc, B.head, { flat: 0.9, rows: 14, seg: 14, blunt: true }); b.as(HAIR).ball(0.172, 1.69, -0.052, 0.026, 0.026, 0.026, '#fff', B.head, 12); for (let i = 0; i < 24; i++) { const a = i * 0.2618, p = at(a, 1.7 - smooth(0.5, 2, Math.min(a, 6.283 - a)) * 0.03, 0.021); b.ball(p[0], p[1], p[2], 0.021, 0.021, 0.021, '#fbfaf6', B.head, 8) } }
  if (hid === 'veil') { b.as(CLOTHING, 0, '#fff').loft([[1.765, 0, -0.035, 0.08, 0.075], [1.7, 0, -0.075, 0.13, 0.09], [1.5, 0, -0.135, 0.17, 0.06], [1.2, 0, -0.19, 0.22, 0.05], [0.8, 0, -0.27, 0.27, 0.05], [0.45, 0, -0.34, 0.3, 0.05]], '#ffffff', (_x, y) => [B.head, B.spine, smooth(1.6, 1.35, y)], 40, 5, false, ([x, y, z], a) => { const k = 1 + Math.sin(a * 14) * 0.03 * step(1.7, 1, y); return [x * k, y, z] }); for (let i = 0; i < 9; i++) { const p = at(-1 + i * 0.25, 1.735 - Math.abs(i - 4) * 0.004, 0.018); b.as(MATT).ball(p[0], p[1], p[2], 0.015, 0.014, 0.013, i % 2 ? '#fff' : '#f7c8d4', B.head, 10); b.ball(p[0] * 1.05, p[1], p[2] * 1.08, 0.005, 0.005, 0.005, '#f2d16a', B.head, 6) } }
  if (hid === 'bow') { b.as(SHINY); for (const s of [1, -1]) b.lock([[s * 0.004, 1.79, 0.0], [s * 0.04, 1.825, 0.0], [s * 0.072, 1.8, 0.0], [s * 0.04, 1.775, 0.0], [s * 0.004, 1.788, 0]], 0.014, 0.014, hc, B.head, { flat: 0.6, rows: 14, seg: 8, blunt: true, out: () => new THREE.Vector3(0, 0, 1) }); b.ball(0, 1.79, 0.002, 0.014, 0.015, 0.015, shade(hc, 0.85), B.head, 10) }
  if (hid === 'flower') { const p = at(1.15, 1.69, 0.024); b.as(MATT); for (let i = 0; i < 5; i++) { const a = i * 1.2566; b.ball(p[0] + 0.004, p[1] + Math.cos(a) * 0.018, p[2] + Math.sin(a) * 0.018, 0.006, 0.015, 0.012, hc, B.head, 10, [a, 0, 0]) } b.ball(p[0] + 0.01, p[1], p[2], 0.006, 0.008, 0.008, '#f2c94a', B.head, 8) }
  if (hid === 'crown') { b.as(SHINY).loft([[1.735, 0, -0.004, 0.106, 0.121], [1.765, 0, -0.004, 0.108, 0.123]], '#e0b83c', B.head, 34, 1, false); for (let i = 0; i < 10; i++) { const a = i * 0.6283; b.add(new THREE.ConeGeometry(0.02, 0.05, 6), '#e0b83c', B.head, new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.107, 1.786, Math.sin(a) * 0.122 - 0.004)); b.ball(Math.cos(a) * 0.107, 1.812, Math.sin(a) * 0.122 - 0.004, 0.007, 0.007, 0.007, i % 2 ? '#d8342c' : '#3f7fd0', B.head, 8) } }
  if (hid === 'dino') {
    b.as(CLOTHING, 0, shade(hc, 0.8)); shell((x, y, z) => { const m = z > 0.01 ? Math.hypot(x / 0.082, (y - 1.606) / 0.096) - 1 : 1; return smooth(-0.02, 0.2, m) * lerp(0.02, 0.036, smooth(1.6, 1.74, y)) - 0.004 * smooth(0.03, -0.04, m) }, hc); b.loft([[1.53, 0, 0.0, 0.1, 0.108], [1.46, 0, 0.0, 0.092, 0.098], [1.41, 0, 0, 0.115, 0.105], [1.37, 0, 0, 0.15, 0.118]], hc, (_x, y) => [B.head, B.spine, smooth(1.52, 1.42, y)], 34, 3, false); b.ball(0, 1.765, 0.1, 0.078, 0.034, 0.075, hc, B.head, 18)
    for (const s of [1, -1]) { b.ball(s * 0.055, 1.815, 0.055, 0.026, 0.028, 0.024, '#fff', B.head, 14); b.as(SHINY).ball(s * 0.057, 1.819, 0.075, 0.012, 0.015, 0.008, '#111', B.head, 10); b.ball(s * 0.026, 1.785, 0.166, 0.006, 0.006, 0.005, shade(hc, 0.5), B.head, 8); b.as(CLOTHING, 0, shade(hc, 0.8)) }
    for (let i = 0; i < 6; i++) b.as(MATT).ball(-0.045 + i * 0.018, 1.737, 0.158 - Math.abs(i - 2.5) * 0.007, 0.006, 0.011, 0.005, '#fff', B.head, 6)
    for (let i = 0; i < 8; i++) b.add(new THREE.ConeGeometry(0.034, 0.066, 4), '#f0b429', i < 4 ? B.head : B.spine, new THREE.Matrix4().makeRotationX(i < 4 ? -0.35 - i * 0.42 : -1.5).setPosition(0, i < 4 ? 1.815 - i * i * 0.017 : 1.4 - (i - 4) * 0.11, i < 4 ? -0.05 - Math.sin(i * 0.55) * 0.12 : -0.15))
  }
}

const phoneGeo = new THREE.BoxGeometry(0.066, 0.132, 0.008), phoneMat = new THREE.MeshStandardMaterial({ color: '#1a1c20', emissive: '#7fb8e8', emissiveIntensity: 0.25, roughness: 0.3 })

export type Feeling = '' | 'shock' | 'cry' | 'laugh' | 'angry'
export class Person {
  feeling: Feeling = ''; private mood = { shock: 0, cry: 0, laugh: 0, angry: 0 }
  root = new THREE.Group()
  bones: THREE.Bone[]
  mesh: THREE.SkinnedMesh; private far: THREE.SkinnedMesh | null = null
  height: number
  speed = 0; talking = false; panic = 0; phone = false; /** Off the ground, and how fast upwards. */ air = false; rise = 0; /** 1 while bending to jump. */ crouch = 0; /** 1 while knocked over. */ fall = 0; sit = false; wave = 0; glance = 0; /** Eyes stay open for a photo. */ posing = false
  private t: number; private blend = { walk: 0, run: 0, air: 0, fall: 0, talk: 0, panic: 0, phone: 0 }; private bag = false; private bagX = 0; private bagV = 0; private squat = 0; private squatV = 0; private dropV = 0; private yaw = 0; private bank = 0; private raised: boolean; private old: boolean; private phoneMesh: THREE.Mesh

  constructor(look: Look, age: number, seed: string) {
    const r = rng(seed + 'h'), { arms } = figure(look, age, seed)
    this.t = r() * 10
    const adult = (look.sex === 'f' ? 0.94 : 1) + (r() - 0.5) * 0.1
    this.height = look.tall ?? (age < 18 ? lerp(0.66, adult, clamp((age - 5) / 12, 0, 1)) : adult)
    this.raised = look.prop in P && !LOW.has(look.prop) && P[look.prop].length > 0
    this.old = age > 69; this.bag = look.prop === 'tote'
    this.bones = JOINTS.map(() => new THREE.Bone())
    JOINTS.forEach(([p, x, y, z], i) => {
      if (p < 0) return
      const q = JOINTS[p], out = i === B.armL || i === B.bag ? arms : i === B.armR ? -arms : 0; this.bones[i].position.set(x - q[1] + out, y - q[2], z - q[3]); this.bones[p].add(this.bones[i])
    })
    this.mesh = new THREE.SkinnedMesh(buildGeometry(look, age, seed), material)
    this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true)
    this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.castShadow = true
    this.mesh.scale.setScalar(this.height)
    // Children read as children: a bigger head on a smaller body.
    this.bones[B.head].scale.setScalar(age < 14 ? lerp(1.62, 1.42, clamp((age - 5) / 9, 0, 1)) : SHAPE.head)
    this.phoneMesh = new THREE.Mesh(phoneGeo, phoneMat); this.phoneMesh.position.set(-0.02, -0.33, 0.05); this.phoneMesh.rotation.x = 1.2; this.phoneMesh.visible = false
    this.bones[B.foreR].add(this.phoneMesh)
    this.root.add(this.mesh)
  }
  /** Adds a light copy on the same skeleton for when this person is far away. */
  addFar(look: Look, age: number, seed: string) {
    this.far = new THREE.SkinnedMesh(buildGeometry(look, age, seed, 0.34), material); this.far.scale.copy(this.mesh.scale); this.far.bind(this.mesh.skeleton, new THREE.Matrix4()); this.far.visible = false; this.far.castShadow = true; this.root.add(this.far)
  }
  /** Shows the full or the light body. Three.js still poses the skeleton while the full one is hidden. */
  near(on: boolean, shadow: boolean) { this.mesh.visible = on || !this.far; if (this.far) this.far.visible = !on; this.mesh.castShadow = shadow; if (this.far) this.far.castShadow = shadow }

  update(dt: number) {
    const k = this.blend, e = ease(9, dt), b = this.bones
    k.walk = lerp(k.walk, clamp(this.speed / 1.3, 0, 1), e); k.talk = lerp(k.talk, this.talking ? 1 : 0, e)
    k.panic = lerp(k.panic, this.panic, e); k.phone = lerp(k.phone, this.phone ? 1 : 0, e)
    k.run = lerp(k.run, clamp((this.speed - 2.5) / 3, 0, 1), ease(7, dt)); k.air = lerp(k.air, this.air ? 1 : 0, ease(this.air ? 16 : 22, dt)); k.fall = lerp(k.fall, this.fall, ease(this.fall ? 11 : 5, dt))
    const time = performance.now() / 1000, { run, walk } = k, v = this.speed, amp = Math.min(0.62, 0.2 + v * 0.13) * walk
    // Each step covers ground: a stride when walking, a stride plus time in the air when running.
    const stride = lerp(Math.max(0.35, 1.46 * Math.sin(Math.max(0.2, amp))), 1.1 + v * 0.115, run) * this.height
    if (v > 0.05) this.t += (v * Math.PI * dt) / stride
    const ph = this.t, s = Math.sin(ph), swing = lerp(amp, 0.5 + v * 0.042, run)
    /** Hip and knee for a leg at phase p. Its foot is on the ground while cos p is negative. */
    const leg = (p: number): [number, number] => { const c = Math.cos(p); return [-Math.sin(p) * swing - run * 0.27, lerp(Math.max(0, c) * amp * 1.2 + 0.03 + Math.max(0, -c) * 0.1 * walk, 0.3 + Math.max(0, Math.cos(p + 0.3)) * (0.9 + v * 0.115) + Math.max(0, -c) * 0.18, run)] }
    let [hl, kl] = leg(ph), [hr, kr] = leg(ph + Math.PI)
    // Bend before a jump and again on landing, like a spring.
    if (this.air) this.dropV = Math.min(this.dropV, this.rise); else if (this.dropV < -1) { this.squatV = Math.min(9, -this.dropV * 1.5); this.dropV = 0 }
    this.squatV += ((this.crouch - this.squat) * 190 - this.squatV * 19) * dt; this.squat = clamp(this.squat + this.squatV * dt, 0, 1.1); const q = this.squat * (1 - k.air)
    hl -= q * 0.75; hr -= q * 0.62; kl += q * 1.35; kr += q * 1.2
    if (k.air > 0.01) { // push off, tuck at the top, then reach for the ground
      const tuck = clamp(1 - Math.abs(this.rise) / 3.6, 0, 1), leap = clamp(v / 4, 0, 1), up = clamp(this.rise / 4, 0, 1)
      hl = lerp(hl, lerp(-0.12 - tuck * 0.75, -0.62 - tuck * 0.5, leap), k.air); kl = lerp(kl, lerp(0.15 + tuck * 1.25, 0.45 + tuck * 0.6, leap), k.air)
      hr = lerp(hr, lerp(0.05 - tuck * 0.62, 0.5 - tuck * 0.2, leap), k.air); kr = lerp(kr, lerp(0.2 + tuck * 1.2, 0.35 + up * 0.2 + tuck * 0.7, leap), k.air)
    }
    if (k.fall > 0.01) { hl = lerp(hl, -0.55, k.fall); kl = lerp(kl, 0.75, k.fall); hr = lerp(hr, -0.12, k.fall); kr = lerp(kr, 0.3, k.fall) }
    b[B.legL].rotation.x = hl; b[B.shinL].rotation.x = kl; b[B.legR].rotation.x = hr; b[B.shinR].rotation.x = kr
    // The hips sit exactly as high as the straighter leg allows, so feet neither sink nor float.
    const reach = (h: number, n: number) => { const a = h + n; return 0.336 * Math.cos(h) + 0.395 * Math.cos(a) + Math.max(Math.sin(a) * 0.12, Math.sin(a) * -0.05) }
    const breathe = Math.sin(time * (1.7 + run * 2.6) + this.height * 40) * (0.012 + run * 0.01), flat = 0.9 - SHAPE.drop - 0.012
    b[B.hips].position.y = lerp(0.018 + Math.max(reach(hl, kl), reach(hr, kr)) + run * 0.085 * s * s, flat, Math.max(k.air, k.fall))
    b[B.hips].rotation.set(0, s * lerp(0.09, 0.17, run) * walk, Math.cos(ph) * 0.03 * walk)
    b[B.spine].rotation.set((this.old ? 0.17 : 0.015) + breathe + run * (0.09 + v * 0.011) + q * 0.42 + k.air * 0.08, -s * lerp(0.12, 0.3, run) * walk, -Math.cos(ph) * 0.03 * walk)
    // Lean into turns, as you do when running round a corner.
    const yaw = this.root.rotation.y, rate = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) / Math.max(dt, 0.004); this.yaw = yaw
    this.bank = lerp(this.bank, clamp(-rate * v * 0.012, -0.24, 0.24) * run, ease(6, dt)); this.root.rotation.order = 'YXZ'; this.root.rotation.z = this.bank; this.root.rotation.x = -k.fall * 1.5
    const g1 = Math.sin(time * 5.1 + this.height * 9), g2 = Math.sin(time * 3.7 + 1)
    const arm = lerp(amp * 0.75, 0.52 + v * 0.03, run), bag = this.bag ? 0.4 : 1, elbow = (w: number) => lerp(-0.16 - Math.max(0, w) * 0.25 * walk, -1.42 - w * 0.32, run)
    b[B.armL].rotation.set(s * arm * bag - run * 0.12 - k.talk * (0.35 + g1 * 0.22), 0, 0.035 + run * 0.09 + k.talk * 0.12); b[B.foreL].rotation.x = elbow(-s) - k.talk * (1.05 + g2 * 0.45)
    b[B.armR].rotation.set(-s * arm * (this.raised ? 0.15 : 1) - run * 0.12 - (this.raised ? 0.1 : k.talk * 0.2), 0, -0.035 - run * 0.09)
    b[B.foreR].rotation.x = this.raised ? -1.42 + breathe * 3 : elbow(s) - k.talk * (0.5 + g1 * 0.3)
    if (k.air > 0.01 || q > 0.02) { // arms swing back in the crouch, up on the way up, and out for balance
      const up = clamp(this.rise / 4, -1, 1), x = lerp(0.55 * q, up > 0 ? -1.5 * up - 0.3 : -0.35, k.air), z = k.air * (0.3 - up * 0.32), w = Math.min(1, k.air + q)
      for (const [a, f, d] of [[B.armL, B.foreL, 1], [B.armR, B.foreR, -1]] as const) if (!(this.raised && d < 0)) { b[a].rotation.x = lerp(b[a].rotation.x, x, w); b[a].rotation.z = lerp(b[a].rotation.z, d * z, w); b[f].rotation.x = lerp(b[f].rotation.x, -0.55, w) }
    }
    if (k.fall > 0.01) for (const [a, f, d] of [[B.armL, B.foreL, 1], [B.armR, B.foreR, -1]] as const) { b[a].rotation.x = lerp(b[a].rotation.x, -0.2, k.fall); b[a].rotation.z = lerp(b[a].rotation.z, d * 1.15, k.fall); b[f].rotation.x = lerp(b[f].rotation.x, -0.35, k.fall) }
    if (this.bag) { // hangs straight down whatever the body does, and swings a little with each step
      const down = -b[B.spine].rotation.x + s * 0.1 * walk + run * Math.cos(ph * 2) * 0.1 + k.air * this.rise * 0.035
      this.bagV += ((down - this.bagX) * 95 - this.bagV * 9) * Math.min(dt, 0.03); this.bagX = clamp(this.bagX + this.bagV * Math.min(dt, 0.03), -0.7, 0.7); b[B.bag].rotation.set(this.bagX, 0, 0.02 + run * 0.05 + Math.abs(this.bagX) * 0.1)
    }
    if (k.phone > 0.01) { b[B.armR].rotation.x = lerp(b[B.armR].rotation.x, -0.55, k.phone); b[B.foreR].rotation.x = lerp(b[B.foreR].rotation.x, -1.5, k.phone) }
    this.phoneMesh.visible = k.phone > 0.3
    if (this.wave > 0) { this.wave -= dt; b[B.armL].rotation.set(0, 0, 2.7 + Math.sin(time * 11) * 0.25); b[B.foreL].rotation.x = -0.2 }
    if (k.panic > 0.02) for (const [arm, fore, sg] of [[B.armL, B.foreL, 1], [B.armR, B.foreR, -1]] as const) {
      b[arm].rotation.x = lerp(b[arm].rotation.x, -0.25, k.panic); b[arm].rotation.z = lerp(b[arm].rotation.z, sg * (2.55 + Math.sin(time * 13 + sg) * 0.28), k.panic); b[fore].rotation.x = lerp(b[fore].rotation.x, -0.5, k.panic)
    }
    b[B.head].rotation.set((this.old ? -0.12 : 0) + k.talk * g2 * 0.07 + k.phone * 0.38 - run * 0.12, this.glance + Math.sin(time * 0.55 + this.height * 30) * 0.16 * (1 - k.talk) * (1 - k.phone), k.talk * g1 * 0.04); b[B.head].rotation.x += this.mood.cry * 0.38 - this.mood.laugh * 0.28 + this.mood.angry * 0.05
    // Feelings lean on top of whatever the body is already doing.
    const m = this.mood; for (const f of ['shock', 'cry', 'laugh', 'angry'] as const) m[f] = lerp(m[f], this.feeling === f ? 1 : 0, ease(7, dt))
    const pose = (w: number, arm: number, fore: number, x: number, z: number, bend: number) => { b[arm].rotation.x = lerp(b[arm].rotation.x, x, w); b[arm].rotation.z = lerp(b[arm].rotation.z, z, w); b[fore].rotation.x = lerp(b[fore].rotation.x, bend, w) }
    if (m.shock > 0.02) { pose(m.shock, B.armL, B.foreL, -1.25, 0.3, -2.15); pose(m.shock, B.armR, B.foreR, -1.25, -0.3, -2.15); b[B.spine].rotation.x -= 0.1 * m.shock }
    if (m.cry > 0.02) { pose(m.cry, B.armL, B.foreL, -1.35, 0.12, -2.25); pose(m.cry, B.armR, B.foreR, -1.35, -0.12, -2.25); b[B.spine].rotation.x += m.cry * (0.22 + Math.sin(time * 15) * 0.02) }
    if (m.laugh > 0.02) { pose(m.laugh, B.armL, B.foreL, -0.45, 0.05, -1.75); pose(m.laugh, B.armR, B.foreR, -0.45, -0.05, -1.75); b[B.spine].rotation.x += m.laugh * (-0.14 + Math.sin(time * 12) * 0.06) }
    if (m.angry > 0.02) { pose(m.angry, B.armR, B.foreR, -1.9 + Math.sin(time * 14) * 0.25, -0.2, -0.9); pose(m.angry * (1 - run), B.armL, B.foreL, 0.25, 0.75, -1.45); b[B.spine].rotation.x += 0.1 * m.angry }
    if (this.sit) { b[B.hips].position.y -= 0.4; for (const l of [B.legL, B.legR]) b[l].rotation.x = -1.5; for (const l of [B.shinL, B.shinR]) b[l].rotation.x = 1.45 }
    const open = Math.max(m.shock * 1.2, m.laugh * (0.8 + 0.4 * Math.sin(time * 12)), m.cry * 0.5, m.angry * 0.5 * Math.abs(Math.sin(time * 8)), k.talk * (0.35 + 0.65 * Math.abs(Math.sin(time * 9 + this.height * 5))), k.panic * 1.5)
    b[B.mouth].scale.set(1, Math.max(0.02, open), 1); b[B.jaw].rotation.x = open * 0.115
    const blink = !this.posing && (time * 0.31 + this.height * 7) % 1 > 0.965 ? 1 : 0
    b[B.lids].rotation.x = blink * 0.86 - k.panic * 0.22; b[B.brows].position.y = 0.195 + k.panic * 0.009 + (m.shock + m.cry * 0.6) * 0.008 - m.angry * 0.008 + k.talk * 0.003 * g2
  }

  headWorld(out: THREE.Vector3) { return out.set(0, 2.0 * this.height, 0).add(this.root.position) }
  dispose() { this.mesh.geometry.dispose(); this.far?.geometry.dispose(); this.mesh.skeleton.dispose(); this.root.removeFromParent() }
}
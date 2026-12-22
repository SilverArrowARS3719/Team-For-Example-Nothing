import * as THREE from 'three'
import { lit } from './night.ts'
import { lerp, rng } from './util.ts'

export type Plant = 'rain' | 'street' | 'palm' | 'pine' | 'bamboo' | 'shrub' | 'bush' | 'grass' | 'flower' | 'far'
export interface Planted { x: number; z: number; s: number; k: Plant; y?: number }
type Cell = 'leaf' | 'frond' | 'grass' | 'bloom'
const CELL: Record<Cell, [number, number, number, number]> = { leaf: [0.004, 0.008, 0.496, 0.992], frond: [0.504, 0.508, 0.998, 0.992], grass: [0.504, 0.004, 0.746, 0.494], bloom: [0.756, 0.04, 0.98, 0.49] }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), tint = new THREE.Color()

/** Leaves, fronds, grass and blossom on one see-through sheet, so every plant shares a material. */
function sheet() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!, r = rng('leaves')
  g.fillStyle = 'rgba(150,170,110,.02)'; g.fillRect(0, 0, 1024, 512)
  const leaf = (x: number, y: number, a: number, l: number, w: number, fill: string) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = fill; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(40,60,20,.22)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore() }
  for (let i = 0; i < 420; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 205, k = i / 420; leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + (r() - 0.5) * 2.4, 32 + r() * 18, 9 + r() * 5, `hsl(${66 + r() * 42} ${22 + r() * 16}% ${lerp(44, 88, k) + r() * 8}%)`) }
  g.strokeStyle = '#a8a878'; g.lineWidth = 6; g.beginPath(); g.moveTo(516, 128); g.lineTo(1010, 128); g.stroke()
  for (let i = 0; i < 62; i++) for (const s of [1, -1]) { const k = i / 62, l = 116 * Math.sin(Math.PI * (0.1 + 0.86 * k)) ** 0.55; leaf(520 + k * 470, 128, s * lerp(1.15, 0.5, k), l, 6.5, `hsl(${76 + r() * 24} ${24 + r() * 12}% ${62 + r() * 28}%)`) }
  for (let i = 0; i < 34; i++) { const x = 534 + r() * 210, h = 110 + r() * 130, b = (r() - 0.5) * 60; g.fillStyle = `hsl(${68 + r() * 28} ${26 + r() * 16}% ${56 + r() * 36}%)`; g.beginPath(); g.moveTo(x - 5, 512); g.quadraticCurveTo(x - 3, 512 - h * 0.6, Math.min(764, Math.max(516, x + b)), 512 - h); g.quadraticCurveTo(x + 5, 512 - h * 0.6, x + 5, 512); g.fill() }
  for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 84, x = 892 + Math.cos(a) * d, y = 380 + Math.sin(a) * d; if (i < 46) leaf(x, y, a, 26, 8, `hsl(90 30% ${40 + r() * 20}%)`); else for (let p = 0; p < 5; p++) { g.fillStyle = `hsl(0 0% ${84 + r() * 16}%)`; g.beginPath(); g.arc(x + Math.cos(p * 1.257) * 6, y + Math.sin(p * 1.257) * 6, 5.5, 0, 7); g.fill() } }
  g.fillStyle = '#fff'; g.fillRect(1006, 494, 18, 18)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}

class Leafy {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; r: () => number
  constructor(seed: string) { this.r = rng(seed) }
  /** One leaf cluster. `n` is the way it catches light, which follows the whole crown and not the card, so crowns look soft. */
  card(c: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, n: THREE.Vector3, color: string, cell: Cell = 'leaf', low = color) {
    const [u0, v0, u1, v1] = CELL[cell], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    for (const i of [0, 1, 2, 0, 2, 3]) { const [a, b] = q[i]; this.pos.push(c.x + u.x * a + v.x * b, c.y + u.y * a + v.y * b, c.z + u.z * a + v.z * b); this.nor.push(n.x, n.y, n.z); this.uv.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1); tint.set(b < 0 ? low : color); this.col.push(tint.r, tint.g, tint.b) }
  }
  puff(x: number, y: number, z: number, s: number, n: THREE.Vector3, face: THREE.Vector3, color: string, cell: Cell = 'leaf') {
    const f = face.clone().add(V(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).multiplyScalar(0.9)).normalize(), u = V(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).cross(f).normalize(), v = f.clone().cross(u)
    this.card(V(x, y, z), u.multiplyScalar(s / 2), v.multiplyScalar(s / 2), n, color, cell)
  }
  limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: string, seg = 7) {
    const d = b.clone().sub(a).normalize(), u = V(d.z, 0.01, -d.x + 0.01).cross(d).normalize(), v = d.clone().cross(u); tint.set(color)
    for (let i = 0; i < seg; i++) { const P = (k: number, end: number) => { const t = (k / seg) * 6.2832, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); return [(end ? b : a).clone().addScaledVector(n, end ? r1 : r0), n] as const }
      for (const [k, e] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]]) { const [p, n] = P(k, e), s = 0.86 + 0.2 * Math.sin(k * 2.4); this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(0.992, 0.016); this.col.push(tint.r * s, tint.g * s, tint.b * s) } }
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g }
}
const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t))).getHexString()}`, UP = V(0, 1, 0)

const GROW: Record<Plant, () => Leafy> = {
  rain: () => { // Rain tree: short forked trunk, wide flat umbrella
    const L = new Leafy('rain'), r = L.r, bark = '#7c6e60'; L.limb(V(0, 0, 0), V(0.12, 2.3, 0.05), 0.46, 0.33, bark, 9)
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.4, m = V(Math.cos(a) * 1.7, 3.9 + r() * 0.5, Math.sin(a) * 1.7), e = V(Math.cos(a) * 4.3, 5.9 + r() * 0.7, Math.sin(a) * 4.3); L.limb(V(0.12, 2.1, 0.05), m, 0.22, 0.13, bark); L.limb(m, e, 0.13, 0.05, bark, 5); L.limb(m, V(Math.cos(a + 0.5) * 3, 6.3, Math.sin(a + 0.5) * 3), 0.09, 0.04, bark, 5) }
    for (let i = 0; i < 128; i++) { const a = i * 2.4 + r() * 0.5, k = Math.sqrt((i + 0.5) / 128), d = k * 6.1, low = i % 4 === 0, y = (low ? 5.5 : 6.3) + (1 - k * k) * (low ? 0.5 : 1.9) + r() * 0.5, x = Math.cos(a) * d, z = Math.sin(a) * d; L.puff(x, y, z, 2.3 + r() * 1.1, V(x * 0.13, low ? 0.25 : 1, z * 0.13).normalize(), V(x * 0.1, 1, z * 0.1), mix('#3d6328', '#8fb24a', (low ? 0 : 0.35) + (y - 5.8) / 4.5 + r() * 0.2)) }
    return L
  },
  street: () => { // Upright roadside tree
    const L = new Leafy('street'), r = L.r, bark = '#8a7b6a'; L.limb(V(0, 0, 0), V(0, 3, 0), 0.22, 0.15, bark, 8)
    for (let i = 0; i < 5; i++) { const a = i * 1.26; L.limb(V(0, 2.4 + i * 0.25, 0), V(Math.cos(a) * 1.4, 4.7 + i * 0.35, Math.sin(a) * 1.4), 0.1, 0.035, bark, 5) }
    for (let i = 0; i < 84; i++) { const h = (i + 0.5) / 84, a = i * 2.4, w = Math.sin(Math.PI * (0.13 + 0.8 * h)) ** 0.7 * (0.72 + r() * 0.28), x = Math.cos(a) * w * 2.25, z = Math.sin(a) * w * 2.25, y = 3 + h * 4.9; L.puff(x, y, z, 1.5 + r() * 0.7, V(x * 0.4, h * 1.4 - 0.3, z * 0.4).normalize(), V(x, 0.7, z).normalize(), mix('#345a28', '#7ca545', h * 0.75 + r() * 0.3)) }
    return L
  },
  palm: () => {
    const L = new Leafy('palm'), r = L.r; let p = V(0, 0, 0); for (let i = 1; i <= 8; i++) { const q = V(Math.sin(i * 0.22) * 0.35, i * 0.86, 0); L.limb(p, q, 0.2 - i * 0.008, 0.18 - i * 0.008, i % 2 ? '#8d7c66' : '#9a8973', 8); p = q }
    for (let i = 0; i < 20; i++) { const a = i * 2.4, lift = 1.15 - (i / 20) * 1.5, D = V(Math.cos(a), 0, Math.sin(a)), S = V(-Math.sin(a), 0, Math.cos(a)); let at = p.clone(), ang = lift; const N = 5, l = 2.9 / N, [u0, v0, u1, v1] = CELL.frond, c = mix('#4c7a30', '#94b552', 1 - i / 20 + r() * 0.2)
      for (let k = 0; k < N; k++) { const nx = at.clone().addScaledVector(D, Math.cos(ang) * l).add(V(0, Math.sin(ang) * l, 0)), n = V(-D.x * Math.sin(ang), Math.abs(Math.cos(ang)) + 0.4, -D.z * Math.sin(ang)).normalize(); tint.set(c)
        for (const [e, s] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) { const b = (e ? nx : at).clone().addScaledVector(S, s * 0.62).add(V(0, -0.12, 0)); L.pos.push(b.x, b.y, b.z); L.nor.push(n.x, n.y, n.z); L.uv.push(lerp(u0, u1, (k + e) / N), s < 0 ? v0 : v1); L.col.push(tint.r, tint.g, tint.b) } at = nx; ang -= 0.36 } }
    return L
  },
  pine: () => { // Casuarina: tall, feathery, dark
    const L = new Leafy('pine'), r = L.r; L.limb(V(0, 0, 0), V(0.1, 9.4, 0), 0.24, 0.04, '#7a6c5e', 8)
    for (let i = 0; i < 24; i++) { const a = i * 2.4, y = 2.2 + i * 0.27, l = lerp(1.7, 0.5, i / 24); L.limb(V(0, y, 0), V(Math.cos(a) * l, y + 0.9, Math.sin(a) * l), 0.04, 0.015, '#7a6c5e', 4) }
    for (let i = 0; i < 118; i++) { const h = (i + 0.5) / 118, a = i * 2.4, w = lerp(1.9, 0.2, h ** 1.3) * (0.45 + r() * 0.6), x = Math.cos(a) * w, z = Math.sin(a) * w; L.puff(x, 2.3 + h * 8 + r() * 0.5, z, 1.25 - h * 0.45, V(x * 0.4, 0.7, z * 0.4).normalize(), V(x, 0.25, z).normalize(), mix('#38573a', '#7f9f66', h * 0.6 + r() * 0.4)) }
    return L
  },
  bamboo: () => {
    const L = new Leafy('bamboo'), r = L.r
    for (let i = 0; i < 11; i++) { const a = i * 2.4, d = 0.25 + r() * 0.55, b = V(Math.cos(a) * d, 0, Math.sin(a) * d), t = V(Math.cos(a) * (d + 0.9 + r()), 5.4 + r() * 2.2, Math.sin(a) * (d + 0.9 + r())), m = b.clone().lerp(t, 0.6).add(V(-Math.cos(a) * 0.35, 0.5, -Math.sin(a) * 0.35)); L.limb(b, m, 0.055, 0.045, i % 2 ? '#8ea24c' : '#a3b05a', 6); L.limb(m, t, 0.045, 0.015, '#9aac55', 5)
      for (let j = 0; j < 6; j++) { const q = m.clone().lerp(t, j / 5); L.puff(q.x + (r() - 0.5) * 0.7, q.y, q.z + (r() - 0.5) * 0.7, 1.15 + r() * 0.5, V(q.x * 0.2, 0.9, q.z * 0.2).normalize(), V(q.x, 0.4, q.z).normalize(), mix('#5c7f34', '#a9c25d', r())) } }
    return L
  },
  shrub: () => { const L = new Leafy('shrub'), r = L.r; for (let i = 0; i < 15; i++) { const a = i * 2.4, d = Math.sqrt(i / 15) * 0.55, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.62 - d * 0.55 + r() * 0.1; L.puff(x, y, z, 0.62 + r() * 0.25, V(x, 0.9, z).normalize(), V(x, 0.8, z), mix('#3d6a2c', '#86ab48', y + r() * 0.3)) } return L },
  bush: () => { // Bougainvillea and ixora: green below, colour on top
    const L = new Leafy('bush'), r = L.r; for (let i = 0; i < 18; i++) { const a = i * 2.4, d = Math.sqrt(i / 18) * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.7 - d * 0.6 + r() * 0.12, top = i % 3 > 0 && y > 0.35; L.puff(x, y, z, 0.6 + r() * 0.2, V(x, 0.9, z).normalize(), V(x, 0.8, z), top ? '#ffffff' : '#5d8a3a', top ? 'bloom' : 'leaf') } return L
  },
  grass: () => { const L = new Leafy('grass'); for (let i = 0; i < 3; i++) { const a = i * 1.05; L.card(V(0, 0.1, 0), V(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26), V(0, 0.1, 0), UP, '#93b355', 'grass', '#63873a') } return L },
  flower: () => { const L = new Leafy('flower'); for (let i = 0; i < 4; i++) { const a = i * 1.57; L.card(V(Math.cos(a) * 0.12, 0.17, Math.sin(a) * 0.12), V(0.13, 0, 0.02), V(0, 0.05, 0.12), UP, '#ffffff', 'bloom') } L.card(V(0, 0.08, 0), V(0.2, 0, 0), V(0, 0.08, 0), UP, '#8fb055', 'grass', '#6f9147'); return L },
  far: () => { const L = new Leafy('far'), r = L.r; for (let i = 0; i < 16; i++) { const a = i * 2.4, d = Math.sqrt(i / 16) * 5; const x = Math.cos(a) * d, z = Math.sin(a) * d, y = 5.6 - d * 0.35; L.puff(x, y, z, 5.4, V(x * 0.1, 0.9, z * 0.1).normalize(), V(x, 3, z).normalize(), mix('#2f5322', '#62853a', r())) } return L },
}

export const wind = { value: 0 }
let mat: THREE.MeshLambertMaterial | null = null; const grown = new Map<Plant, THREE.BufferGeometry>()
function material() {
  if (mat) return mat
  mat = new THREE.MeshLambertMaterial({ map: sheet(), vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = wind; lit(s)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float sw = position.y * position.y * .0035; transformed.x += sin(uT * 1.4 + instanceMatrix[3].x * .3 + position.z * .5) * min(sw, .16); transformed.z += cos(uT * 1.1 + instanceMatrix[3].z * .3 + position.x * .5) * min(sw, .12);
      #endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  return mat
}
/** Draws a list of plants, in map squares so the ones behind you cost nothing. */
export function plantMeshes(list: Planted[], r: () => number) {
  const groups = new Map<string, Planted[]>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), out: THREE.InstancedMesh[] = [], c = new THREE.Color()
  for (const p of list) { const k = p.k === 'far' ? 'far' : [p.k, Math.floor(p.x / 165), Math.floor(p.z / 165)].join(); const g = groups.get(k); if (g) g.push(p); else groups.set(k, [p]) }
  for (const g of groups.values()) {
    const k = g[0].k; if (!grown.has(k)) grown.set(k, GROW[k]().geometry())
    const m = new THREE.InstancedMesh(grown.get(k)!, material(), g.length), small = ['grass', 'flower', 'far'].includes(k)
    g.forEach((p, i) => {
      m.setMatrixAt(i, M.compose(V(p.x, p.y ?? 0, p.z), Q.setFromAxisAngle(UP, r() * 6.283), V(p.s, p.s * (0.9 + r() * 0.2), p.s)))
      if (k === 'bush' || k === 'flower') c.set(['#ff9db8', '#ffb15c', '#ff7f6b', '#ffe07a', '#f3a6e6'][Math.floor((Math.abs(p.x * 0.07) + Math.abs(p.z * 0.05)) % 5)]); else c.setScalar(0.84 + r() * 0.26)
      m.setColorAt(i, c)
    })
    m.castShadow = !small; m.receiveShadow = k !== 'far'; m.computeBoundingSphere(); out.push(m)
  }
  return out
}

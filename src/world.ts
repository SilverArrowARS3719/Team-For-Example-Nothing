import * as THREE from 'three'
import { LAMPS, lampUniforms, lightMap, lit, onNight, type Lamp } from './night.ts'
import { rng, pick, clamp } from './util.ts'
import { plantMeshes, wind, type Plant, type Planted } from './plants.ts'
import type { TownId } from './brain/contract.ts'

export type Pt = [number, number]
interface Building { poly: Pt[]; kind: string; name?: string; no?: string; h?: number }
interface Road { line: Pt[]; w: number; kind: string; name?: string; oneway: boolean }
interface Path { line: Pt[]; covered?: boolean; cross?: boolean; up?: boolean }
export interface TownData {
  name: string; half: number; buildings: Building[]; roads: Road[]; paths: Path[]; rail: Pt[][]
  water: { poly: Pt[]; name?: string; holes: Pt[][] }[]; parks: { poly: Pt[]; name?: string }[]; busStops: { at: Pt; name?: string }[]
}
export interface Spot { name: string; x: number; z: number; r: number }

// ---- 2D helpers --------------------------------------------------------
export const inside = (p: Pt, ring: Pt[]) => {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j]
    if (az > p[1] !== bz > p[1] && p[0] < ((bx - ax) * (p[1] - az)) / (bz - az) + ax) c = !c
  }
  return c
}
const area = (r: Pt[]) => r.reduce((s, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * z }, 0) / 2
export const centre = (r: Pt[]): Pt => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1] } return [x / r.length, z / r.length] }
export const len = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])
const longest = (r: Pt[]) => r.map((p, i) => ({ a: p, b: r[(i + 1) % r.length], l: len(p, r[(i + 1) % r.length]) })).sort((a, b) => b.l - a.l)
/** Bounding box turned to match the longest wall. */
export function frame(ring: Pt[]) {
  const e = longest(ring)[0], ang = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]), c = Math.cos(ang), s = Math.sin(ang)
  const us = ring.map(([x, z]) => x * c + z * s), vs = ring.map(([x, z]) => -x * s + z * c)
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs)
  return { ang, u0, u1, v0, v1, at: (u: number, v: number): Pt => [u * c - v * s, u * s + v * c] }
}

// ---- textures ----------------------------------------------------------
function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
// Walls repeat every 12 m across and 3 m up; floors every 4 m.
const stain = (c: CanvasRenderingContext2D, r: () => number, n: number, y = 0, h = 256) => { for (let i = 0; i < n; i++) { const x = r() * 1024, l = h * (0.3 + r() * 0.7), g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(70,66,58,.13)'); g.addColorStop(1, 'rgba(70,66,58,0)'); c.fillStyle = g; c.fillRect(x, y, 2 + r() * 9, l) } }
/** Glass is kept slightly see-through in the picture. Walls ignore that by day; at night it marks where light shines out. */
const hole = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => { c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x, y, w, h); c.globalCompositeOperation = 'source-over' }
const pane = (c: CanvasRenderingContext2D, r: () => number, x: number, y: number, w: number, h: number, n: number) => {
  c.fillStyle = '#6d7073'; c.fillRect(x - 5, y - 5, w + 10, h + 10); const pw = w / n
  for (let i = 0; i < n; i++) { const g = c.createLinearGradient(0, y, pw * 0.4, y + h), dark = r() < 0.5; g.addColorStop(0, dark ? '#5d7685' : '#8fb0c0'); g.addColorStop(0.45, dark ? '#33444f' : '#58727f'); g.addColorStop(1, '#222d35'); c.save(); c.translate(x + i * pw, 0); c.fillStyle = g; c.fillRect(0, y, pw, h); if (r() < 0.36) { c.fillStyle = pick(r, ['rgba(236,226,203,.8)', 'rgba(206,176,150,.7)', 'rgba(170,190,186,.65)', 'rgba(222,214,224,.7)']); c.fillRect(0, y, pw * (0.4 + r() * 0.6), h) } c.fillStyle = '#d8dad8'; c.fillRect(0, y, 4, h); c.restore() }
  c.fillStyle = '#d8dad8'; c.fillRect(x + w - 4, y, 4, h); c.fillRect(x, y, w, 4); c.fillRect(x, y + h - 4, w, 4); hole(c, x + 4, y + 4, w - 8, h - 8)
}
const facades = {
  hdb: () => canvasTexture(1024, 256, (c) => {
    const r = rng('hdb'); c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 256); stain(c, r, 40)
    for (let i = 0; i < 4; i++) {
      const x = i * 256, wide = i % 2 === 0; pane(c, r, x + (wide ? 30 : 58), 62, wide ? 196 : 122, wide ? 112 : 104, wide ? 4 : 2)
      c.fillStyle = 'rgba(60,58,54,.28)'; c.fillRect(x + (wide ? 22 : 50), 180, wide ? 212 : 138, 5); c.fillStyle = '#eceae5'; c.fillRect(x + (wide ? 22 : 50), 172, wide ? 212 : 138, 8)
      if (!wide) { c.fillStyle = '#dcdcd8'; c.fillRect(x + 194, 112, 46, 50); c.fillStyle = '#73757a'; c.beginPath(); c.arc(x + 217, 137, 17, 0, 7); c.fill(); c.fillStyle = '#9b9ea2'; c.beginPath(); c.arc(x + 217, 137, 6, 0, 7); c.fill(); c.fillStyle = '#b3b0a8'; c.fillRect(x + 190, 162, 54, 5) }
    }
    c.fillStyle = 'rgba(70,66,60,.2)'; c.fillRect(0, 250, 1024, 6); c.fillStyle = 'rgba(70,66,60,.1)'; c.fillRect(0, 0, 1024, 4)
  }),
  corridor: () => canvasTexture(1024, 256, (c) => { // the wall behind an open corridor, already in shade
    const r = rng('corridor'); c.fillStyle = '#c9c6bd'; c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 2; i++) {
      const x = i * 512, door = pick(r, ['#7a4a30', '#8c5a38', '#5c3d2c'])
      c.fillStyle = '#4b4a48'; c.fillRect(x + 40, 48, 100, 208); c.fillStyle = door; c.fillRect(x + 47, 55, 86, 201); c.strokeStyle = 'rgba(225,225,220,.75)'; c.lineWidth = 3; for (let k = 0; k <= 7; k++) { c.beginPath(); c.moveTo(x + 47 + k * 12.3, 55); c.lineTo(x + 47 + k * 12.3, 256); c.stroke() } c.strokeRect(x + 47, 130, 86, 3)
      pane(c, r, x + 190, 70, 120, 96, 3); pane(c, r, x + 372, 60, 96, 84, 2); c.fillStyle = '#3f6b3a'; for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(x + 200 + k * 13 + r() * 8, 206 + r() * 16, 9 + r() * 7, 0, 7); c.fill() } c.fillStyle = '#a8563a'; for (let k = 0; k < 4; k++) c.fillRect(x + 202 + k * 28, 220, 18, 22)
      c.fillStyle = '#fdf3d8'; c.fillRect(x + 150, 34, 30, 9)
    }
    const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(28,30,38,.62)'); g.addColorStop(0.45, 'rgba(28,30,38,.34)'); g.addColorStop(1, 'rgba(28,30,38,.42)'); c.fillStyle = g; c.globalCompositeOperation = 'source-atop'; c.fillRect(0, 0, 1024, 256)
  }),
  condo: () => canvasTexture(1024, 256, (c) => {
    const r = rng('condo'); c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 4; i++) { const x = i * 256; pane(c, r, x + 8, 26, 240, 200, 4); if (i % 2 === 0) { c.fillStyle = 'rgba(190,220,232,.5)'; c.fillRect(x + 4, 150, 248, 80); c.fillStyle = '#eef3f4'; c.fillRect(x + 4, 146, 248, 6) } }
    c.fillStyle = 'rgba(40,46,56,.3)'; c.fillRect(0, 14, 1024, 14)
  }),
  office: () => canvasTexture(1024, 256, (c) => {
    const r = rng('office'); c.fillStyle = '#e9eceb'; c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 8; i++) { const g = c.createLinearGradient(i * 128, 0, i * 128 + 70, 200), k = 74 + r() * 26; g.addColorStop(0, `hsl(201 32% ${k}%)`); g.addColorStop(0.5, `hsl(204 28% ${k * 0.6}%)`); g.addColorStop(1, `hsl(202 26% ${k * 0.78}%)`); c.fillStyle = g; c.fillRect(i * 128 + 6, 0, 120, 190); hole(c, i * 128 + 6, 9, 120, 181) }
    c.fillStyle = 'rgba(50,60,70,.35)'; c.fillRect(0, 0, 1024, 9); c.fillStyle = '#cfd4d3'; c.fillRect(0, 190, 1024, 6)
  }),
  panel: () => canvasTexture(1024, 256, (c) => {
    const r = rng('panel'); c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 256); for (let i = 0; i < 16; i++) { c.fillStyle = `rgba(90,96,104,${r() * 0.07})`; c.fillRect((i % 8) * 128, i < 8 ? 0 : 128, 128, 128) } c.fillStyle = 'rgba(60,62,66,.22)'
    for (let i = 0; i < 8; i++) c.fillRect(i * 128, 0, 3, 256); c.fillRect(0, 0, 1024, 3); c.fillRect(0, 128, 1024, 3); stain(c, r, 12)
  }),
  board: () => canvasTexture(1024, 256, (c) => { // stone-clad boards
    const r = rng('board'); c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 256)
    for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) { c.fillStyle = `rgba(${pick(r, ['120,104,80', '90,86,78', '150,132,104'])},${0.05 + r() * 0.16})`; c.fillRect(x * 128 - (y % 2) * 64, y * 64, 128, 64) } c.fillStyle = 'rgba(60,54,44,.34)'; for (let y = 0; y < 4; y++) { c.fillRect(0, y * 64, 1024, 3); for (let x = 0; x < 9; x++) c.fillRect(x * 128 - (y % 2) * 64, y * 64, 2, 64) }
  }),
  garage: () => canvasTexture(1024, 256, (c) => { const r = rng('garage'); c.fillStyle = '#efece4'; c.fillRect(0, 0, 1024, 256); const g = c.createLinearGradient(0, 40, 0, 150); g.addColorStop(0, '#17191c'); g.addColorStop(1, '#3a3d41'); c.fillStyle = g; c.fillRect(0, 40, 1024, 112); for (let i = 0; i < 90; i++) { c.fillStyle = `hsl(${84 + r() * 24} 34% ${26 + r() * 22}%)`; c.beginPath(); c.arc(r() * 1024, 146 + r() * 26, 7 + r() * 13, 0, 7); c.fill() } c.fillStyle = '#d9d5cb'; for (let i = 0; i < 4; i++) c.fillRect(i * 256, 0, 22, 256); stain(c, r, 20, 150, 100) }),
  seam: () => canvasTexture(1024, 256, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 256); for (let i = 0; i < 24; i++) { const x = i * 42.667; c.fillStyle = 'rgba(20,20,30,.3)'; c.fillRect(x, 0, 5, 256); c.fillStyle = 'rgba(20,20,30,.07)'; c.fillRect(x + 5, 0, 12, 256) } c.fillStyle = 'rgba(20,20,30,.16)'; c.fillRect(0, 0, 1024, 3) }),
  louvre: () => canvasTexture(1024, 256, (c) => { for (let i = 0; i < 12; i++) { const g = c.createLinearGradient(0, i * 21.33, 0, i * 21.33 + 21.33); g.addColorStop(0, '#f4f5f5'); g.addColorStop(0.55, '#c3c7ca'); g.addColorStop(0.6, '#54595e'); g.addColorStop(1, '#3f4448'); c.fillStyle = g; c.fillRect(0, i * 21.33, 1024, 22) } c.fillStyle = '#d9dcdd'; for (let i = 0; i < 4; i++) c.fillRect(i * 256, 0, 8, 256) }),
  tile: () => canvasTexture(512, 512, (c) => { const r = rng('tile'); c.fillStyle = '#b8b2a6'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 64; i++) { const k = 238 + r() * 17; c.fillStyle = `rgb(${k},${k - 1},${k - 4})`; c.fillRect((i % 8) * 64 + 1, Math.floor(i / 8) * 64 + 1, 62, 62) } for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(90,80,64,${r() * 0.13})`; c.fillRect(r() * 512, r() * 512, 2, 2) } }),
}
type Mat = keyof typeof facades | 'plain' | 'light' | 'glass' | 'sign'
let mats: Record<Exclude<Mat, 'sign'>, THREE.Material> | null = null
/** Homes light up at random, a few in cool white; the open corridors stay lit all night. */
const rooms = (hall: boolean) => (s: Parameters<typeof lit>[0]) => {
  lit(s, `float win = clamp((1. - diffuseColor.a) / .6, 0., 1.); vec2 id = floor(vec2(vMapUv.x * 4., vMapUv.y)); float wall = floor(vK * .5 + .25);
    float on = mix(step(.5, hw(id + wall * 7.3)), .5, smoothstep(.35, 1., fwidth(vMapUv.y))); vec3 lampC = mix(vec3(1., .66, .32), vec3(.82, .93, 1.), step(.76, hw(id * 1.7 + wall + 3.)));
    totalEmissiveRadiance += lampC * win * on * (.45 + .55 * hw(id + 9.1)) * uNight; ${hall ? 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .86, .62) * 1.1 * uNight;' : ''}`)
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = dot(normal, position);')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK; float hw(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }')
}
const materials = () => { if (!mats) { mats = make(); for (const k of Object.keys(facades) as (keyof typeof facades)[]) { mats[k].onBeforeCompile = rooms(k === 'corridor'); mats[k].customProgramCacheKey = () => 'rooms' + (k === 'corridor') } mats.plain.onBeforeCompile = (s) => lit(s); const { light } = mats; onNight.push((n) => (light as THREE.MeshBasicMaterial).color.setScalar(1 + n * 1.3)) } return mats }
const make = (): NonNullable<typeof mats> => ({
  ...(Object.fromEntries(Object.entries(facades).map(([k, f]) => [k, new THREE.MeshLambertMaterial({ map: f(), vertexColors: true, side: THREE.DoubleSide })])) as unknown as Record<keyof typeof facades, THREE.Material>),
  plain: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  light: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
})

class Batch {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []
  geometry() {
    const g = new THREE.BufferGeometry()
    for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n))
    return g
  }
}
const tint = new THREE.Color()
const NOISE = `float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
          float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }`

/** Half-metre map of what blocks you, what is overhead and what is underfoot. */
export class Grid {
  n: number; half: number; blocked: Uint8Array; solid: Uint8Array; ceil: Uint8Array; kind: Uint8Array; comp: Uint8Array
  constructor(half: number) { this.half = half; this.n = half * 4; const s = this.n * this.n; this.blocked = new Uint8Array(s); this.solid = new Uint8Array(s); this.ceil = new Uint8Array(s); this.kind = new Uint8Array(s); this.comp = new Uint8Array(s) }
  i(x: number, z: number) { const a = Math.floor((x + this.half) * 2), b = Math.floor((z + this.half) * 2); return a < 1 || b < 1 || a >= this.n - 1 || b >= this.n - 1 ? -1 : b * this.n + a }
  free(x: number, z: number) { const i = this.i(x, z); return i >= 0 && !this.blocked[i] }
  /** Can a body of radius r stand here? */
  fits(x: number, z: number, r = 0.33) { return this.free(x, z) && this.free(x + r, z) && this.free(x - r, z) && this.free(x, z + r) && this.free(x, z - r) }
  roof(x: number, z: number) { const i = this.i(x, z); return i < 0 ? 0 : this.ceil[i] / 10 }
  /** Would a camera at this point be inside something? */
  hits(x: number, y: number, z: number) { const i = this.i(x, z); return i >= 0 && (this.solid[i] / 10 > y || (this.ceil[i] > 0 && y > this.ceil[i] / 10 - 0.12)) }
  reachable(x: number, z: number) { const i = this.i(x, z); return i >= 0 && this.comp[i] === 1 }
  /** Nearest place that can be walked to. */
  snap(x: number, z: number): Pt {
    for (let r = 0; r < 60; r += 0.5) for (let a = 0; a < (r ? 16 : 1); a++) { const p: Pt = [x + Math.cos(a * 0.3927) * r, z + Math.sin(a * 0.3927) * r]; if (this.reachable(...p) && this.fits(...p)) return p }
    return [x, z]
  }
}

/** A way up: a moving slope of length `L` along (c, s) that climbs `H` metres, with a floor at the top if `deck` is set. */
export interface Lift { x: number; z: number; c: number; s: number; L: number; H: number; /** One wide flight, no rail down the middle. */ wide?: boolean; deck?: { D: number; W: number } }

export class Town {
  lifts: Lift[] = []
  group = new THREE.Group(); grid: Grid; spots: Spot[] = []; spawn: { x: number; z: number; face: number } = { x: 0, z: 0, face: 0 }
  gate = { x: 0, z: 0 }; map: HTMLCanvasElement; r: () => number; id: TownId; data: TownData
  updaters: ((t: number, dt: number) => void)[] = []
  /** Areas where the generic trees, lamps and shelters should keep out. */
  keep: { x: number; z: number; r: number; green?: boolean }[] = []
  /** Paved areas that are not on the map. */
  aprons: Pt[][] = []
  /** Potted plants, placed by hand. */
  pots: Planted[] = []
  lights: THREE.Texture | null = null; private lamps: Lamp[] = []
  private batches = new Map<Mat, Batch>(); private ops: ((c: CanvasRenderingContext2D) => void)[] = []
  private atlas = document.createElement('canvas'); private ac: CanvasRenderingContext2D; private written = new Map<string, [number, number]>(); private ax = 0; private ay = 0; private ah = 0

  constructor(id: TownId, data: TownData) {
    this.id = id; this.data = data; this.r = rng(id); this.grid = new Grid(data.half)
    this.atlas.width = this.atlas.height = 2048; this.ac = this.atlas.getContext('2d')!; this.map = document.createElement('canvas')
    for (const b of data.buildings) if (area(b.poly) < 0) b.poly.reverse()
  }

  // -- drawing primitives --
  private batch(m: Mat) { let b = this.batches.get(m); if (!b) this.batches.set(m, (b = new Batch())); return b }
  /** Four corners in order; `n` is the way it should face. */
  quad(m: Mat, p: THREE.Vector3Tuple[], n: THREE.Vector3Tuple, color: string, uv: Pt[] = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const b = this.batch(m), [a, c, d] = p
    const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const flip = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] < 0
    tint.set(color)
    for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      const k = m === 'plain' && p[i][1] < 0.3 && n[1] < 0.5 ? 0.74 : 1 // soft contact shade where walls meet the floor
      b.pos.push(...p[i]); b.nor.push(...n); b.uv.push(...uv[i]); b.col.push(tint.r * k, tint.g * k, tint.b * k)
    }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, ang = 0, m: Mat = 'plain') {
    if (m === 'light') { const l = Math.max(w, d), n = Math.min(12, Math.ceil(l / 5)); for (let i = 0; i < n; i++) { const o = ((i + 0.5) / n - 0.5) * l, [u, v] = w > d ? [o, 0] : [0, o]; this.lamp(x + u * Math.cos(ang) - v * Math.sin(ang), y, z + u * Math.sin(ang) + v * Math.cos(ang), color, 0.55) } }
    const c = Math.cos(ang), s = Math.sin(ang), P = (a: number, b: number, e: number): THREE.Vector3Tuple => [x + (a * w * c - e * d * s) / 2, y + b * h, z + (a * w * s + e * d * c) / 2]
    this.quad(m, [P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1)], [-s, 0, c], color); this.quad(m, [P(-1, 0, -1), P(1, 0, -1), P(1, 1, -1), P(-1, 1, -1)], [s, 0, -c], color)
    this.quad(m, [P(1, 0, -1), P(1, 0, 1), P(1, 1, 1), P(1, 1, -1)], [c, 0, s], color); this.quad(m, [P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1)], [-c, 0, -s], color)
    this.quad(m, [P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], [0, 1, 0], color); if (y > 0.4) this.quad(m, [P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1)], [0, -1, 0], color)
  }
  lamp(x: number, y: number, z: number, color: string, s: number) { if (y < 12) this.lamps.push({ x, y, z, color: new THREE.Color(color), s: y > 7 ? 0.85 : s }) }
  /** Any three.js shape, baked into the town. */
  shape(g: THREE.BufferGeometry, x: number, y: number, z: number, color: string, rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], m: Mat = 'plain') {
    if (m === 'light') this.lamp(x, y, z, color, 0.16)
    const b = this.batch(m), q = g.index ? g.toNonIndexed() : g
    q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(...scale)))
    tint.set(color)
    for (const v of q.attributes.position.array) b.pos.push(v)
    for (const v of q.attributes.normal.array) b.nor.push(v)
    for (const v of q.attributes.uv.array) b.uv.push(v)
    for (let i = 0; i < q.attributes.position.count; i++) b.col.push(tint.r, tint.g, tint.b)
  }
  cyl(x: number, y: number, z: number, r: number, h: number, color: string, r2 = r, seg = 12) { this.shape(new THREE.CylinderGeometry(r2, r, h, seg), x, y + h / 2, z, color) }
  flat(ring: Pt[], y: number, color: string, up = true, m: Mat = 'plain', holes: Pt[][] = []) {
    const b = this.batch(m), V = (p: Pt) => new THREE.Vector2(p[0], p[1]), all = [...ring, ...holes.flat()]
    tint.set(color)
    for (const t of THREE.ShapeUtils.triangulateShape(ring.map(V), holes.map((h) => h.map(V)))) {
      const [a, c, d] = t.map((i) => all[i]), cw = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0
      for (const p of cw === up ? [a, d, c] : [a, c, d]) { b.pos.push(p[0], y, p[1]); b.nor.push(0, up ? 1 : -1, 0); b.uv.push(p[0] / 4, p[1] / 4); b.col.push(tint.r, tint.g, tint.b) }
    }
  }
  /** Vertical wall from a to b, facing outwards for a ring with positive area. */
  wall(m: Mat, a: Pt, b: Pt, y0: number, y1: number, color: string, flip = 1) {
    const l = len(a, b); if (l < 0.05) return
    const n: THREE.Vector3Tuple = [((b[1] - a[1]) / l) * flip, 0, (-(b[0] - a[0]) / l) * flip], u = Math.max(1, Math.round(l / 3)) / 4
    this.quad(m, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], n, color, [[0, 0], [u, 0], [u, (y1 - y0) / 3], [0, (y1 - y0) / 3]])
  }
  prism(ring: Pt[], y0: number, y1: number, m: Mat, color: string | ((i: number, l: number) => string), roof = '#b9b2a4') {
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; this.wall(m, a, b, y0, y1, typeof color === 'string' ? color : color(i, len(a, b))) })
    this.flat(ring, y1, roof)
  }
  /** Board with writing on it, centred at x, y, z and facing `ang` (0 = towards +z). */
  sign(text: string, x: number, y: number, z: number, w: number, h: number, ang: number, bg: string, fg: string, both = false, font = '800') {
    const ph = h > 1.6 ? 128 : 64, pw = Math.min(1024, Math.round((ph * w) / h)), c = this.ac, key = [text, bg, fg, pw, ph].join()
    let at = this.written.get(key)
    if (!at) {
      if (this.ax + pw > 2048) { this.ax = 0; this.ay += this.ah + 2; this.ah = 0 }
      if (this.ay + ph > 2048) return console.warn('sign sheet full:', text)
      c.fillStyle = bg; c.fillRect(this.ax, this.ay, pw, ph); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.font = `${font} ${ph * 0.62}px "Bricolage Grotesque Variable", sans-serif`; c.fillText(text, this.ax + pw / 2, this.ay + ph * 0.54, pw * 0.92)
      this.written.set(key, (at = [this.ax, this.ay])); this.ax += pw + 2; this.ah = Math.max(this.ah, ph)
    }
    const u0 = (at[0] + 1) / 2048, u1 = (at[0] + pw - 1) / 2048, v1 = 1 - (at[1] + 1) / 2048, v0 = 1 - (at[1] + ph - 1) / 2048
    for (const s of both ? [1, -1] : [1]) {
      const dx = (Math.cos(ang) * w * s) / 2, dz = (-Math.sin(ang) * w * s) / 2, n: THREE.Vector3Tuple = [Math.sin(ang) * s, 0, Math.cos(ang) * s], o = 0.03
      this.quad('sign', [[x - dx + n[0] * o, y - h / 2, z - dz + n[2] * o], [x + dx + n[0] * o, y - h / 2, z + dz + n[2] * o], [x + dx + n[0] * o, y + h / 2, z + dz + n[2] * o], [x - dx + n[0] * o, y + h / 2, z - dz + n[2] * o]], n, '#fff', [[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
    }
  }

  // -- collision map --
  private css = (solid: number, roof: number) => `rgb(${Math.min(255, Math.round(solid * 10))},${Math.round(roof * 10)},0)`
  private trace(c: CanvasRenderingContext2D, ring: Pt[], close = true) { c.beginPath(); ring.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); if (close) c.closePath() }
  /** Mark a polygon as solid to a height, or as walkable under a roof. */
  mark(ring: Pt[], solid: number, roof = 0) { this.ops.push((c) => { c.fillStyle = this.css(solid, roof); this.trace(c, ring); c.fill() }) }
  markLine(line: Pt[], w: number, solid: number, roof = 0, close = false) { this.ops.push((c) => { c.strokeStyle = this.css(solid, roof); c.lineWidth = w; c.lineCap = 'butt'; this.trace(c, line, close); c.stroke() }) }
  block(x: number, z: number, w: number, d: number, h: number, ang = 0, roof = 0) {
    const c = Math.cos(ang), s = Math.sin(ang)
    this.mark(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Pt[]).map(([a, b]): Pt => [x + (a * w * c - b * d * s) / 2, z + (a * w * s + b * d * c) / 2]), h, roof)
  }
  /** Solid box: drawn and collidable. */
  solid(x: number, z: number, w: number, h: number, d: number, color: string, ang = 0, roof = 0) { this.box(x, 0, z, w, h, d, color, ang); this.block(x, z, w, d, h, ang, roof) }

  // -- buildings --
  /** A part of a wall that steps forward, from t0 to t1 metres along a to b. */
  private bay(a: Pt, b: Pt, t0: number, t1: number, y0: number, y1: number, depth: number, m: Mat, color: string) {
    const l = len(a, b), d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Pt = [d[1], -d[0]], P = (t: number, o: number): Pt => [a[0] + d[0] * t + n[0] * o, a[1] + d[1] * t + n[1] * o]
    this.wall(m, P(t0, depth), P(t1, depth), y0, y1, color); this.wall('plain', P(t0, 0), P(t0, depth), y0, y1, color); this.wall('plain', P(t1, depth), P(t1, 0), y0, y1, color)
    const ring = [P(t0, 0), P(t1, 0), P(t1, depth), P(t0, depth)]; for (const [y, up] of [[y0, false], [y1, true]] as const) this.quad('plain', ring.map((p) => [p[0], y, p[1]]), [0, up ? 1 : -1, 0], color)
  }
  /** Long box along part of a wall, `off` metres out from it. */
  private ledge(a: Pt, b: Pt, t0: number, t1: number, y: number, h: number, d: number, off: number, color: string) { const l = len(a, b), u = (t0 + t1) / 2, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; this.box(a[0] + dx * u + dz * off, y, a[1] + dz * u - dx * off, t1 - t0, h, d, color, Math.atan2(dz, dx)) }
  hdb(b: Building) {
    const deck = 3.4, h = deck + 3 * Math.round((clamp(b.h ?? 36, 15, 90) - deck) / 3), r = rng(b.no ?? String(b.poly[0][0]))
    const [base, second, accent] = pick(r, { boonlay: [['#f0f1f3', '#cdcfe8', '#6d68aa'], ['#f3f3f1', '#d5d0ea', '#5f78b8'], ['#f1f3f3', '#c6d5e6', '#4f6f9f'], ['#f5f3ee', '#cfcde6', '#7a6cae']], lakeside: [['#f8f4ef', '#f3d3ca', '#cb4a2e'], ['#f6f3ee', '#f0dccb', '#c65a36'], ['#f9f6f1', '#efcabf', '#b8412c']], chinesegarden: [['#f5f4f0', '#e4e4dc', '#a34a3a'], ['#f3f4f2', '#dde6e4', '#5f8a86']] }[this.id])
    this.mark(b.poly, 0, deck); this.flat(b.poly, deck, '#d8d5cd', false); this.flat(b.poly, h + 1, '#b9b6ae')
    const f = frame(b.poly), side = Math.sin(f.ang), front = Math.cos(f.ang), edges = b.poly.map((a, i) => ({ a, b: b.poly[(i + 1) % b.poly.length], l: len(a, b.poly[(i + 1) % b.poly.length]) }))
    for (const [i, e] of edges.entries()) {
      const { a, b: q, l } = e, n: Pt = [(q[1] - a[1]) / l, -(q[0] - a[0]) / l], open = l > 21 && n[0] * -side + n[1] * front > 0
      this.wall(open ? 'corridor' : l > 4 ? 'hdb' : 'panel', a, q, deck, h, l < 5 && i % 3 === 0 ? second : base); this.wall('plain', a, q, h, h + 1, base); this.wall('plain', a, q, h + 1, h + 1.35, accent); this.wall('plain', a, q, deck - 0.5, deck, second)
      if (open) { // common corridor: a slab and a parapet on every floor, with the lift tower in the middle
        for (let y = deck; y < h - 1; y += 3) { this.ledge(a, q, 0, l, y - 0.16, 0.16, 1.3, 0.65, '#d9d7d0'); this.ledge(a, q, 0, l, y, 1.02, 0.1, 1.25, Math.round((y - deck) / 3) % 4 === 3 ? second : base) }
        this.ledge(a, q, 0, l, h - 0.1, 0.2, 1.5, 0.75, '#d9d7d0'); this.bay(a, q, l / 2 - 3, l / 2 + 3, deck, h + 3.4, 2.4, 'panel', second); this.ledge(a, q, l / 2 - 2.7, l / 2 - 2.3, deck, h - deck + 3.4, 0.1, 2.45, accent)
      } else if (l > 9) { // flats side: bays with a painted line beside each
        const k = Math.max(1, Math.round(l / 10)), s = l / k
        for (let j = 0; j < k; j++) { const m = s * (j + 0.5), half = Math.min(3, s * 0.3); this.bay(a, q, m - half, m + half, deck, h + 0.6, 0.75, 'hdb', j % 2 ? second : base); this.ledge(a, q, m + half + 0.12, m + half + 0.5, deck, h - deck + 1.2, 0.14, 0.07, accent) }
      }
    }
    const top = (u: number, v: number, w: number, y: number, d: number, c: string) => { const p = f.at(u, v); if (inside(p, b.poly)) { this.box(p[0], h + 1, p[1], w, y, d, c, f.ang); this.box(p[0], h + 1 + y, p[1], w + 0.5, 0.25, d + 0.5, accent, f.ang) } }
    const um = (f.u0 + f.u1) / 2, vm = (f.v0 + f.v1) / 2; top(um, vm, 7, 3.2, 5, base); if (f.u1 - f.u0 > 40) for (const k of [0.2, 0.8]) top(f.u0 + (f.u1 - f.u0) * k, vm, 5, 2.4, 4, second)
    // Void deck
    const c = centre(b.poly)
    for (let u = f.u0 + 2; u < f.u1; u += 7) for (let v = f.v0 + 2; v < f.v1; v += 6) {
      const p = f.at(u, v); if (!inside(p, b.poly)) continue
      const roll = r()
      if (len(p, c) < 5 || roll < 0.07) { this.solid(p[0], p[1], 5.4, deck, 4.2, '#e6e2d8', f.ang); this.box(p[0], 0.1, p[1], 1.3, 2.2, 4.26, '#8d99a3', f.ang); this.box(p[0] + 2 * Math.cos(f.ang), 1.1, p[1] + 2 * Math.sin(f.ang), 1.1, 1.2, 4.28, '#9aa3a8', f.ang) }
      else { this.solid(p[0], p[1], 0.55, deck, 0.55, second, f.ang); this.box(p[0], 0, p[1], 0.6, 1.1, 0.6, accent, f.ang); if (roll > 0.9) this.table(p[0] + 2.6 * Math.cos(f.ang), p[1] + 2.6 * Math.sin(f.ang), '#c9beb0', deck) }
    }
    const e = longest(b.poly)
    if (b.no) for (const k of [e[0], e[1]]) {
      const l = k.l, n: Pt = [(k.b[1] - k.a[1]) / l, -(k.b[0] - k.a[0]) / l], open = l > 21 && n[0] * -side + n[1] * front > 0, o = open ? 2.5 : 0.8, w = open ? 4.6 : Math.min(l * 0.5, 4.6), y = open ? h + 0.6 : h - 3
      this.sign(b.no, (k.a[0] + k.b[0]) / 2 + n[0] * o , y, (k.a[1] + k.b[1]) / 2 + n[1] * o, w, w * 0.45, Math.atan2(n[0], n[1]), accent, '#ffffff')
    }
    // Laundry poles, on the flats side
    for (const k of e.filter((k) => { const n: Pt = [(k.b[1] - k.a[1]) / k.l, -(k.b[0] - k.a[0]) / k.l]; return k.l > 9 && !(k.l > 21 && n[0] * -side + n[1] * front > 0) }).slice(0, 5)) for (let i = 0; i < 5; i++) {
      const t = 0.1 + r() * 0.8, n: Pt = [(k.b[1] - k.a[1]) / k.l, -(k.b[0] - k.a[0]) / k.l], x = k.a[0] + (k.b[0] - k.a[0]) * t + n[0] * 0.7, z = k.a[1] + (k.b[1] - k.a[1]) * t + n[1] * 0.7, y = 5 + Math.floor(r() * Math.min(9, (h - 8) / 3)) * 3, a = Math.atan2(n[1], n[0])
      this.box(x + n[0] * 1.3, y, z + n[1] * 1.3, 2.6, 0.05, 0.05, '#c9ccd0', a)
      for (let j = 0; j < 4; j++) this.box(x + n[0] * (0.6 + j * 0.55), y - 0.75, z + n[1] * (0.6 + j * 0.55), 0.42, 0.75, 0.03, pick(r, ['#d9584a', '#f6f4ee', '#4f7fc0', '#e8b84a', '#6aa88e', '#c9728f', '#3b4256']), a)
    }
  }
  /** Private flats: white slabs, glass and balconies. */
  condo(ring: Pt[], h: number) {
    h = 3 * Math.round(h / 3); this.prism(ring, 0, h, 'condo', '#ffffff', '#b9bdbd'); this.mark(ring, h)
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = len(a, b); if (l < 5) return; for (let y = 3; y <= h; y += 3) this.ledge(a, b, 0, l, y - 0.12, 0.3, 1.1, 0.4, '#f7f8f8'); if (l > 12) for (let t = l / 6; t < l; t += l / 3) this.ledge(a, b, t - 0.3, t + 0.3, 0, h + 2.4, 1.3, 0.5, '#eef1f2') })
  }
  bike(x: number, z: number, a: number, c: string) {
    const C = Math.cos(a), S = Math.sin(a), rod = (x0: number, y0: number, x1: number, y1: number, col: string, t = 0.022) => { const l = Math.hypot(x1 - x0, y1 - y0); this.shape(new THREE.CylinderGeometry(t, t, l, 5), x + (C * (x0 + x1)) / 2, (y0 + y1) / 2, z + (S * (x0 + x1)) / 2, col, [0, -a, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2]) }
    for (const s of [-0.5, 0.5]) this.shape(new THREE.TorusGeometry(0.31, 0.025, 5, 16), x + C * s, 0.33, z + S * s, '#1d1f22', [0, -a, 0])
    rod(-0.5, 0.33, -0.18, 0.78, c); rod(-0.5, 0.33, -0.05, 0.3, c); rod(-0.05, 0.3, -0.2, 0.86, c); rod(-0.05, 0.3, 0.36, 0.76, c); rod(-0.18, 0.76, 0.36, 0.78, c); rod(0.5, 0.33, 0.33, 0.98, c); this.box(x - C * 0.2, 0.86, z - S * 0.2, 0.26, 0.06, 0.13, '#1d1f22', a); this.box(x + C * 0.33, 0.97, z + S * 0.33, 0.05, 0.04, 0.5, '#33373c', a)
  }
  rock(x: number, z: number, s: number) { const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position, k = this.r() * 9; for (let i = 0; i < p.count; i++) { const q = 1 + 0.22 * Math.sin(p.getX(i) * 4 / s + k) * Math.cos(p.getZ(i) * 3 / s + k); p.setXYZ(i, p.getX(i) * q, p.getY(i) * q * 0.72, p.getZ(i) * q) } g.computeVertexNormals(); this.shape(g, x, s * 0.3, z, pick(this.r, ['#8f8c84', '#a09b90', '#7f7d78']), [0, this.r() * 6, 0]); if (s > 0.45) this.block(x, z, s * 1.4, s * 1.4, s) }
  table(x: number, z: number, color = '#d9d2c4', roof = 0, seat = '#c4553a') {
    this.cyl(x, 0, z, 0.12, 0.72, '#8d8a84'); this.cyl(x, 0.72, z, 0.62, 0.06, color, 0.62, 18); this.block(x, z, 1.1, 1.1, 0.8, 0, roof)
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.78; this.cyl(x + Math.cos(a) * 1.05, 0, z + Math.sin(a) * 1.05, 0.2, 0.46, seat, 0.22, 10) }
  }
  /** A building you can walk into. Returns its doors. */
  hollow(ring: Pt[], o: { h: number; ceil: number; mat: Mat; color: string | ((i: number, l: number) => string); floor: string; doorW?: number; minEdge?: number; every?: number; roof?: string; lights?: boolean; trim?: string }) {
    const doors: { x: number; z: number; nx: number; nz: number }[] = [], dw = o.doorW ?? 7
    this.mark(ring, 0, o.ceil); this.markLine(ring, 0.7, 25, 0, true)
    this.flat(ring, 0.012, o.floor, true, 'tile'); this.flat(ring, o.ceil, '#f4f2ec', false); this.flat(ring, o.h, o.roof ?? '#c4bcae')
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], l = len(a, b), d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Pt = [d[1], -d[0]]
      const at = (t: number): Pt => [a[0] + d[0] * t, a[1] + d[1] * t], color = typeof o.color === 'string' ? o.color : o.color(i, l)
      this.wall(o.mat, a, b, o.ceil, o.h, color)
      const cuts: number[] = []
      if (l >= (o.minEdge ?? 14)) {
        const k = Math.max(1, Math.round(l / (o.every ?? 60)))
        for (let j = 0; j < k; j++) {
          const t = (l * (j + 0.5)) / k, m = at(t), out: Pt = [m[0] + n[0] * 2.5, m[1] + n[1] * 2.5]
          if (this.data.buildings.some((q) => q.kind !== 'residential' && inside(out, q.poly))) continue
          cuts.push(t); doors.push({ x: m[0], z: m[1], nx: n[0], nz: n[1] }); { const e = dw / 2 + 2.5, p = at(t - e), q = at(t + e); this.aprons.push([p, q, [q[0] + n[0] * 8, q[1] + n[1] * 8], [p[0] + n[0] * 8, p[1] + n[1] * 8]]) } this.markLine([at(t - dw / 2), at(t + dw / 2)], 3, 0, o.ceil)
        }
      }
      let from = 0
      for (const t of [...cuts, l + dw / 2]) {
        const to = Math.min(l, t - dw / 2), p = at(from), q = at(to)
        if (to > from) {
          this.wall('glass', p, q, 0.5, o.ceil - 0.6, '#9fc9d6'); this.wall('plain', p, q, 0, 0.5, '#8f8a80'); this.wall('plain', p, q, o.ceil - 0.6, o.ceil, '#ded6c6')
          for (let s = 0; s <= to - from; s += 4) { const c = at(from + s); this.box(c[0], 0, c[1], 0.28, o.ceil, 0.28, '#ece6d8', Math.atan2(d[1], d[0])) }
        }
        if (t <= l) { const p2 = at(t - dw / 2), q2 = at(t + dw / 2); this.wall('plain', p2, q2, 3.6, o.ceil, o.trim ?? '#c9cdce'); this.box((p2[0] + q2[0]) / 2 + n[0], 3.5, (p2[1] + q2[1]) / 2 + n[1], dw + 1, 0.2, 3, '#eceeed', Math.atan2(d[1], d[0])) }
        from = t + dw / 2
      }
    })
    if (o.lights !== false) { const f = frame(ring); for (let u = f.u0 + 4; u < f.u1; u += 8) for (let v = f.v0 + 4; v < f.v1; v += 8) { const p = f.at(u, v); if (inside(p, ring)) this.box(p[0], o.ceil - 0.07, p[1], 2.6, 0.05, 0.5, '#fff6dc', f.ang, 'light') } }
    return doors
  }

  // -- finishing --
  /** Bakes everything into meshes. Call after all buildings and landmarks are in. */
  finish() {
    const { data, grid } = this, H = data.half, n = grid.n
    const raster = (draw: (c: CanvasRenderingContext2D) => void) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = n
      const c = cv.getContext('2d', { willReadFrequently: true })!; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.setTransform(2, 0, 0, 2, H * 2, H * 2); draw(c)
      return c.getImageData(0, 0, n, n).data
    }
    const { wet, stroke } = this
    const K = raster((c) => { wet(c, '#00f', '#000'); for (const p of data.paths) stroke(c, p.line, 3, '#0f0'); for (const q of data.roads) stroke(c, q.line, q.w, '#f00') })
    const lake = raster((c) => wet(c, '#00f', '#000'))

    // Covered walkways, bridges, shelters, viaduct
    const overWater = (x: number, z: number) => { const i = grid.i(x, z); return i >= 0 && lake[i * 4 + 2] > 128 }
    const roofed = (p: Pt) => data.buildings.some((b) => inside(p, b.poly))
    for (const p of data.paths) for (let i = 1; i < p.line.length; i++) {
      const a = p.line[i - 1], b = p.line[i], l = len(a, b), m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = Math.atan2(b[1] - a[1], b[0] - a[0])
      if (l < 0.5) continue
      const nx = -Math.sin(ang), nz = Math.cos(ang)
      if (p.covered && !p.cross && !roofed(m) && !roofed(a) && !roofed(b)) {
        this.box(m[0], 2.98, m[1], l + 0.6, 0.12, 3.5, '#8b9296', ang); this.box(m[0], 2.93, m[1], l + 0.4, 0.05, 3.2, '#d5d8d6', ang, 'light')
        for (const s of [1, -1]) this.box(m[0] + nx * 1.76 * s, 2.92, m[1] + nz * 1.76 * s, l + 0.6, 0.24, 0.07, { boonlay: '#e0a32a', lakeside: '#4a5a58', chinesegarden: '#8c3430' }[this.id], ang)
        for (let t = 1.5; t < l; t += 6) for (const s of [1, -1]) { const x = a[0] + Math.cos(ang) * t + nx * 1.5 * s, z = a[1] + Math.sin(ang) * t + nz * 1.5 * s, i2 = grid.i(x, z); if (i2 < 0 || K[i2 * 4] > 60) continue; this.shape(new THREE.CylinderGeometry(0.07, 0.09, 2.98, 7), x, 1.49, z, '#7b8387', [0, -ang, 0]); this.shape(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 6), x - nx * 0.5 * s, 2.4, z - nz * 0.5 * s, '#7b8387', [0.95 * -s, -ang, 0]) }
      }
      for (let t = 0; t < l; t += 2) { // railings where the path crosses water
        const x = a[0] + Math.cos(ang) * t, z = a[1] + Math.sin(ang) * t
        if (overWater(x, z)) for (const s of [1, -1]) { this.box(x + nx * 1.45 * s, 0, z + nz * 1.45 * s, 0.14, 1.05, 0.14, '#f4f0e6', ang); this.box(x + Math.cos(ang) + nx * 1.45 * s, 0.92, z + Math.sin(ang) + nz * 1.45 * s, 2.05, 0.12, 0.16, '#f4f0e6', ang) }
      }
    }
    for (const s of data.busStops) this.busStop(s.at, s.name ?? 'Bus stop')
    for (const line of data.rail) for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], l = len(a, b), ang = Math.atan2(b[1] - a[1], b[0] - a[0])
      for (let t = 0; t < l; t += 12) {
        const x = a[0] + Math.cos(ang) * (t + 6), z = a[1] + Math.sin(ang) * (t + 6)
        if (Math.max(Math.abs(x), Math.abs(z)) > H + 260) continue
        this.box(x, 7.3, z, 12.05, 0.7, 2.6, '#c9c5ba', ang); this.box(x, 8, z, 12.05, 0.6, 4.6, '#d6d2c7', ang); for (const s of [1, -1]) { this.box(x - Math.sin(ang) * 2.25 * s, 8.6, z + Math.cos(ang) * 2.25 * s, 12.05, 1, 0.18, '#e4e0d5', ang); this.box(x - Math.sin(ang) * 0.72 * s, 8.6, z + Math.cos(ang) * 0.72 * s, 12.05, 0.14, 0.09, '#6d6a66', ang) }
        const g = grid.i(x, z)
        if (Math.round(t / 12) % 2 === 0 && !roofed([x, z]) && (g < 0 || (K[g * 4] < 60 && K[g * 4 + 1] < 60))) { this.cyl(x, 0, z, 0.85, 6.4, '#cbc6ba', 0.85, 16); this.box(x, 6.3, z, 1.9, 1.05, 4.4, '#cbc6ba', ang); this.block(x, z, 1.8, 1.8, 8) }
      }
    }

    // The rest of the island, too far away to visit
    const far = rng(this.id + 'far'), ring: Planted[] = []
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * 6.283 + far() * 0.08, d = H * 1.28 + far() * 290, x = Math.cos(a) * d * 1.08, z = Math.sin(a) * d * 1.08, t = far() * 3.14, w = 26 + far() * 40, D = 11 + far() * 5, h = 3 * Math.round((30 + far() * 45) / 3), C = Math.cos(t), S = Math.sin(t)
      if (data.rail.some((l) => l.some((p, j) => j && len(p, [x, z]) < 60))) continue
      const glass = this.id !== 'boonlay' && i % 3 === 0, q = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Pt[]).map(([u, v]): Pt => [x + (u * w * C - v * D * S) / 2, z + (u * w * S + v * D * C) / 2]), col = glass ? '#fff' : pick(far, ['#eceef1', '#f3eee6', '#f1ddd4', '#dfe4ea'])
      this.prism(q, 0, h, glass ? 'condo' : 'hdb', col, '#b9b6ae'); this.prism(q, h, h + 1.6, 'plain', pick(far, ['#b8553c', '#7f7bb0', '#6f86bd', '#8d9698']), '#b9b6ae')
    }
    for (let i = 0; i < 420; i++) { const a = far() * 6.283, d = H * 1.04 + far() ** 1.5 * 230, x = Math.cos(a) * d, z = Math.sin(a) * d, k = Math.max(Math.abs(x), Math.abs(z)); const s = k < H + 6 ? (H + 8) / k : 1; ring.push({ x: x * s, z: z * s, s: 1 + far() * 0.8, k: 'far' }) }
    for (const m of plantMeshes(ring, far)) this.group.add(m)

    const A = raster((c) => { for (const op of this.ops) op(c) })
    for (let i = 0; i < n * n; i++) {
      const road = K[i * 4] > 128, path = K[i * 4 + 1] > 128, water = lake[i * 4 + 2] > 128
      grid.solid[i] = A[i * 4]; grid.ceil[i] = A[i * 4 + 1]; grid.kind[i] = road ? 1 : path ? 2 : water ? 3 : 0
      grid.blocked[i] = A[i * 4] >= 5 || (water && !road && !path) ? 1 : 0
    }
    this.greenery(K); this.ground(); this.drawMap()

    // Which cells can actually be reached from the spawn point?
    const start = this.freeNear(this.spawn.x, this.spawn.z), q = new Int32Array(n * n); let head = 0, tail = 0
    q[tail++] = start; grid.comp[start] = 1
    while (head < tail) { const i = q[head++]; for (const d of [1, -1, n, -n]) { const j = i + d; if (j < n || j >= n * n - n || j % n < 1 || j % n > n - 2 || grid.comp[j] || grid.blocked[j]) continue; grid.comp[j] = 1; q[tail++] = j } }
    const [sx, sz] = grid.snap(this.spawn.x, this.spawn.z); this.spawn.x = sx; this.spawn.z = sz
    const [gx, gz] = grid.snap(this.gate.x, this.gate.z); this.gate = { x: gx, z: gz }
    for (const s of this.spots) [s.x, s.z] = grid.snap(s.x, s.z)

    this.lights = lightMap(this.lamps, this.data.half); this.part(this.group); this.ops = []
    return this
  }
  private signs: THREE.Material | null = null
  private signMat() {
    if (this.signs) return this.signs
    const tex = new THREE.CanvasTexture(this.atlas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
    const m = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.35, side: THREE.DoubleSide }); onNight.push((n) => (m.emissiveIntensity = 0.35 + n * 0.45)); return (this.signs = m)
  }
  /** Turns everything drawn since the last call into meshes, in a group that can move on its own. */
  part(into = new THREE.Group()) {
    for (const [k, b] of this.batches) {
      const m = new THREE.Mesh(b.geometry(), k === 'sign' ? this.signMat() : materials()[k])
      m.castShadow = k !== 'light' && k !== 'glass' && k !== 'sign'; m.receiveShadow = k !== 'light' && k !== 'glass'; m.matrixAutoUpdate = false; into.add(m)
    }
    this.batches.clear(); return into
  }
  /** Drops collision marks made so far: for things that are only scenery. */
  ghost() { this.ops = []; this.lamps = [] }
  /** For a place with no map: only the collision grid and the lamp light, from what has been marked. */
  bare() {
    const { grid } = this, n = grid.n, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d', { willReadFrequently: true })!; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.setTransform(2, 0, 0, 2, n / 2, n / 2)
    for (const op of this.ops) op(c); const A = c.getImageData(0, 0, n, n).data
    for (let i = 0; i < n * n; i++) { grid.solid[i] = A[i * 4]; grid.ceil[i] = A[i * 4 + 1]; grid.blocked[i] = A[i * 4] >= 5 ? 1 : 0 }
    this.lights = lightMap(this.lamps, this.data.half); this.ops = []; return this
  }
  private freeNear(x: number, z: number) { for (let r = 0; r < 40; r += 0.5) for (let a = 0; a < 12; a++) { const p: Pt = [x + Math.cos(a * 0.52) * r, z + Math.sin(a * 0.52) * r]; if (this.grid.fits(...p)) return this.grid.i(...p) } return this.grid.i(x, z) }

  private busStop([x, z]: Pt, name: string) {
    let best = { d: 1e9, ang: 0, px: x, pz: z, w: 7 }
    for (const q of this.data.roads) for (let i = 1; i < q.line.length; i++) {
      const a = q.line[i - 1], b = q.line[i], l = len(a, b) || 1, t = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (l * l), 0, 1), px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, d = Math.hypot(x - px, z - pz)
      if (d < best.d) best = { d, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), px, pz, w: q.w }
    }
    let nx = x - best.px, nz = z - best.pz; const l = Math.hypot(nx, nz)
    if (l < 0.5) { nx = -Math.sin(best.ang); nz = Math.cos(best.ang) } else { nx /= l; nz /= l }
    const cx = best.px + nx * (best.w / 2 + 3), cz = best.pz + nz * (best.w / 2 + 3), a = best.ang, C = Math.cos(a), S = Math.sin(a)
    this.box(cx, 2.8, cz, 9, 0.18, 3, '#3f7d6a', a); this.box(cx, 2.7, cz, 8.6, 0.1, 2.7, '#f4f0e6', a)
    for (const s of [-3.8, 3.8]) this.solid(cx + C * s + nx * 1.1, cz + S * s + nz * 1.1, 0.18, 2.8, 0.18, '#5f6f6b', a)
    this.box(cx + nx * 0.8, 0.42, cz + nz * 0.8, 5.4, 0.08, 0.5, '#c98f52', a); this.block(cx + nx * 0.8, cz + nz * 0.8, 5.4, 0.4, 0.6, a, 2.7)
    this.sign(name, cx + nx * 1.2, 2.15, cz + nz * 1.2, 5, 0.6, Math.atan2(-nx, -nz), '#24493f', '#fff8e8', true)
    this.keep.push({ x: cx, z: cz, r: 6 })
  }

  private greenery(K: Uint8ClampedArray) {
    const { data, grid, r } = this, trees: Planted[] = [], small: Planted[] = [], lamps: { x: number; z: number; a: number }[] = []
    const clear = (x: number, z: number, m: number) => { for (let a = 0; a < 8; a++) { const i = grid.i(x + Math.cos(a * 0.785) * m, z + Math.sin(a * 0.785) * m); if (i >= 0 && (grid.solid[i] > 45 || grid.ceil[i])) return false } return true }
    const open = (x: number, z: number, m: number) => {
      for (const [dx, dz] of [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]]) { const i = grid.i(x + dx, z + dz); if (i < 0 || grid.blocked[i] || grid.ceil[i] || grid.kind[i] || K[i * 4] > 30) return false }
      return !this.keep.some((k) => Math.hypot(k.x - x, k.z - z) < k.r)
    }
    const SIZE: Partial<Record<Plant, number>> = { rain: 6.2, street: 3.4, palm: 3, pine: 3, bamboo: 2.6 }
    const plant = (x: number, z: number, k: Plant, m = 1.6) => {
      if (k === 'rain' && !clear(x, z, 6)) k = 'street'
      if (!open(x, z, m) || !clear(x, z, 2.8) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < (SIZE[k]! + SIZE[t.k]!) * 0.72)) return false
      trees.push({ x, z, s: 0.82 + r() * 0.42, k }); const i = grid.i(x, z); for (const d of [0, 1, -1, grid.n, -grid.n]) { grid.blocked[i + d] = 1; grid.solid[i + d] = 30 }
      return true
    }
    const mix = { boonlay: ['rain', 'rain', 'street', 'rain', 'palm'], lakeside: ['rain', 'street', 'rain', 'palm', 'pine'], chinesegarden: ['rain', 'bamboo', 'pine', 'rain', 'street', 'bamboo'] }[this.id] as Plant[]
    const along = (line: Pt[], step: number, f: (x: number, z: number, nx: number, nz: number, ang: number, t: number) => void) => { for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], l = len(a, b), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; for (let t = step / 2; t < l; t += step) f(a[0] + dx * t, a[1] + dz * t, -dz, dx, Math.atan2(dz, dx), t) } }
    for (const q of data.roads) along(q.line, q.w > 6 ? 11 : 14, (x, z, nx, nz) => { for (const s of [1, -1]) { const k: Plant = r() < 0.1 ? 'palm' : q.w > 6 && r() < 0.8 ? 'rain' : 'street'; for (const o of [4, 5.4, 6.8, 8.4]) if (plant(x + nx * (q.w / 2 + o) * s, z + nz * (q.w / 2 + o) * s, k)) break } })
    for (const q of data.roads) if (q.w >= 7) along(q.line, 32, (x, z, nx, nz, a) => { const o = q.w / 2 + 1.4; if (open(x + nx * o, z + nz * o, 0.3)) lamps.push({ x: x + nx * o, z: z + nz * o, a }) })
    for (const p of data.parks) { const xs = p.poly.map((q) => q[0]), zs = p.poly.map((q) => q[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0; for (let i = 0; i < (w * d) / 300; i++) { const c: Pt = [x0 + r() * w, z0 + r() * d]; if (inside(c, p.poly)) plant(c[0], c[1], pick(r, mix), 2.2) } }
    // Hedges along roads and paths, in runs with gaps to walk through
    const ns = (x: number, z: number) => Math.sin(x * 0.09) + Math.sin(z * 0.11 + 2) > -0.4
    const hedge = (line: Pt[], off: number, gap: number) => along(line, 0.95, (x, z, nx, nz, _a, t) => { for (const s of [1, -1]) { const run = Math.floor(t / 11 + (s > 0 ? 0.5 : 0)); if (run % gap) continue; const px = x + nx * off * s, pz = z + nz * off * s; if (open(px, pz, 0.5)) small.push({ x: px + (r() - 0.5) * 0.3, z: pz + (r() - 0.5) * 0.3, s: 0.85 + r() * 0.45, k: Math.sin(run * 91.7 + x * 0.02) > 0.45 ? 'bush' : 'shrub' }) } })
    for (const q of data.roads) if (q.kind !== 'service') hedge(q.line, q.w / 2 + 3.3, 2)
    for (const p of data.paths) if (!p.cross) hedge(p.line, 2.3, 3)
    for (const b of data.buildings) if (b.kind === 'residential') hedge([...b.poly, b.poly[0]], 3.2, 2)
    for (const q of data.water) for (const ring of [q.poly, ...q.holes]) along([...ring, ring[0]], 0.7, (x, z, nx, nz) => { for (const s of [1, -1]) { const o = (1.2 + r() * 0.9) * s; if (r() < 0.6 && ns(x, z) && open(x + nx * o, z + nz * o, 0.3)) small.push({ x: x + nx * o, z: z + nz * o, s: 2.2 + r() * 2.2, k: 'grass' }) } })
    for (const p of data.parks) { const xs = p.poly.map((q) => q[0]), zs = p.poly.map((q) => q[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), W = Math.max(...xs) - x0, D = Math.max(...zs) - z0; for (let i = 0; i < Math.min(260, (W * D) / 700); i++) { const cx = x0 + r() * W, cz = z0 + r() * D, k: Plant = r() < 0.35 ? 'bush' : 'shrub', n = 5 + Math.floor(r() * 12), a = r() * 3.14; if (inside([cx, cz], p.poly)) for (let j = 0; j < n; j++) { const u = (r() - 0.5) * n * 0.75, v = (r() - 0.5) * 2, x = cx + Math.cos(a) * u - Math.sin(a) * v, z = cz + Math.sin(a) * u + Math.cos(a) * v; if (open(x, z, 0.8)) small.push({ x, z, s: 0.8 + r() * 0.7, k }) } } }
    for (let i = 0; i < 20000 && small.length < 17000; i++) { const x = (r() * 2 - 1) * data.half, z = (r() * 2 - 1) * data.half, near = Math.hypot(x - this.spawn.x, z - this.spawn.z) < 120; if ((near || r() < 0.4) && open(x, z, 0.4)) for (let k = 0; k < 4; k++) small.push({ x: x + (r() - 0.5) * 1.5, z: z + (r() - 0.5) * 1.5, s: 0.7 + r() * 0.8, k: r() < 0.06 ? 'flower' : 'grass' }) }
    for (const m of plantMeshes([...trees, ...small, ...this.pots], r)) this.group.add(m)
    this.crowns = trees; this.updaters.push((t) => (wind.value = t))
    for (const { x, z, a } of lamps) { this.cyl(x, 0, z, 0.1, 8.4, '#a7adb0', 0.065, 7); this.box(x + Math.sin(a) * 1.1, 8.35, z - Math.cos(a) * 1.1, 0.09, 0.09, 2.3, '#a7adb0', a); this.box(x + Math.sin(a) * 2.2, 8.28, z - Math.cos(a) * 2.2, 0.26, 0.09, 0.8, '#d9dcdc', a); this.box(x + Math.sin(a) * 2.2, 8.25, z - Math.cos(a) * 2.2, 0.2, 0.04, 0.6, '#fff8e4', a, 'light') }
    this.street(open)
  }
  private crowns: Planted[] = []

  /** Road signs, street names, railings and bins. */
  private street(open: (x: number, z: number, m: number) => boolean) {
    const { data, grid } = this, GREEN = '#0b6b3a', named = new Map<string, number>(), way = { boonlay: ['Jurong West Central 3', 'Jalan Boon Lay', 'Boon Lay Way  PIE'], lakeside: ['Boon Lay Way', 'Yuan Ching Rd', 'Jurong Lake Gardens'], chinesegarden: ['Boon Lay Way', 'Jurong Town Hall Rd', 'Jurong Lake Gardens'] }[this.id]
    const post = (x: number, z: number, h: number) => { this.cyl(x, 0, z, 0.055, h, '#8f979b', 0.055, 7); this.block(x, z, 0.3, 0.3, 2) }
    for (const q of data.roads) for (let i = 1, run = 0; i < q.line.length; i++) {
      const a = q.line[i - 1], b = q.line[i], l = len(a, b), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, ang = Math.atan2(dz, dx)
      for (let t = 6; t < l; t += 6, run += 6) for (const s of [1, -1]) {
        const at = (o: number): Pt => [a[0] + dx * t - dz * o * s, a[1] + dz * t + dx * o * s], p = at(q.w / 2 + 1.5), n = q.name ? named.get(q.name) ?? 0 : 9
        if (q.name && s > 0 && n < 4 && run % 60 === 0 && open(p[0], p[1], 0.3)) { named.set(q.name, n + 1); post(p[0], p[1], 2.9); this.sign(q.name, p[0], 2.65, p[1], Math.max(1.6, q.name.length * 0.17), 0.4, -ang, GREEN, '#fff', true) }
        else if (q.w >= 14 && s > 0 && run % 150 === 84 && open(p[0], p[1], 0.5)) { const o = at(q.w / 2 + 2.6); post(p[0], p[1], 5.6); post(o[0], o[1], 5.6); const m = at(q.w / 2 + 2.05); this.box(m[0], 3.3, m[1], 0.08, 2.3, 3.7, GREEN, ang); for (const [k, y] of [[0, 5.1], [1, 4.4], [2, 3.7]]) this.sign(`${'↑←→'[k]}  ${way[k]}`, m[0] - dx * 0.05, y, m[1] - dz * 0.05, 3.5, 0.56, Math.atan2(-dx, -dz), GREEN, '#fff') }
        else if (q.w >= 10 && run % 24 !== 0) { // green railing, with a gap to cross every 24 m
          const e = at(q.w / 2 + 0.75), cells = [-3, 0, 3].map((k) => grid.i(e[0] + dx * k, e[1] + dz * k)); if (cells.some((c) => c < 0 || grid.kind[c] || grid.blocked[c] || grid.ceil[c]) || !open(e[0], e[1], 0.4)) continue
          this.box(e[0], 1.02, e[1], 6, 0.06, 0.06, '#2f7a55', ang); this.box(e[0], 0.2, e[1], 6, 0.05, 0.05, '#2f7a55', ang); for (let k = -3; k < 3; k += 0.5) this.box(e[0] + dx * k, 0, e[1] + dz * k, 0.035, 1.05, 0.035, '#2f7a55', ang)
          for (let k = -3; k <= 3; k += 0.5) { const c = grid.i(e[0] + dx * k, e[1] + dz * k); if (c >= 0) { grid.blocked[c] = 1; grid.solid[c] = 10 } }
        }
      }
    }
  }

  /** Flat layers, painted back to front with no depth test, so they can never flicker. */
  private ground() {
    const { data } = this, H = data.half
    const layer = (fill: (b: Batch) => void, color: string, order: number, mat?: THREE.Material) => {
      const b = new Batch(); fill(b); if (!b.pos.length) return
      const m = new THREE.Mesh(b.geometry(), mat ?? new THREE.MeshLambertMaterial({ color })); const q = m.material as THREE.Material
      q.depthTest = q.depthWrite = false; m.receiveShadow = true; m.renderOrder = order; m.frustumCulled = false; this.group.add(m)
    }
    // Soft shade painted under buildings and trees, so nothing looks as if it floats once real shadows end.
    const shade = canvasTexture(1024, 1024, (c) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.setTransform(1024 / (2 * H), 0, 0, 1024 / (2 * H), 512, 512); c.filter = 'blur(5px)'
      for (const b of data.buildings) { c.fillStyle = c.strokeStyle = '#8a8a8a'; c.lineWidth = 3; this.trace(c, b.poly); c.fill(); c.stroke() } c.filter = 'none'
      for (const t of this.crowns) { const R = (t.k === 'rain' ? 6.4 : 3) * t.s, g = c.createRadialGradient(t.x, t.z, 0, t.x, t.z, R); g.addColorStop(0, 'rgba(150,150,150,.6)'); g.addColorStop(1, 'rgba(150,150,150,0)'); c.fillStyle = g; c.fillRect(t.x - R, t.z - R, R * 2, R * 2) }
      c.setTransform(1, 0, 0, 1, 0, 0); c.strokeStyle = '#000'; c.lineWidth = 6; c.strokeRect(0, 0, 1024, 1024)
    }, false)
    /** Ground that has grain up close: grass, tar, concrete or painted kerb. */
    const earth = (color: string, kind: 'grass' | 'tar' | 'slab' | 'kerb' | 'paint', map?: THREE.Texture) => {
      const m = new THREE.MeshLambertMaterial(map ? { map } : { color })
      m.onBeforeCompile = (s) => {
        s.uniforms.uShade = { value: shade }; lit(s, 'totalEmissiveRadiance += lamps(vL.xz) * .05 * uNight;')
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vG = uv;')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vW; varying vec2 vG; uniform sampler2D uShade;
          ${NOISE}`)
          .replace('#include <color_fragment>', `float gd = distance(vW, cameraPosition), gn = 1.-smoothstep(12.,40.,gd), gb = ns(vW.xz*.05)*.6+ns(vW.xz*.19)*.4; vec3 gc = diffuseColor.rgb;
          ${{
            grass: 'gc = mix(gc*vec3(.78,.86,.70), gc*vec3(1.16,1.10,.90), gb) * (.88+.24*ns(vW.xz*1.4)) * mix(1., (.80+.40*ns(vW.xz*vec2(31.,23.)))*(.86+.28*hs(floor(vW.xz*vec2(70.,55.)))), gn*.9);',
            tar: 'gc *= (.84+.26*gb) * mix(1., .78+.44*hs(floor(vW.xz*42.)), gn*.8);',
            slab: 'gc *= (.88+.2*gb) * mix(1., .93+.14*hs(floor(vW.xz*26.)), gn); gc *= mix(1., .70+.30*smoothstep(.010,.03,abs(fract(vG.x/1.5+.5)-.5)*1.5), 1.-smoothstep(18.,55.,gd));',
            kerb: 'gc = mix(vec3(.035), vec3(.80), step(.5, fract(vG.x*.5))) * (.9+.16*gb);',
            paint: 'gc *= .86+.2*ns(vW.xz*6.);',
          }[kind]}
          diffuseColor.rgb = gc * (1. - texture2D(uShade, vec2((vW.x+${H}.)/${2 * H}., 1.-(vW.z+${H}.)/${2 * H}.)).r * .75);`)
      }
      m.customProgramCacheKey = () => kind + !!map + H; return m
    }
    const tri = (b: Batch, ...ps: Pt[]) => { const [a, c, d] = ps, cw = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0; for (const p of cw ? [a, d, c] : ps) { b.pos.push(p[0], 0, p[1]); b.nor.push(0, 1, 0); b.uv.push((p[0] + H) / (2 * H), 1 - (p[1] + H) / (2 * H)); b.col.push(1, 1, 1) } }
    /** Rewrites the last n corners' first texture coordinate as metres along the line, for joints and kerb stripes. */
    const measure = (b: Batch, n: number, from: Pt | null, dir: Pt, run: number) => { for (let i = b.pos.length / 3 - n; i < b.pos.length / 3; i++) b.uv[i * 2] = from ? run + (b.pos[i * 3] - from[0]) * dir[0] + (b.pos[i * 3 + 2] - from[1]) * dir[1] : run }
    const strip = (b: Batch, x0: number, z0: number, x1: number, z1: number, w: number, run = 0) => { const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / l) / 2, nz = ((x1 - x0) / l) / 2; tri(b, [x0 + nx * w, z0 + nz * w], [x1 + nx * w, z1 + nz * w], [x1 - nx * w, z1 - nz * w]); tri(b, [x0 + nx * w, z0 + nz * w], [x1 - nx * w, z1 - nz * w], [x0 - nx * w, z0 - nz * w]); measure(b, 6, [x0, z0], [(x1 - x0) / l, (z1 - z0) / l], run) }
    let far = 0
    const ribbon = (b: Batch, line: Pt[], w: number) => line.forEach((p, i) => { if (i) { strip(b, ...line[i - 1], ...p, w, far); far += len(line[i - 1], p) } else far = 0; const before = b.pos.length / 3; for (let k = 0; k < 10; k++) tri(b, p, [p[0] + Math.cos(k * 0.6284) * w / 2, p[1] + Math.sin(k * 0.6284) * w / 2], [p[0] + Math.cos((k + 1) * 0.6284) * w / 2, p[1] + Math.sin((k + 1) * 0.6284) * w / 2]); measure(b, b.pos.length / 3 - before, null, p, Math.floor(far / 2) * 2 + 1.5) })
    const poly = (b: Batch, ring: Pt[], holes: Pt[][] = []) => { const V = (p: Pt) => new THREE.Vector2(...p), all = [...ring, ...holes.flat()]; for (const t of THREE.ShapeUtils.triangulateShape(ring.map(V), holes.map((h) => h.map(V)))) tri(b, all[t[0]], all[t[1]], all[t[2]]) }

    layer((b) => { tri(b, [-2000, -2000], [2000, -2000], [2000, 2000]); tri(b, [-2000, -2000], [2000, 2000], [-2000, 2000]) }, '', -30, earth('#83a354', 'grass'))
    const soft = canvasTexture(2048, 2048, (c) => {
      c.fillStyle = '#83a354'; c.fillRect(0, 0, 2048, 2048); const r = rng('grass')
      for (let i = 0; i < 2600; i++) { c.fillStyle = pick(r, ['rgba(120,150,80,.14)', 'rgba(170,180,110,.13)', 'rgba(100,130,70,.12)']); c.beginPath(); c.arc(160 + r() * 1728, 160 + r() * 1728, 12 + r() * 52, 0, 7); c.fill() }
      c.setTransform(2048 / (2 * H), 0, 0, 2048 / (2 * H), 1024, 1024); c.filter = 'blur(1px)'
      for (const b of data.buildings) { c.strokeStyle = c.fillStyle = b.name?.includes('Pavilion') ? '#b9b3a4' : '#bdbab2'; c.lineWidth = 9; c.lineJoin = 'round'; this.trace(c, b.poly); c.stroke(); c.fill() }
    }, false)
    layer((b) => { tri(b, [-H, -H], [H, -H], [H, H]); tri(b, [-H, -H], [H, H], [-H, H]) }, '', -29, earth('', 'grass', soft))
    layer((b) => { for (const p of data.parks) poly(b, p.poly) }, '', -28, earth('#74a047', 'grass'))
    const time = { value: 0 }; this.updaters.push((t) => (time.value = t))
    const water = new THREE.MeshBasicMaterial({ color: '#fff' })
    water.onBeforeCompile = (s) => {
      s.uniforms.uT = time; lampUniforms(s)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; uniform float uT; ${LAMPS} ${NOISE}
        float wave(vec2 p){ return ns(p*.5+vec2(uT*.22,uT*.16))*.55+ns(p*1.5-vec2(uT*.36,-uT*.27))*.3+ns(p*4.1+vec2(uT*.6,uT*.2))*.15; }`)
        .replace('#include <color_fragment>', `float d = distance(vW, cameraPosition), amp = .5*exp(-d*.022)+.04, w0 = wave(vW.xz);
          vec3 n = normalize(vec3((w0-wave(vW.xz+vec2(.3,0.)))*amp, 1., (w0-wave(vW.xz+vec2(0.,.3)))*amp)), v = normalize(cameraPosition-vW), r = reflect(-v, n); r.y = abs(r.y);
          float fr = .05+.95*pow(1.-max(dot(n,v),0.),4.); vec3 sky = mix(vec3(.60,.72,.79), vec3(.17,.39,.68), pow(smoothstep(0.,.6,r.y),.7));
          sky = mix(sky, mix(vec3(.05,.06,.10), vec3(.008,.014,.04), smoothstep(0.,.5,r.y)), uNight); sky = mix(vec3(.10,.17,.08)*(1.-.9*uNight), sky, smoothstep(.0,.075,r.y+(ns(vW.xz*.05)-.5)*.05)); // far trees mirrored at the edge
          diffuseColor.rgb = mix(mix(vec3(.055,.115,.095), vec3(.10,.17,.13), ns(vW.xz*.03))*(1.-.88*uNight), sky, clamp(fr,0.,1.)) + (lamps(vW.xz+r.xz*7.)+lamps(vW.xz+r.xz*16.)*.7)*uNight*.8 + vec3(1.,.93,.78)*pow(max(dot(r,normalize(vec3(-.55,.62,.5))),0.),260.)*1.4*exp(-d*.02);`)
    }
    layer((b) => { for (const w of data.water) poly(b, w.poly, w.holes) }, '', -27, water)
    layer((b) => { for (const q of data.water) for (const ring of [q.poly, ...q.holes]) ribbon(b, [...ring, ring[0]].filter((p, k, a) => !k || Math.max(Math.abs(p[0]), Math.abs(p[1])) < H - 1 || Math.max(Math.abs(a[k - 1][0]), Math.abs(a[k - 1][1])) < H - 1), 1.5) }, '', -26.8, earth('#8d877a', 'tar')) // stone bank
    const big = data.roads.filter((q) => q.kind !== 'service')
    const inPark = (p: { line: Pt[] }) => { const m = p.line[p.line.length >> 1]; return data.parks.some((k) => inside(m, k.poly)) }
    layer((b) => { for (const p of this.aprons) { const n = b.pos.length / 3; poly(b, p); measure(b, b.pos.length / 3 - n, [0, 0], [0.95, 0.31], 900) } }, '', -26.5, earth('#c0bdb4', 'slab'))
    layer((b) => { for (const q of big) ribbon(b, q.line, q.w + 5.2) }, '', -26, earth('#bcb9b1', 'slab'))
    layer((b) => { for (const q of big) if (q.w >= 7) for (let i = 1; i < q.line.length; i++) { const a = q.line[i - 1], c = q.line[i], l = len(a, c), o = q.w / 2 + 1.95, nx = (-(c[1] - a[1]) / l) * o, nz = ((c[0] - a[0]) / l) * o; strip(b, a[0] + nx, a[1] + nz, c[0] + nx, c[1] + nz, 1.15) } }, '', -25.5, earth('#9a5a48', 'tar')) // cycling path
    layer((b) => { for (const p of data.paths) if (!p.cross) ribbon(b, p.line, 3.1) }, '', -25, earth('#8f8c84', 'tar'))
    layer((b) => { for (const p of data.paths) if (!p.cross && !inPark(p)) ribbon(b, p.line, 2.7) }, '', -24, earth('#c3c0b7', 'slab'))
    layer((b) => { for (const p of data.paths) if (!p.cross && inPark(p)) ribbon(b, p.line, 2.7) }, '', -24, this.id === 'chinesegarden' ? earth('#8b8780', 'slab') : earth('#6f6e6c', 'tar'))
    layer((b) => { for (const q of data.roads) if (q.kind === 'service') ribbon(b, q.line, q.w + 0.6) }, '', -23.5, earth('#a9a69e', 'paint'))
    layer((b) => { for (const q of big) ribbon(b, q.line, q.w + 0.5) }, '', -23, earth('#fff', 'kerb'))
    layer((b) => { for (const q of data.roads) ribbon(b, q.line, q.w) }, '', -22, earth('#54565a', 'tar'))
    layer((b) => { for (const q of data.roads) if (q.w < 9 && q.line.length) for (let i = 1; i < q.line.length; i++) { const a = q.line[i - 1], c = q.line[i], l = len(a, c); if (l < 16) continue; const dx = (c[0] - a[0]) / l, dz = (c[1] - a[1]) / l; for (const o of [q.w / 2 - 0.25, q.w / 2 - 0.5]) for (const s of [1, -1]) strip(b, a[0] + dx * 7 - dz * o * s, a[1] + dz * 7 + dx * o * s, c[0] - dx * 7 - dz * o * s, c[1] - dz * 7 + dx * o * s, 0.11) } }, '', -21.5, earth('#e2b437', 'paint')) // double yellow lines
    const ends = new Map<string, number>(); for (const q of big) for (const p of [q.line[0], q.line.at(-1)!]) ends.set(p.join(), (ends.get(p.join()) ?? 0) + 1)
    layer((b) => {
      for (const q of big) {
        const total = q.line.slice(1).reduce((s, p, i) => s + len(q.line[i], p), 0), cut0 = ends.get(q.line[0].join()) === 2 ? 0 : 8, cut1 = ends.get(q.line.at(-1)!.join()) === 2 ? 0 : 8
        const lanes = Math.max(2, Math.round(q.w / 3.4)); let run = 0
        for (let i = 1; i < q.line.length; i++) {
          const a = q.line[i - 1], c = q.line[i], l = len(a, c), dx = (c[0] - a[0]) / l, dz = (c[1] - a[1]) / l
          for (let t = 0; t < l; t += 1) {
            const g = run + t; if (g < cut0 || g > total - cut1) continue
            const e = Math.min(l, t + 1.02), at = (o: number, w: number) => strip(b, a[0] + dx * t - dz * o, a[1] + dz * t + dx * o, a[0] + dx * e - dz * o, a[1] + dz * e + dx * o, w)
            if (q.w >= 9) for (const s of [1, -1]) at((q.w / 2 - 0.35) * s, 0.13)
            if (Math.floor(g / 3) % 3 === 0) for (let k = 1; k < lanes; k++) at(-q.w / 2 + (q.w * k) / lanes, 0.13)
          }
          run += l
        }
      }
    }, '', -21, earth('#efece4', 'paint'))
    const cross = (w: number, dash: boolean) => (b: Batch) => { for (const p of data.paths) if (p.cross) for (let i = 1; i < p.line.length; i++) { const a = p.line[i - 1], c = p.line[i], l = len(a, c); if (!dash) strip(b, ...a, ...c, w); else for (let t = 0.3; t < l; t += 1.1) strip(b, a[0] + ((c[0] - a[0]) * t) / l, a[1] + ((c[1] - a[1]) * t) / l, a[0] + ((c[0] - a[0]) * Math.min(l, t + 0.55)) / l, a[1] + ((c[1] - a[1]) * Math.min(l, t + 0.55)) / l, w) } }
    layer(cross(3.6, false), '', -20, earth('#54565a', 'tar')); layer(cross(3.2, true), '', -19, earth('#f3f1ea', 'paint'))
  }

  private wet = (c: CanvasRenderingContext2D, water: string, land: string) => { for (const w of this.data.water) { c.fillStyle = water; this.trace(c, w.poly); c.fill(); c.fillStyle = land; for (const h of w.holes) { this.trace(c, h); c.fill() } } }
  private stroke = (c: CanvasRenderingContext2D, line: Pt[], w: number, color: string) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; this.trace(c, line, false); c.stroke() }
  drawMap() {
    const { wet, stroke } = this
    const S = 1024, k = S / (this.data.half * 2), c = this.map.getContext('2d')!
    this.map.width = this.map.height = S; c.fillStyle = '#e4efe4'; c.fillRect(0, 0, S, S); c.setTransform(k, 0, 0, k, S / 2, S / 2)
    c.fillStyle = '#b5dba6'; for (const p of this.data.parks) { this.trace(c, p.poly); c.fill() }
    wet(c, '#8ecfe0', '#b5dba6')
    for (const p of this.data.paths) stroke(c, p.line, 2, '#f7f1df'); for (const q of this.data.roads) stroke(c, q.line, q.w, '#ffffff')
    for (const b of this.data.buildings) { c.fillStyle = b.kind === 'residential' ? '#d9d5ea' : '#f5b9a8'; this.trace(c, b.poly); c.fill() }
    for (const l of this.data.rail) stroke(c, l, 4, '#0a8a4a')
  }
}

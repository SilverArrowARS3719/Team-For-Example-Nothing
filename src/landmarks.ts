import * as THREE from 'three'
import { model } from './model.ts'
import { Town, frame, inside, centre, len, type Pt, type TownData } from './world.ts'
import { pick } from './util.ts'
import type { TownId } from './brain/contract.ts'

const SHOPS: [name: string, bg: string, fg: string, kind: 'food' | 'goods' | 'phone'][] = [
  ['KOPI KAKI', '#5a2f16', '#ffe9c2', 'food'], ['Old Chang Kuey', '#e0a52a', '#5a1a12', 'food'], ['BOLEH BUBBLE TEA', '#8a4f7d', '#fff', 'food'], ['Ah Boon Mobile', '#1f4f8c', '#fff', 'phone'],
  ['FairPrize Mart', '#d2342c', '#fff', 'goods'], ['Uncle Pau', '#f4ead2', '#a8322d', 'food'], ['Popular-ish Books', '#c4202b', '#fff', 'goods'], ['Snip Snip Barber', '#24493f', '#ffe9c2', 'goods'],
  ['Shiok Shoes', '#20242e', '#f0b429', 'goods'], ['Kaya & Toast', '#3f7d5a', '#fff8e8', 'food'], ['BREAD TALKING', '#e07b3e', '#fff', 'food'], ['Mama Money Changer', '#2f7f86', '#fff', 'phone'],
  ['Toys R Lah', '#f0b429', '#28528c', 'goods'], ['Laksa Legend', '#a8322d', '#ffe9c2', 'food'], ['Batik & Co', '#6a4a1f', '#f3e2b0', 'goods'], ['CAN-DOH! Hardware', '#e2563c', '#fff', 'goods'],
  ['Prata Paradise', '#c98a2e', '#3b1f0e', 'food'], ['Orchid Corner', '#9b4468', '#fff', 'goods'], ['Game On Arcade', '#3a2f73', '#7fe0ff', 'phone'], ['Chop Chop Chicken', '#f3f1ea', '#c4202b', 'food'],
]
const GOODS = ['#e2563c', '#f0b429', '#3f7fd0', '#5fae8e', '#f6f1e4', '#c9648a', '#8a5fa0', '#e58a2a', '#2f7f86']

/** One shop, open at the front. (fx, fz) is the direction it faces. */
function shop(t: Town, x: number, z: number, w: number, d: number, fx: number, fz: number, i: number, ceil: number) {
  const [name, bg, fg, kind] = SHOPS[i % SHOPS.length], ang = Math.atan2(-fx, fz) // box x-axis runs along the shopfront
  const sx = Math.cos(ang), sz = Math.sin(ang), at = (u: number, v: number): Pt => [x + sx * u + fx * v, z + sz * u + fz * v]
  const wall = (u: number, v: number, bw: number, bd: number, h: number, c: string) => { const p = at(u, v); t.solid(p[0], p[1], bw, h, bd, c, ang, ceil) }
  wall(0, -d / 2, w, 0.3, ceil, '#efe6d4'); wall(-w / 2, 0, 0.3, d, ceil, '#efe6d4'); wall(w / 2, 0, 0.3, d, ceil, '#efe6d4')
  const f = at(0, d / 2); t.box(f[0], 3.2, f[1], w, ceil - 3.2, 0.4, bg, ang); const s = at(0, d / 2 + 0.22)
  t.sign(name, s[0], 3.2 + (ceil - 3.2) / 2, s[1], w * 0.86, 0.95, Math.atan2(fx, fz), bg, fg)
  const goods = (u: number, v: number, bw: number, y: number) => { for (let k = -bw / 2 + 0.3; k < bw / 2 - 0.1; k += 0.42) { const p = at(u + k, v), h = 0.18 + t.r() * 0.22; t.box(p[0], y, p[1], 0.3, h, 0.28, pick(t.r, GOODS), ang) } }
  if (kind === 'food') {
    wall(0, d / 2 - 2, w - 3, 0.8, 1.1, bg); { const p = at(0, d / 2 - 2); t.box(p[0], 1.1, p[1], w - 2.8, 0.06, 1, '#f3ead8', ang) }
    goods(0, d / 2 - 2, w - 3.4, 1.16); wall(0, -d / 2 + 0.6, w - 1, 0.6, 2.1, '#8d99a3')
    for (let k = -1; k <= 1; k++) { const p = at(k * w * 0.27, -d / 2 + 0.34); t.box(p[0], 2.2, p[1], w * 0.23, 0.8, 0.06, pick(t.r, ['#ffe9b8', '#ffd9c2', '#f3f6df']), ang, 'light') }
  } else for (const v of kind === 'phone' ? [-d / 2 + 0.7, 0.4] : [-d / 2 + 0.7, -0.6, 1.8]) {
    const h = v < -2 ? 2.2 : 1.05, bw = v < -2 ? w - 1 : w - 4.4
    wall(0, v, bw, 0.55, h, kind === 'phone' ? '#f6f4ee' : '#b98a50'); goods(0, v, bw, h)
    if (v < -2) for (const y of [0.5, 1.05, 1.6]) for (let k = -bw / 2 + 0.4; k < bw / 2; k += 0.5) { const p = at(k, v + 0.3); t.box(p[0], y, p[1], 0.32, 0.34, 0.12, pick(t.r, GOODS), ang) }
  }
}

function christmasTree(t: Town, x: number, z: number, h: number, roof = 0) {
  t.cyl(x, 0, z, h * 0.32, 0.5, '#b3232b', h * 0.32, 28); t.cyl(x, 0.5, z, h * 0.3, 0.1, '#f6efe0', h * 0.3, 28); t.cyl(x, 0.5, z, h * 0.05, h * 0.15, '#6a4a2a')
  for (let i = 0; i < 6; i++) t.shape(new THREE.ConeGeometry(h * (0.3 - i * 0.043), h * 0.27, 18), x, h * (0.24 + i * 0.125), z, i % 2 ? '#2f6b42' : '#387a4c')
  for (let i = 0; i < 90; i++) { const k = i / 90, a = i * 2.4, r = h * 0.285 * (1 - k) + 0.05, y = h * (0.15 + k * 0.8); t.shape(new THREE.SphereGeometry(i % 3 ? 0.055 * Math.sqrt(h) * 0.6 : 0.09 * Math.sqrt(h) * 0.6, 8, 6), x + Math.cos(a) * r, y, z + Math.sin(a) * r, ['#ffd84a', '#e2453c', '#fff3c9', '#6ec6e8'][i % 4], [0, 0, 0], [1, 1, 1], 'light') }
  t.shape(new THREE.OctahedronGeometry(h * 0.05), x, h * 1.02, z, '#ffe27a', [0, 0.4, 0], [1, 1.5, 0.5], 'light')
  for (let i = 0; i < 9; i++) { const a = i * 0.7, s = 0.4 + t.r() * 0.4, r = h * 0.25; t.box(x + Math.cos(a) * r, 0.6, z + Math.sin(a) * r, s, s, s, pick(t.r, GOODS), a); t.box(x + Math.cos(a) * r, 0.6, z + Math.sin(a) * r, s * 1.02, s * 1.02, 0.08, '#fff6dc', a) }
  t.block(x, z, h * 0.6, h * 0.6, h, 0.785, roof)
}

const MARKET: [string, string, string][] = [['Ramly Burger', '#c4302b', '#fff'], ['Tutu Kueh', '#f4d35e', '#5a1a12'], ['Keropok', '#2f7f86', '#fff'], ['Takoyaki', '#1d2440', '#ffc52e'], ['Phone Covers $2', '#e2486f', '#fff'], ['Bubble Tea', '#7a4a86', '#fff'], ['Taiwan Sausage', '#d8662a', '#fff'], ['Toy Kingdom', '#2f6fb0', '#ffe27a'], ['Cotton Candy', '#f29ab8', '#5b1733'], ['Muah Chee', '#3f7d5a', '#fff8e8'], ['Dragon Beard', '#8f2f22', '#ffe27a'], ['Sugar Cane', '#6f9148', '#fff'], ['Kebab King', '#22305c', '#ffc52e'], ['Lucky Draw', '#c8322b', '#ffe27a'], ['Socks 3 for $5', '#4c8f8a', '#fff'], ['Ice Cream', '#f7a08f', '#5b1733']]
const TENTS = ['#d8352b', '#f2b632', '#2c8f86', '#e2607f', '#2f6fb0', '#6f9148']

/** Night market: two rows of tents facing each other under strings of bulbs, with a queue in front of every other stall. */
function pasarMalam(t: Town, x: number, z: number, ang: number, n: number, name: string, first = 0) {
  const c = Math.cos(ang), s = Math.sin(ang), at = (u: number, v: number): Pt => [x + u * c - v * s, z + u * s + v * c], W = 4.7, L = (n * W) / 2 + 1.5, box = (u: number, y: number, v: number, w: number, h: number, d: number, col: string, m: 'plain' | 'light' = 'plain') => { const p = at(u, v); t.box(p[0], y, p[1], w, h, d, col, ang, m) }
  t.aprons.push([at(-L, -6.6), at(L, -6.6), at(L, 6.6), at(-L, 6.6)]); for (let u = -L; u <= L; u += 6) { const p = at(u, 0); t.keep.push({ x: p[0], z: p[1], r: 9 }) }
  for (const side of [1, -1]) for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * W, k = i * 2 + (side > 0 ? 0 : 1) + first, [text, bg, fg] = MARKET[k % MARKET.length], tent = TENTS[k % TENTS.length], v = side * 4.6, p = at(u, v), front = v - side * 1.25
    for (const a of [-1.95, 1.95]) for (const b of [-1.35, 1.35]) { const q = at(u + a, v + b); t.cyl(q[0], 0, q[1], 0.04, 2.6, '#c9ced1', 0.04, 6) }
    t.shape(new THREE.ConeGeometry(3.05, 1.05, 4, 1, true).rotateY(Math.PI / 4), p[0], 3.1, p[1], tent, [0, -ang, 0], [1, 1, 0.74]); t.shape(new THREE.SphereGeometry(0.1, 8, 6), p[0], 3.66, p[1], '#ffe27a')
    for (let j = 0; j < 9; j++) for (const e of [-1.6, 1.6]) box(u - 1.92 + j * 0.48, 2.3, v + e, 0.48, 0.32, 0.03, j % 2 ? '#fbf6ea' : tent)
    box(u, 0, front, 3.9, 0.92, 0.75, bg); box(u, 0.92, front, 4.05, 0.06, 0.9, '#e9dcc0'); box(u, 0, v + side * 1.3, 4, 2.4, 0.05, '#e8e2d2')
    for (let j = 0; j < 11; j++) { const q = at(u - 1.7 + j * 0.34, front + (j % 2 ? 0.16 : -0.14)), g = pick(t.r, GOODS), r = 0.1 + t.r() * 0.06; j % 3 === 0 ? t.box(q[0], 0.98, q[1], r * 2, r * 2.4, r * 2, g, ang) : j % 3 === 1 ? t.cyl(q[0], 0.98, q[1], r * 0.8, r * 2.6, g, r, 9) : t.shape(new THREE.SphereGeometry(r, 9, 7), q[0], 1.05, q[1], g) }
    for (let j = 0; j < 7; j++) { const q = at(u - 1.6 + j * 0.53, v + side * 0.95); t.shape(j % 2 ? new THREE.SphereGeometry(0.15, 9, 7) : new THREE.BoxGeometry(0.26, 0.4, 0.12), q[0], 1.75 + (j % 3) * 0.12, q[1], pick(t.r, GOODS), [0, -ang, 0]) }
    const q = at(u, v - side * 1.66); t.sign(text, q[0], 2.02, q[1], 3.5, 0.52, -ang + (side > 0 ? Math.PI : 0), bg, fg); box(u, 2.28, front, 1.5, 0.05, 0.16, '#fff3cf', 'light')
    t.block(p[0], p[1], 4.1, 3.3, 2.6, ang); if (i % 2 === (side > 0 ? 0 : 1)) { const w = at(u, side * 1.5); t.spots.push({ name, x: w[0], z: w[1], r: 1.7 }) }
  }
  for (let i = 0; i <= n; i++) { // bulbs across the lane
    const u = (i - n / 2) * W; for (const e of [3.1, -3.1]) { const q = at(u, e); t.cyl(q[0], 0, q[1], 0.05, 3.7, '#4a5055', 0.05, 6) }
    t.shape(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => { const q = at(u, k * 3.1); return new THREE.Vector3(q[0], 3.74 - (1 - k * k) * 0.55, q[1]) })), 12, 0.014, 3), 0, 0, 0, '#3a3f44')
    for (let j = 0; j <= 10; j++) { const k = j / 5 - 1, q = at(u, k * 3.1), y = 3.68 - (1 - k * k) * 0.55; t.shape(new THREE.SphereGeometry(0.075, 7, 5), q[0], y, q[1], ['#ffe9a0', '#ff9a7a', '#a8e6cf', '#ffd1e0'][(i + j) % 4], [0, 0, 0], [1, 1.25, 1], 'light') }
  }
  for (const e of [-1, 1]) { const u = e * (L + 0.4); for (const v of [-3.3, 3.3]) { const q = at(u, v); t.cyl(q[0], 0, q[1], 0.16, 4.3, '#c4302b', 0.16, 12); t.block(q[0], q[1], 0.4, 0.4, 4) } const q = at(u, 0); t.box(q[0], 3.85, q[1], 0.02, 1.32, 7.2, '#8f1f19', ang); t.sign('PASAR MALAM', q[0], 4.52, q[1], 6.6, 0.95, -ang + Math.PI / 2, '#c4302b', '#ffe27a', true) }
}

/** Picnic mats, with food and a parasol, for people to gather round. */
function picnic(t: Town, x: number, z: number) {
  for (let i = 0; i < 5; i++) { const a = i * 1.35, r = 3 + i * 1.6, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, col = TENTS[i % TENTS.length]; if (t.spots.some((s) => Math.hypot(s.x - X, s.z - Z) < 1.5)) continue; t.box(X, 0.01, Z, 2.4, 0.03, 1.8, col, a); for (const k of [-0.8, 0, 0.8]) t.box(X + Math.cos(a) * k, 0.012, Z + Math.sin(a) * k, 0.22, 0.035, 1.82, '#fbf6ea', a); t.cyl(X, 0, Z, 0.03, 2.2, '#e9e2d2', 0.03, 6); t.shape(new THREE.ConeGeometry(1.35, 0.5, 10, 1, true), X, 2.25, Z, col); for (let j = 0; j < 5; j++) t.shape(new THREE.SphereGeometry(0.11, 8, 6), X + Math.cos(j * 1.3) * 0.6, 0.12, Z + Math.sin(j * 1.3) * 0.5, pick(t.r, GOODS)); t.block(X, Z, 0.4, 0.4, 2) }
}

const POSTERS: [string[], string, string][] = [
  [['HEARD', 'SOMETHING?', 'Check it first.'], '#1f4f8c', '#ffffff'], [['1-FOR-1', 'BUBBLE TEA', 'till New Year'], '#8a4f7d', '#ffe9f4'], [['SANTA', 'IS AT L2', 'queue here lah'], '#b3232b', '#fff3d6'],
  [['LOW GOSSIP', "DOESN'T MEAN", 'NO GOSSIP'], '#f4c430', '#1d2340'], [['XMAS SALE', '70% OFF', '*terms apply'], '#0f7b5f', '#ffffff'], [['LAKSA', 'WEEK', 'extra hum free'], '#e0632f', '#fff3d6'],
  [['LOST: ONE', 'UMBRELLA', 'found: 400'], '#24324f', '#ffe27a'], [['BE KIND', 'ONLINE', '& offline'], '#e9788a', '#ffffff'],
]
/** Lit advertising panel. (x, z) is on the wall; it faces `face`. */
function poster(t: Town, x: number, z: number, face: number, i: number, y = 1.95, w = 1.5, h = 2.3) {
  const [lines, bg, fg] = POSTERS[i % POSTERS.length], nx = Math.sin(face), nz = Math.cos(face), s = h / 2.3
  t.box(x + nx * 0.05, y - h / 2 - 0.07, z + nz * 0.05, w + 0.14, h + 0.14, 0.1, '#2c3036', -face); t.box(x + nx * 0.09, y - h / 2, z + nz * 0.09, w, h, 0.06, bg, -face, 'light')
  lines.forEach((k, j) => t.sign(k, x + nx * 0.13, y + (0.62 - j * 0.6) * s, z + nz * 0.13, w * 0.94, (j < 2 ? 0.5 : 0.28) * s, face, bg, fg))
}
/** Pair of moving escalators climbing along `ang`: the right one goes up, the left one comes down. They end in a dark opening, or on an upper floor if `deck` is set. */
function escalators(t: Town, x: number, z: number, ang: number, ceil: number, deck?: { D: number; W: number }) {
  const c = Math.cos(ang), s = Math.sin(ang), at = (u: number, v: number): Pt => [x + u * c - v * s, z + u * s + v * c], n = deck ? 9 : Math.floor(ceil / 0.29), L = n * 0.46, H = n * 0.29
  if (!deck) t.flat([at(L * 0.38, -1.75), at(L + 0.6, -1.75), at(L + 0.6, 1.75), at(L * 0.38, 1.75)], ceil - 0.02, '#23262c', false)
  for (const v of [-0.8, 0.8]) {
    const foot = at(0.1, v); t.box(foot[0], 0, foot[1], 0.7, 0.05, 1.1, '#aab0b4', ang)
    const steps = model((a) => { for (let i = 0; i < n - 1; i++) { a(i * 0.46 + 0.23, Math.max(0.02, i * 0.29 - 0.25), 0, 0.46, i ? 0.54 : 0.27, 1.05, '#596068'); a(i * 0.46 + 0.02, (i + 1) * 0.29 + 0.001, 0, 0.05, 0.01, 1.05, '#f0c02e') } }); steps.rotation.y = -ang; t.group.add(steps)
    t.updaters.push((now) => { const k = (now * 1.087) % 1, m = v > 0 ? k : 1 - k, p = at(m * 0.46, v); steps.position.set(p[0], m * 0.29, p[1]) })
  }
  for (const v of [-1.5, -0.1, 0.1, 1.5]) for (const [y0, y1, col, m] of [[-0.3, 0.42, '#c3c8cc', 'plain'], [0.42, 1.12, '#b9d9e2', 'glass'], [1.12, 1.22, '#17191c', 'plain']] as const) { const a = at(-0.7, v), b = at(0, v), e = at(L, v); t.quad(m, [[a[0], Math.max(0, y0), a[1]], [b[0], Math.max(0, y0), b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [-s, 0, c], col); t.quad(m, [[b[0], Math.max(0, y0), b[1]], [e[0], H + y0, e[1]], [e[0], H + y1, e[1]], [b[0], y1, b[1]]], [-s, 0, c], col) }
  { const a = at(0.6, -1.5), b = at(0.6, 1.5), e = at(L, 1.5), g = at(L, -1.5); t.quad('plain', [[a[0], 0.02, a[1]], [b[0], 0.02, b[1]], [e[0], H - 0.3, e[1]], [g[0], H - 0.3, g[1]]], [c * 0.5, -0.85, s * 0.5], '#b4babd') }
  const m = at(L / 2 - 0.3, 0); t.block(m[0], m[1], L + 1, 3.4, 1.2, ang, ceil); t.lifts.push({ x, z, c, s, L, H, deck })
  if (deck) terrace(t, at, ang, ceil, L, H, deck)
}
/** Level 2 of the mall: a cafe terrace on top of a shop. */
function terrace(t: Town, at: (u: number, v: number) => Pt, ang: number, ceil: number, L: number, H: number, { D, W }: { D: number; W: number }) {
  const box = (u: number, y: number, v: number, w: number, h: number, d: number, col: string, m: 'plain' | 'light' | 'glass' = 'plain') => { const p = at(u, v); t.box(p[0], y, p[1], w, h, d, col, ang, m) }
  const mid = at(L + D / 2, 0); t.solid(mid[0], mid[1], D, H - 0.2, W * 2, '#f3ede0', ang, ceil); box(L + D / 2, H - 0.2, 0, D + 0.2, 0.2, W * 2 + 0.2, '#c9a77f')
  for (const e of [1, -1]) { box(L + D / 2, 0.35, e * (W + 0.03), D - 0.8, 1.65, 0.05, '#ffe9b8', 'light'); for (let u = L + 0.4; u <= L + D; u += (D - 0.8) / 4) box(u, 0.2, e * (W + 0.05), 0.1, 1.95, 0.1, '#4a3423'); const p = at(L + D / 2, e * (W + 0.09)); t.sign('Kaya & Co.', p[0], H - 0.33, p[1], 3, 0.36, e > 0 ? -ang : Math.PI - ang, '#1f7a5a', '#fff6df') }
  // Glass railings on every open side, with a gap for the escalators
  const rail = (u: number, v: number, w: number, d: number) => { box(u, H, v, w, 1.02, d, '#b9d9e2', 'glass'); box(u, H + 1.02, v, w + 0.04, 0.06, d + 0.04, '#17191c') }
  for (const e of [1, -1]) { rail(L + D / 2, e * (W - 0.05), D, 0.04); rail(L + 0.05, e * (W + 1.55) / 2, 0.04, W - 1.55) } rail(L + D - 0.05, 0, 0.04, W * 2)
  for (const v of [-1.55, 1.55]) { const p = at(L + D - 1.1, v); t.shape(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 20), p[0], H + 0.72, p[1], '#f7f4ec'); t.cyl(p[0], H, p[1], 0.04, 0.72, '#2c3036', 0.04, 8); for (const e of [-0.72, 0.72]) { box(L + D - 1.1 + e, H + 0.4, v, 0.38, 0.06, 0.38, '#c8452f'); box(L + D - 1.1 + e * 1.24, H + 0.44, v, 0.05, 0.42, 0.38, '#c8452f') } box(L + D - 1.1, H + 0.75, v, 0.09, 0.1, 0.09, '#6a3a1c') }
  for (const e of [1, -1]) { const p = at(L + 0.55, e * (W - 0.5)); t.shape(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 14), p[0], H + 0.2, p[1], '#8f5a34'); t.pots.push({ x: p[0], z: p[1], y: H + 0.38, s: 0.5, k: 'bush' }) }
  const q = at(L + D - 0.08, 0); t.sign('Level 2', q[0], H + 1.55, q[1], 1.6, 0.4, -ang - Math.PI / 2, '#22282d', '#ffd257')
}
const planter = (t: Town, x: number, z: number, ang: number, ceil: number, tall = false) => {
  t.solid(x, z, 2.6, 0.52, 1.1, '#f7f4ec', ang, ceil); t.box(x, 0.52, z, 2.4, 0.03, 0.9, '#4b3a2b', ang); t.box(x, 0.4, z, 2.9, 0.07, 1.4, '#b98a50', ang)
  for (const k of [-0.7, 0, 0.7]) t.pots.push({ x: x + Math.cos(ang) * k, z: z + Math.sin(ang) * k, y: 0.5, s: tall && !k ? 0.95 : 0.5 + t.r() * 0.2, k: k ? 'shrub' : 'bush' })
}

function mall(t: Town, ring: Pt[]) {
  const ceil = 5.2, doors = t.hollow(ring, { h: 25, ceil, mat: 'panel', floor: '#f1e9da', doorW: 8, minEdge: 16, every: 58, color: '#f4f4f1' })
  const f = frame(ring), c = f.at((f.u0 + f.u1) / 2, (f.v0 + f.v1) / 2)
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = len(a, b); if (l < 6) return
    const n: Pt = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], P = (k: number, o: number): Pt => [a[0] + ((b[0] - a[0]) * k) / l + n[0] * o, a[1] + ((b[1] - a[1]) * k) / l + n[1] * o]
    const face = (k0: number, k1: number, y0: number, y1: number, o: number, c: string, m: 'plain' | 'louvre' | 'office' = 'plain') => t.wall(m, P(k0, o), P(k1, o), y0, y1, c)
    for (let k = 1.5; k < l - 3; k += 3) for (let y = 6.7; y < 23.5; y += 1.5) { const q = t.r(); if (q < 0.17) face(k, k + (q < 0.05 ? 3 : 1.5), y, y + 1.5, 0.06, q < 0.06 ? '#dccdb2' : q < 0.11 ? '#c9a77f' : q < 0.15 ? '#eabfa3' : '#b9bfc2') }
    if (l > 40) {
      face(l * 0.06, l * 0.36, 9, 10.5, 0.1, '#e8eaeb', 'louvre'); face(l * 0.62, l * 0.95, 15, 16.5, 0.1, '#e8eaeb', 'louvre'); face(l * 0.1, l * 0.3, 18, 21, 0.1, '#9fc4dc', 'office')
      const p = P(l / 2, 1.55); t.sign('JURONG POINT', p[0], 22.4, p[1], 24, 3.4, Math.atan2(n[0], n[1]), '#f4f4f1', '#c4202b')
    }
  })
  // Glass atrium, striped band and arched white canopy over each entrance
  for (const d of doors) {
    const s: Pt = [-d.nz, d.nx], P = (u: number, o: number): Pt => [d.x + s[0] * u + d.nx * o, d.z + s[1] * u + d.nz * o], ang = Math.atan2(s[1], s[0])
    const g = P(0, 0.7); t.box(g[0], 5.3, g[1], 15, 15, 1.2, '#dfe6ea', ang); t.wall('office', P(-7.2, 1.34), P(7.2, 1.34), 5.6, 20, '#8cc0e6', s[0] * d.nz - s[1] * d.nx > 0 ? -1 : 1)
    const q = P(0, 1.6); t.box(q[0], 8.3, q[1], 17, 1.5, 0.5, '#aeb4b8', ang); for (let y = 8.4; y < 9.8; y += 0.3) t.box(q[0] + d.nx * 0.27, y, q[1] + d.nz * 0.27, 17, 0.1, 0.06, '#5d646a', ang)
    for (let i = 0; i < 18; i++) { const A = (i / 18) * Math.PI, B = ((i + 1) / 18) * Math.PI, y = (a: number) => 4 + Math.sin(a) * 3.4, u = (a: number) => -Math.cos(a) * 9.5; for (const h of [0, 0.16]) t.quad('plain', [[...P(u(A), 0.4)], [...P(u(B), 0.4)], [...P(u(B), 7)], [...P(u(A), 7)]].map(([x, z], j) => [x, y(j === 1 || j === 2 ? B : A) + h, z]), [0, h ? 1 : -1, 0], '#f7f8f8') }
    for (const u of [-9.4, 9.4]) { const p = P(u, 6.6); t.solid(p[0], p[1], 0.35, 4.2, 0.35, '#e9ecec', ang) }
    const f = P(0, 4.4); t.flat(([[-8, -4.2], [8, -4.2], [8, 3.4], [-8, 3.4]] as Pt[]).map(([u, o]): Pt => [f[0] + s[0] * u + d.nx * o, f[1] + s[1] * u + d.nz * o]), 0.011, '#cfccc4', true, 'tile')
  }
  // Escalators up to a cafe terrace: beside the big tree, wherever there is room for them
  const mu = (f.u0 + f.u1) / 2, mv = (f.v0 + f.v1) / 2, way = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as Pt[]).map(([a, b]) => ({ at: (k: number, o = 0) => f.at(mu + a * k - b * o, mv + b * k + a * o) }))
    .find(({ at }) => [9, 25].every((k) => [-6, 6].every((o) => inside(at(k, o), ring))) && !doors.some((d) => { const q = at(17); return Math.hypot(d.x - q[0], d.z - q[1]) < 15 })), up = way?.at(17)
  const keep = [...doors.map((d) => ({ x: d.x - d.nx * 5, z: d.z - d.nz * 5, r: 11 })), { x: c[0], z: c[1], r: 17 }, ...(up ? [{ x: up[0], z: up[1], r: 13 }] : [])]
  // Double rows of shops, back to back, with walkways between
  const W = 11, D = 8, put = new Set<string>(), rows: [u: number, v: number, s: number][] = []; let k = 0
  for (let v = f.v0 + 13; v < f.v1 - 6; v += D * 2 + 8) for (let u = f.u0 + 10, col = 0; u < f.u1 - 6; u += W, col++) {
    if (col % 5 === 4) { u -= W - 7; continue }
    for (const s of [1, -1]) {
      const p = f.at(u, v + (s * D) / 2), corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as Pt[]).map(([a, b]) => f.at(u + a * (W / 2 + 0.8), v + (s * D) / 2 + b * (D / 2 + 2.5)))
      if (!corners.every((q) => inside(q, ring)) || keep.some((q) => Math.hypot(q.x - p[0], q.z - p[1]) < q.r)) continue
      const g = f.at(0, s), o = f.at(0, 0); shop(t, p[0], p[1], W, D, g[0] - o[0], g[1] - o[1], k++ * 7, ceil); rows.push([u, v, s]); put.add([Math.round(u), Math.round(v), s].join())
    }
  }
  // Posters on the end walls, and everything that hangs over or stands in the walkways
  const E = f.at(1, 0), O = f.at(0, 0), along = Math.atan2(E[0] - O[0], E[1] - O[1]); let ad = 0
  for (const [u, v, s] of rows) for (const e of [1, -1]) if (!put.has([Math.round(u + e * W), Math.round(v), s].join())) for (const q of [-1.9, 1.9]) { const p = f.at(u + e * (W / 2 + 0.16), v + s * (D / 2 + q * 0.95)); poster(t, p[0], p[1], along + (e < 0 ? Math.PI : 0), ad++) }
  const clear = (p: Pt, m: number) => inside(p, ring) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => inside([p[0] + a, p[1] + b], ring)), openAt = (p: Pt, r = 0) => clear(p, 4) && !doors.some((d) => Math.hypot(d.x - p[0], d.z - p[1]) < 8 + r) && Math.hypot(p[0] - c[0], p[1] - c[1]) > 13 && !(up && Math.hypot(p[0] - up[0], p[1] - up[1]) < 9)
  for (let v = f.v0 + 25; v < f.v1 - 8; v += D * 2 + 8) for (let u = f.u0 + 5, i = 0; u < f.u1 - 4; u += 5.5, i++) {
    const p = f.at(u, v); if (!clear(p, 3)) continue
    for (const e of [-1, 1]) { const q = f.at(u, v + e * 3.3); t.box(q[0], ceil - 0.05, q[1], 5.5, 0.04, 0.22, '#fff0cf', f.ang, 'light'); const g = f.at(u, v + e * 2.6); t.box(g[0], 0.013, g[1], 5.5, 0.012, 0.5, '#b8926a', f.ang) }
    if (i % 2) { // gold thread, baubles and a star
      const h = 0.7 + t.r() * 0.5; for (const [du, dv, k2, col] of [[0, 0, 0.3, '#ffd45e'], [-0.7, 0.4, 0.2, '#d8323a'], [0.6, -0.5, 0.17, '#f6f1e4'], [0.3, 0.8, 0.14, '#2f8f63']] as const) { const b = f.at(u + du, v + dv), y = ceil - h - k2 * 1.4; t.cyl(b[0], y, b[1], 0.012, ceil - y, '#d9c17a', 0.012, 4); t.shape(new THREE.SphereGeometry(k2, 14, 10), b[0], y, b[1], col, [0, 0, 0], [1, 1, 1], col === '#ffd45e' ? 'light' : 'plain') }
    } else if (openAt(p)) { if (i % 4) planter(t, p[0], p[1], f.ang, ceil, true); else { const q = f.at(u, v); t.solid(q[0], q[1], 0.5, 2.5, 1.7, '#2c3036', f.ang, ceil); for (const e of [0, Math.PI]) poster(t, q[0] + Math.sin(along + e) * 0.22, q[1] + Math.cos(along + e) * 0.22, along + e, ad++, 1.3, 1.5, 2.1) } }
  }
  if (way) { const p = way.at(12), q = way.at(20); escalators(t, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]), ceil, { D: 5.4, W: 2.7 }) }
  { // striped rug, ring of planters and a ceiling halo around the big tree
    const disc = (r: number): Pt[] => [...Array(40)].map((_, i) => [c[0] + Math.cos(i * 0.157) * r, c[1] + Math.sin(i * 0.157) * r]); t.flat(disc(7.4), 0.02, '#b3232b'); t.flat(disc(7), 0.024, '#f4e6c8'); t.flat(disc(4.4), 0.028, '#0f7b5f')
    for (const r of [3.4, 6.4]) for (let i = 0; i < 40; i++) { const a = i * 0.157; t.box(c[0] + Math.cos(a) * r, ceil - 0.09, c[1] + Math.sin(a) * r, 0.12, 0.05, r * 0.158, '#ffe9b0', a, 'light') }
  }
  christmasTree(t, c[0], c[1], 4.7, ceil)
  for (let i = 0; i < 6; i++) { const a = i * 1.047; t.table(c[0] + Math.cos(a) * 9, c[1] + Math.sin(a) * 9, '#f6efe0', ceil, '#2f7f86') }
  return { centre: c, doors }
}

function library(t: Town, ring: Pt[]) {
  const ceil = 5, doors = t.hollow(ring, { h: 17, ceil, mat: 'board', color: '#e3dbca', floor: '#d3b995', minEdge: 12, every: 40 }), f = frame(ring)
  const keep = doors.map((d) => ({ x: d.x - d.nx * 3, z: d.z - d.nz * 3, r: 7 }))
  for (let v = f.v0 + 5, row = 0; v < f.v1 - 3; v += 4.2, row++) for (let u = f.u0 + 6; u < f.u1 - 5; u += 9) {
    const p = f.at(u, v)
    if (![[-4, -1.5], [4, -1.5], [4, 1.5], [-4, 1.5]].every(([a, b]) => inside(f.at(u + a, v + b), ring)) || keep.some((q) => Math.hypot(q.x - p[0], q.z - p[1]) < q.r)) continue
    if (row % 4 === 3) { t.table(p[0], p[1], '#f0e2c4', ceil, '#3f7d5a'); continue }
    t.solid(p[0], p[1], 6.4, 2.1, 0.7, '#8a5f38', f.ang, ceil)
    for (const s of [1, -1]) for (const y of [0.25, 0.85, 1.45]) for (let k = -3; k < 3; k += 0.2) { const b = f.at(u + k, v + 0.33 * s), h = 0.34 + t.r() * 0.13; t.box(b[0], y, b[1], 0.16, h, 0.12, pick(t.r, GOODS), f.ang) }
  }
  ring.forEach((a, i) => { // tall window strips and a colonnade under a deep white eave
    const b = ring[(i + 1) % ring.length], l = len(a, b); if (l < 9) return
    const n: Pt = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], P = (k: number, o: number): Pt => [a[0] + ((b[0] - a[0]) * k) / l + n[0] * o, a[1] + ((b[1] - a[1]) * k) / l + n[1] * o], ang = Math.atan2(b[1] - a[1], b[0] - a[0])
    for (let k = 2; k < l - 3; k += 6) { t.wall('office', P(k, 0.08), P(k + 2.6, 0.08), 8.4, 15, '#b9d2dc'); if (!doors.some((d) => Math.hypot(d.x - P(k - 0.6, 0)[0], d.z - P(k - 0.6, 0)[1]) < 5)) { const c = P(k - 0.6, 1.5); t.cyl(c[0], 0, c[1], 0.26, 16.4, '#f4f3ef', 0.26, 14); t.block(c[0], c[1], 0.6, 0.6, 5) } }
    const m = P(l / 2, 1); t.box(m[0], 16.4, m[1], l + 1.6, 0.5, 2.6, '#f4f3ef', ang)
  })
  for (const d of doors) t.sign('JURONG WEST LIBRARY', d.x + d.nx * 0.5, 7, d.z + d.nz * 0.5, 13, 1.7, Math.atan2(d.nx, d.nz), '#e3dbca', '#a02c2c')
  return doors
}

function station(t: Town, ring: Pt[], code: string) {
  const id = t.id, ceil = 5.2, f = frame(ring), doors = t.hollow(ring, { h: 8.3, ceil, mat: 'panel', color: id === 'lakeside' ? '#d5d3cc' : '#ece7da', floor: '#dcdad3', minEdge: 9, every: 30, doorW: 6.5, trim: id === 'chinesegarden' ? '#8c3430' : '#b9bdbd' })
  const at = (u: number, v: number) => f.at(u, v), U = f.u1 - f.u0, vm = (f.v0 + f.v1) / 2, half = (f.v1 - f.v0) / 2, o = at(0, 0), e = at(0, 1), nx = e[0] - o[0], nz = e[1] - o[1]
  /** Roof slope running the length of the station: from (v0, y0) up to (v1, y1). */
  const slope = (u0: number, u1: number, v0: number, y0: number, v1: number, y1: number, c: string, in0 = 0, in1 = 0) => {
    const l = Math.hypot(v1 - v0, y1 - y0), s = v1 > v0 ? -1 : 1, k = (y1 - y0) / l, P = (u: number, v: number, y: number): [number, number, number] => { const p = at(u, v); return [p[0], y, p[1]] }, rib = (u1 - u0) / 12
    for (const [m, d, col] of [['seam', 0, c], ['plain', -0.14, '#d9d5ca']] as const) t.quad(m, [P(u0 + in0, v0, y0 + d), P(u1 - in0, v0, y0 + d), P(u1 - in1, v1, y1 + d), P(u0 + in1, v1, y1 + d)], [nx * s * k * (d ? -1 : 1), (Math.abs(v1 - v0) / l) * (d ? -1 : 1), nz * s * k * (d ? -1 : 1)], col, [[0, 0], [rib, 0], [rib, l / 3], [0, l / 3]])
  }
  const end = (u: number, v0: number, v1: number, y0: number, y1: number, c: string) => { const a = at(u, v0), b = at(u, v1), m = at(u, (v0 + v1) / 2), q = at(1, 0), s = u > (f.u0 + f.u1) / 2 ? 1 : -1; t.quad('plain', [[a[0], y0, a[1]], [b[0], y0, b[1]], [m[0], y1, m[1]], [m[0], y1, m[1]]], [(q[0] - o[0]) * s, 0, (q[1] - o[1]) * s], c) }
  const post = (u: number, v: number, y0: number, y1: number, r: number, c: string) => { const p = at(u, v); t.cyl(p[0], y0, p[1], r, y1 - y0, c, r, 12) }
  const L0 = f.u0 - 2, L1 = f.u1 + 2
  if (id === 'boonlay') { // long brick-red pitched roof with a raised ridge
    const c = '#a5553c'; for (const s of [-1, 1]) { slope(L0, L1, vm + s * (half + 2.6), 11.9, vm + s * 2.4, 16.1, c); slope(L0 + 3, L1 - 3, vm + s * 3.6, 16.6, vm, 18.4, c); const g = at((f.u0 + f.u1) / 2, vm + s * 2.5); t.box(g[0], 15.9, g[1], U, 0.9, 0.1, '#e9e6dc', f.ang) }
    for (const u of [L0 + 0.4, L1 - 0.4]) { end(u, vm - half - 2.4, vm + half + 2.4, 11.9, 17.2, '#e9e2d2'); end(u, vm - 3.4, vm + 3.4, 16.6, 18.3, '#e9e2d2') }
    for (let u = f.u0 + 2; u < f.u1; u += 8) for (const s of [-1, 1]) post(u, vm + s * half, 0, 12.3, 0.4, '#e9e4d6')
  } else if (id === 'lakeside') { // low curved roof over bare concrete
    const N = 14, y = (k: number) => 11.4 + Math.sin(k * Math.PI) ** 0.8 * 4.4; for (let i = 0; i < N; i++) slope(L0, L1, vm - half - 2.4 + ((half * 2 + 4.8) * i) / N, y(i / N), vm - half - 2.4 + ((half * 2 + 4.8) * (i + 1)) / N, y((i + 1) / N), i === 6 || i === 7 ? '#c7d9df' : '#5a4a46')
    for (let u = f.u0 + 2; u < f.u1; u += 9) for (const s of [-1, 1]) { const p = at(u, vm + s * half); t.box(p[0], 0, p[1], 1, 11.8, 0.8, '#bdb9ae', f.ang) }
    const d = doors[0]; if (d) for (let i = 0; i < 14; i++) t.bike(d.x + d.nx * 3.4 - d.nz * (7 + i * 0.62), d.z + d.nz * 3.4 + d.nx * (7 + i * 0.62), Math.atan2(d.nz, d.nx), pick(t.r, ['#b8322b', '#2f5f9a', '#33383d', '#d8d8d4', '#3f7d5a', '#e0a32a']))
  } else { // three tiers of maroon roof on cream columns
    const c = '#7d2f2c'
    for (const [k, y0, y1, inset] of [[1.15, 11.4, 14, 0], [0.72, 14.6, 17, 6], [0.34, 17.5, 19.6, 13]] as const) for (const s of [-1, 1]) { const v0 = vm + s * (half * k + 2.2), v1 = vm + s * half * k * 0.42; for (let j = 0; j < 4; j++) { const q = (n: number) => n / 4, y = (n: number) => y0 + (y1 - y0) * q(n) ** 1.7; slope(L0 + inset, L1 - inset, v0 + (v1 - v0) * q(j), y(j), v0 + (v1 - v0) * q(j + 1), y(j + 1), c, j * 0.5, (j + 1) * 0.5) } const g = at((f.u0 + f.u1) / 2, vm + s * (half * k + 2.2)); t.box(g[0], y0 - 0.25, g[1], L1 - L0 - inset * 2, 0.3, 0.12, '#d9b45a', f.ang); const w = at((f.u0 + f.u1) / 2, v1); t.box(w[0], y1 - 0.4, w[1], U - inset * 2 - 6, 1.2, 0.1, '#efe6d2', f.ang) }
    slope(L0 + 14, L1 - 14, vm - half * 0.15, 19.5, vm, 20.1, c); slope(L0 + 14, L1 - 14, vm + half * 0.15, 19.5, vm, 20.1, c)
    for (let u = f.u0 + 2; u < f.u1; u += 6) for (const s of [-1, 1]) { post(u, vm + s * half, 0, 11.5, 0.45, '#efe4c8'); if (u + 6 < f.u1) { const p = at(u + 3, vm + s * (half + 0.1)); for (const y of [9.7, 10.2]) t.box(p[0], y, p[1], 6, 0.08, 0.08, '#b0302a', f.ang) } }
  }
  for (const v of [f.v0 + 0.2, f.v1 - 0.2]) { const p = at((f.u0 + f.u1) / 2, v); t.box(p[0], 8.3, p[1], U, 1.3, 0.25, '#ece8dd', f.ang) }
  for (const d of doors) {
    t.sign(`${t.data.name}  ${code}`, d.x + d.nx * 0.4, 6.7, d.z + d.nz * 0.4, 12, 1.5, Math.atan2(d.nx, d.nz), '#0a7a42', '#ffffff')
    const x = d.x + d.nx * 4.5 - d.nz * 6, z = d.z + d.nz * 4.5 + d.nx * 6, a = Math.atan2(d.nx, d.nz) // tall white totem
    t.solid(x, z, 1.1, 4.6, 0.35, '#f7f7f5', -a); for (const [k, h] of [[code, 3.9], ['MRT', 3.2]] as const) for (const s of [1, -1]) t.sign(k, x + d.nx * 0.18 * s, h, z + d.nz * 0.18 * s, 1, 0.5, s > 0 ? a : a + Math.PI, k === 'MRT' ? '#f7f7f5' : '#0a7a42', k === 'MRT' ? '#c4202b' : '#fff')
  }
  // Fare gates across the hall
  const mid = (f.u0 + f.u1) / 2, line: number[] = []
  for (let v = f.v0 + 1.5; v < f.v1 - 1; v += 1.7) { const p = at(mid, v); if (inside(p, ring) && !doors.some((d) => Math.hypot(d.x - p[0], d.z - p[1]) < 5)) line.push(v) }
  for (const v of line) { const p = at(mid, v); t.solid(p[0], p[1], 1.7, 1.05, 0.35, '#3f4a4d', f.ang, ceil); t.box(p[0], 1.05, p[1], 0.5, 0.05, 0.3, '#5fe08a', f.ang, 'light') }
  for (let i = 0; i < 4; i++) { const p = at(mid - 9 + i * 1.6, f.v0 + 1.6); if (inside(p, ring) && !doors.some((d) => Math.hypot(d.x - p[0], d.z - p[1]) < 5)) { t.solid(p[0], p[1], 1.1, 2, 0.8, '#0a7a42', f.ang, ceil); t.box(p[0], 1.1, p[1], 0.7, 0.6, 0.86, '#bfe9ff', f.ang, 'light') } }
  // Escalators to the platform, guide strips, line-map panels, a service counter, benches and lit posters
  const okay = (p: Pt, r = 4) => [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => inside([p[0] + a, p[1] + b], ring)) && !doors.some((d) => Math.hypot(d.x - p[0], d.z - p[1]) < 6), face = Math.atan2(at(1, 0)[0] - o[0], at(1, 0)[1] - o[1]); let ad = 3; const ways: Pt[] = []
  for (const e of [-1, 1]) for (const k of [0.3, 0.7]) { const p = at(mid + e * 9, f.v0 + (f.v1 - f.v0) * k), q = at(mid + e * 19, f.v0 + (f.v1 - f.v0) * k); if (okay(p, 3) && okay(q, 3)) { ways.push(at(mid + e * 13.5, f.v0 + (f.v1 - f.v0) * k)); escalators(t, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]), ceil) } }
  const strip = (a: Pt, b: Pt) => t.box((a[0] + b[0]) / 2, 0.013, (a[1] + b[1]) / 2, len(a, b), 0.012, 0.32, '#e8b92f', Math.atan2(b[1] - a[1], b[0] - a[0])), hub = (f.v0 + f.v1) / 2
  strip(at(f.u0 + 4, hub), at(f.u1 - 4, hub))
  for (const d of doors) { const k = (d.x - o[0]) * (at(1, 0)[0] - o[0]) + (d.z - o[1]) * (at(1, 0)[1] - o[1]); if (k > f.u0 + 3 && k < f.u1 - 3) strip([d.x, d.z], at(k, hub)) }
  for (let u = f.u0 + 10, i = 0; u < f.u1 - 8; u += 13, i++) if (Math.abs(u - mid) > 7) for (const e of [-1, 1]) {
    const p = at(u, hub + e * half * 0.42); if (!okay(p, 3) || ways.some((q) => len(p, q) < 8)) continue
    if ((i + (e > 0 ? 1 : 0)) % 2) { t.solid(p[0], p[1], 0.3, 2.5, 1.7, '#2c3036', f.ang, ceil); for (const s of [0, Math.PI]) poster(t, p[0] + Math.sin(face + s) * 0.13, p[1] + Math.cos(face + s) * 0.13, face + s, ad++, 1.32, 1.5, 2.1) }
    else { t.box(p[0], 0.42, p[1], 2.2, 0.08, 0.55, '#c98f52', f.ang); t.box(p[0], 0, p[1], 1.6, 0.42, 0.3, '#8d979a', f.ang); t.block(p[0], p[1], 2.2, 0.6, 0.6, f.ang, ceil) }
  }
  for (const e of [-1, 1]) { const p = at(mid + e * 5, hub), a = face + (e > 0 ? 0 : Math.PI); t.box(p[0], 3.55, p[1], 0.24, 0.95, 4.2, '#15181d', f.ang); for (const s of [0, Math.PI]) { const x = p[0] + Math.sin(a + s) * 0.13, z = p[1] + Math.cos(a + s) * 0.13; t.sign('Pasir Ris   2 min', x, 4.25, z, 3.9, 0.38, a + s, '#15181d', '#ffb43a'); t.sign('Tuas Link   4 min', x, 3.8, z, 3.9, 0.38, a + s, '#15181d', '#ffb43a') } }
  { const p = at(mid - 1, f.v1 - 3.4); if (okay(p, 2.6)) { t.solid(p[0], p[1], 5, 1.1, 2.6, '#0a7a42', f.ang, ceil); t.box(p[0], 1.1, p[1], 5, 1.7, 2.6, '#cfe6ea', f.ang, 'glass'); t.box(p[0], 2.8, p[1], 5.3, 0.55, 2.9, '#f7f7f5', f.ang); const q = at(mid - 1, f.v1 - 4.9); t.sign('Passenger Service', q[0], 3.08, q[1], 4.4, 0.44, Math.atan2(-nx, -nz), '#f7f7f5', '#0a7a42') } }
  const g = at(mid - 3, line.length ? line[line.length >> 1] : (f.v0 + f.v1) / 2); t.gate = { x: g[0], z: g[1] }
  return { f, doors, hall: at(mid - 15, hub), best: (toward: Pt) => [...doors].sort((a, b) => Math.hypot(a.x - toward[0], a.z - toward[1]) - Math.hypot(b.x - toward[0], b.z - toward[1]))[0] }
}

/** Open-sided food centre: stalls along both long edges, tables between. Returns a spot in front of each stall. */
function hawker(t: Town, x: number, z: number, ang: number, L: number, title: string, stalls: [string, string, string][]) {
  const D = 24, c = Math.cos(ang), s = Math.sin(ang), at = (u: number, v: number): Pt => [x + u * c - v * s, z + u * s + v * c], ceil = 5, fronts: Pt[] = []
  const rect = (m: number): Pt[] => [at(-L / 2 - m, -D / 2 - m), at(L / 2 + m, -D / 2 - m), at(L / 2 + m, D / 2 + m), at(-L / 2 - m, D / 2 + m)]
  t.keep.push({ x, z, r: L / 2 + 5 }); t.aprons.push(rect(5)); t.mark(rect(1), 0, ceil); t.flat(rect(1.5), 0.012, '#b9b5ac', true, 'tile'); t.flat(rect(0), 0.018, '#e6ddc9', true, 'tile')
  t.flat(rect(1.5), ceil, '#d8d5cc', false, 'light')
  for (const e of [-1, 1]) { const a = [at(-L / 2 - 2, e * (D / 2 + 2)), at(L / 2 + 2, e * (D / 2 + 2)), at(L / 2 + 2, 0), at(-L / 2 - 2, 0)], o = at(0, 0), n = at(0, e); t.quad('seam', [[a[0][0], ceil, a[0][1]], [a[1][0], ceil, a[1][1]], [a[2][0], ceil + 4.2, a[2][1]], [a[3][0], ceil + 4.2, a[3][1]]], [(n[0] - o[0]) * 0.3, 0.95, (n[1] - o[1]) * 0.3], '#a5553c', [[0, 0], [L / 12, 0], [L / 12, 4], [0, 4]]) }
  for (const e of [-1, 1]) { const p = at(e * (L / 2 + 2), 0), a = at(e * (L / 2 + 2), -D / 2 - 2), b = at(e * (L / 2 + 2), D / 2 + 2); t.quad('plain', [[a[0], ceil, a[1]], [b[0], ceil, b[1]], [p[0], ceil + 4.2, p[1]], [p[0], ceil + 4.2, p[1]]], [c * e, 0, s * e], '#f1ede2'); t.sign(title, p[0] + c * e * 0.1, ceil + 1.1, p[1] + s * e * 0.1, 15, 1.7, Math.atan2(c * e, s * e), '#b3261e', '#fff8e6') }
  const n = Math.floor((L - 4) / 5.2)
  let k = 0
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
    const [name, bg, fg] = stalls[k++ % stalls.length], u = -L / 2 + 4.6 + i * 5.2, v = e * (D / 2 - 1.8), p = at(u, v), f = at(u, v - e * 1.9), face = Math.atan2(s * e, -c * e)
    t.solid(p[0], p[1], 4.9, ceil, 0.25, '#e6ddca', ang, ceil); const w = at(u - 2.5, v - e * 0.9); t.solid(w[0], w[1], 0.18, ceil, 3.4, '#f1e8d6', ang, ceil)
    t.solid(f[0], f[1], 4.4, 1.08, 0.75, '#c9ced0', ang, ceil); const g = at(u, v - e * 2.3); t.box(g[0], 0, g[1], 4.4, 1, 0.06, bg, ang)
    const b = at(u, v - e * 2.2); t.box(b[0], 3.1, b[1], 4.9, 1.15, 0.3, bg, ang); const q = at(u, v - e * 2.4); t.sign(name, q[0], 3.68, q[1], 4.6, 0.86, face, bg, fg)
    for (let j = 0; j < 6; j++) { const r = at(u - 1.7 + j * 0.65, v - e * 1.9); if (j % 2) t.cyl(r[0], 1.08, r[1], 0.2, 0.3, '#aab0b4', 0.22); else t.box(r[0], 1.08, r[1], 0.4, 0.45, 0.4, pick(t.r, ['#c98a3a', '#e6c26a', '#a8442f', '#f3ead8', '#6f9a45']), ang) }
    const m = at(u, v - e * 0.16); t.box(m[0], 2, m[1], 3.4, 0.8, 0.05, '#ffedc4', ang, 'light')
    fronts.push(at(u, v - e * 3.6))
  }
  for (let u = -L / 2 + 5; u < L / 2 - 3; u += 5.4) for (const v of [-3, 3]) { const p = at(u, v); t.table(p[0], p[1], '#f3e3c3', ceil, pick(t.r, ['#d8503f', '#2f7f86', '#e6a92f'])); if (t.r() < 0.7) t.cyl(p[0] + 0.2, 0.78, p[1], 0.14, 0.09, '#f7f3e4', 0.18) }
  for (let u = -L / 2 + 8; u < L / 2; u += 11) { const p = at(u, 0); t.cyl(p[0], ceil - 0.8, p[1], 0.05, 0.8, '#8d979a'); for (let j = 0; j < 4; j++) t.box(p[0] + Math.cos(j * 1.571) * 0.8, ceil - 0.85, p[1] + Math.sin(j * 1.571) * 0.8, 1.4, 0.04, 0.24, '#b98a50', j * 1.571) }
  for (const u of [-L / 2, L / 2]) for (const v of [-D / 2, D / 2]) { const p = at(u, v); t.solid(p[0], p[1], 0.6, ceil, 0.6, '#e6e2d8', ang, ceil); t.box(p[0], 0, p[1], 0.66, 1.3, 0.66, '#8f2f22', ang) }
  for (let u = -L / 2 + 5; u < L / 2; u += 7) for (const v of [-6, 0, 6]) { const p = at(u, v); t.box(p[0], ceil - 0.12, p[1], 2.4, 0.08, 0.22, '#fffaf0', ang, 'light') }
  return { fronts, at }
}

export function busBody(add: (x: number, y: number, z: number, w: number, h: number, d: number, c: string, light?: boolean) => void) {
  const G = '#5fae3c', K = '#23272b' // x is forward
  add(0, 0.35, 1.22, 11.4, 0.95, 0.1, G); add(0, 0.35, -1.22, 11.4, 0.95, 0.1, G)
  for (const z of [1.2, -1.2]) { add(0, 1.3, z, 11.4, 1.1, 0.06, K); add(0, 2.4, z, 11.4, 0.5, 0.12, G); add(0, 2.9, z, 11.4, 1.05, 0.06, K); add(0, 3.95, z, 11.4, 0.3, 0.12, G) }
  add(0, 4.2, 0, 11.4, 0.12, 2.5, '#eef2ea'); add(0, 2.45, 0, 11.3, 0.1, 2.4, '#d9ded4'); add(0, 0.25, 0, 11.4, 0.12, 2.4, '#6b7074')
  add(-5.7, 0.3, 0, 0.1, 4, 2.5, G); add(5.7, 0.3, 0, 0.1, 1, 2.5, G); add(5.7, 1.3, 0, 0.06, 1.25, 2.4, K); add(5.7, 2.55, 0, 0.1, 0.45, 2.5, '#ffb52e', true); add(5.7, 3, 0, 0.06, 1, 2.4, K)
  for (const z of [0.85, -0.85]) { add(5.77, 0.6, z, 0.06, 0.22, 0.4, '#fff6dc', true); add(-5.77, 0.7, z, 0.06, 0.3, 0.25, '#e2342c', true) }
}

function interchange(t: Town, x: number, z: number, ang: number) {
  const c = Math.cos(ang), s = Math.sin(ang), at = (u: number, v: number): Pt => [x + u * c - v * s, z + u * s + v * c], rect = (a: number, b: number): Pt[] => [at(-a, -b), at(a, -b), at(a, b), at(-a, b)]
  t.keep.push({ x, z, r: 30 }); t.aprons.push(rect(33, 16)); t.flat(rect(30, 13), 0.01, '#55575b'); t.flat(rect(28, 3.2), 0.016, '#c9c6bd', true, 'tile')
  t.mark(rect(28, 4), 0, 5.6); const m = at(0, 0); t.box(m[0], 5.6, m[1], 57, 0.35, 9, '#4d86b4', ang); t.box(m[0], 5.5, m[1], 56, 0.1, 8.4, '#dfe2e2', ang)
  for (let u = -26; u <= 26; u += 8.6) { const p = at(u, 0); t.solid(p[0], p[1], 0.5, 5.6, 0.5, '#eceeed', ang, 5.6); const b = at(u + 4, 0); if (u < 24) { t.box(b[0], 0.42, b[1], 4, 0.1, 0.6, '#c98f52', ang); t.block(b[0], b[1], 4, 0.6, 0.6, ang, 5.6) } }
  for (const e of [-1, 1]) { const p = at(0, e * 4.5); t.sign('BOON LAY BUS INTERCHANGE', p[0], 5.05, p[1], 24, 1.1, Math.atan2(-s * e, c * e), '#1f4f8c', '#ffffff') }
  // Two buses parked with their doors open: walk in through the middle
  for (const [u, e, no] of [[-13, 1, '99'], [13, 1, '179'], [0, -1, '241']] as [number, number, string][]) {
    const o = at(u, e * 6.6), a = ang + (e < 0 ? Math.PI : 0), C = Math.cos(a), S = Math.sin(a), P = (px: number, pz: number): Pt => [o[0] + px * C - pz * S, o[1] + px * S + pz * C]
    busBody((bx, y, bz, w, h, d, col, light) => {
      if (bz < -1 && w > 11 && y < 2.4 && h > 0.5) { for (const q of [-3.65, 3.65]) { const p = P(bx + q, bz); t.box(p[0], y, p[1], 4.1, h, d, col, a, col === '#23272b' ? 'glass' : 'plain') } return } // doorway on the kerb side
      const p = P(bx, bz); t.box(p[0], y, p[1], w, h, d, col, a, light ? 'light' : col === '#23272b' ? 'glass' : 'plain')
    })
    for (const [bx, bz, w, d] of [[0, 1.2, 11.4, 0.4], [-5.7, 0, 0.4, 2.6], [5.4, 0, 1, 2.6], [-3.8, -1.2, 3.8, 0.4], [3.8, -1.2, 3.8, 0.4]]) { const p = P(bx, bz); t.block(p[0], p[1], w, d, 4.2, a) }
    t.mark(([[-5.4, -1], [4.9, -1], [4.9, 1], [-5.4, 1]] as Pt[]).map(([q, r]) => P(q, r)), 0, 2.45)
    for (let q = -4.6; q < 4; q += 1.15) for (const r of q > -2 && q < 2 ? [0.8] : [0.8, -0.8]) { const p = P(q, r); t.box(p[0], 0.4, p[1], 0.5, 0.45, 0.75, '#c9553a', a); const b = P(q - 0.24, r); t.box(b[0], 0.85, b[1], 0.1, 0.6, 0.75, '#d8714a', a); t.block(p[0], p[1], 0.5, 0.6, 0.6, a, 2.45) }
    for (const q of [-3.6, 3.6]) for (const r of [1.05, -1.05]) { const p = P(q, r); t.shape(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 16), p[0], 0.5, p[1], '#1b1c1f', [Math.PI / 2, -a, 0]) }
    const n = P(5.78, 0); t.sign(no, n[0], 2.78, n[1], 1.8, 0.42, Math.atan2(C, S), '#1b1c1f', '#ffb52e')
  }
}

function dragonPlayground(t: Town, x: number, z: number) {
  const O = '#e07b3e', T = '#c4482f'; t.keep.push({ x, z, r: 13 })
  t.shape(new THREE.CylinderGeometry(11, 11, 0.02, 40), x, 0.012, z, '#e6cd96')
  // Tiled head
  t.solid(x - 5, z, 1.6, 3.4, 2, O); t.box(x - 5.6, 2.4, z, 3.6, 1.7, 1.9, O); t.box(x - 7.1, 2.5, z, 0.9, 0.55, 1.6, T); t.box(x - 5.2, 4.1, z, 1.8, 0.5, 1.5, T)
  for (const s of [1, -1]) { t.shape(new THREE.SphereGeometry(0.38, 16, 12), x - 6, 3.5, z + s * 0.92, '#fffaf0'); t.shape(new THREE.SphereGeometry(0.2, 12, 10), x - 6.15, 3.5, z + s * 1.2, '#1b1b1b'); t.shape(new THREE.ConeGeometry(0.22, 1.1, 8), x - 4.7, 5, z + s * 0.55, '#f0b429', [0, 0, -0.4]) }
  // Spine hoops
  for (let i = 0; i < 9; i++) { const y = 2.3 - Math.sin(i * 0.5) * 0.5; t.shape(new THREE.TorusGeometry(1.15, 0.09, 8, 20, Math.PI), x - 3.4 + i * 0.95, y - 1.1, z, i % 2 ? '#2f7f86' : '#f0b429', [Math.PI / 2 - Math.PI / 2, Math.PI / 2, 0]); t.shape(new THREE.ConeGeometry(0.26, 0.6, 4), x - 3.4 + i * 0.95, y + 0.3, z, T) }
  t.box(x + 0.6, 1.02, z, 8.6, 0.14, 1.5, '#8fb0a8'); t.shape(new THREE.BoxGeometry(4.4, 0.12, 1.2), x + 6.2, 0.6, z, '#f0b429', [0, 0, -0.28]); t.block(x + 0.6, z, 8.6, 1.5, 1.1); t.block(x + 6, z, 4, 1.2, 0.8)
  t.sign('DRAGON PLAYGROUND', x, 1.5, z + 11.5, 6, 0.8, 0, '#c4482f', '#fff3d6', true); t.solid(x - 2.4, z + 11.5, 0.14, 1.2, 0.14, '#6a4a2a'); t.solid(x + 2.4, z + 11.5, 0.14, 1.2, 0.14, '#6a4a2a')
}

function pagoda(t: Town, x: number, z: number, tiers: number, R: number, H: number) {
  t.keep.push({ x, z, r: R * 3, green: true }); const A = Math.PI / 4, P = (a: number, r: number, y: number): [number, number, number] => [x + Math.sin(a) * r, y, z + Math.cos(a) * r]
  const oct = (r: number): Pt[] => Array.from({ length: 8 }, (_, k): Pt => [x + Math.sin(k * A) * r, z + Math.cos(k * A) * r])
  /** Tiled roof skirt that sweeps out and lifts at the corners. */
  const skirt = (r0: number, y0: number, r1: number, y1: number, lift: number, c: string) => {
    const at = (k: number, i: number, j: number) => { const s = i / 6, v = j / 5, e = Math.abs(s * 2 - 1) ** 3, a = k * A + s * A, flat = Math.cos(A / 2) / Math.cos((s - 0.5) * A), r = (r0 + (r1 - r0) * v) * flat * (1 + e * 0.07 * v); return P(a, r, y0 + (y1 - y0) * v ** 0.62 + e * lift * v * v) }
    for (let k = 0; k < 8; k++) for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { const a = k * A + ((i + 0.5) / 6) * A, q = [at(k, i, j), at(k, i + 1, j), at(k, i + 1, j + 1), at(k, i, j + 1)]; t.quad('seam', q, [Math.sin(a) * 0.55, 0.83, Math.cos(a) * 0.55], c, [[i / 12, j / 5], [(i + 1) / 12, j / 5], [(i + 1) / 12, (j + 1) / 5], [i / 12, (j + 1) / 5]]); if (j === 4) t.quad('plain', [q[3], q[2], [q[2][0], q[2][1] - 0.2, q[2][2]], [q[3][0], q[3][1] - 0.2, q[3][2]]], [Math.sin(a), 0, Math.cos(a)], '#e8c98a') }
    t.flat(oct(r1 * 0.98), y1 + 0.02, '#e9d9c0', false)
    for (let k = 0; k < 8; k++) { const p = P(k * A, r1 * 1.05, y1 + lift - 0.42); t.shape(new THREE.SphereGeometry(0.2, 9, 7), ...p, '#ff8a4a', [0, 0, 0], [1, 1.2, 1], 'light') }
  }
  const rail = (r: number, y: number, c: string, h: number) => { for (let k = 0; k < 8; k++) { const a = P(k * A, r, 0), b = P((k + 1) * A, r, 0), l = Math.hypot(b[0] - a[0], b[2] - a[2]), g = Math.atan2(b[2] - a[2], b[0] - a[0]), m: Pt = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2]; for (const u of [0.42, 1]) t.box(m[0], y + h * u - 0.08, m[1], l, 0.09, 0.09, c, g); const n = Math.round(l / 0.9); for (let i = 0; i <= n; i++) t.box(a[0] + ((b[0] - a[0]) * i) / n, y, a[2] + ((b[2] - a[2]) * i) / n, 0.1, h + (i % n ? 0 : 0.2), 0.1, c, g) } }
  t.cyl(x, 0, z, R * 2.35, 0.5, '#7ea04e', R * 2.1, 32); t.cyl(x, 0.5, z, R * 1.75, 0.8, '#e9e6dc', R * 1.75, 8); t.cyl(x, 1.3, z, R * 1.42, 0.7, '#f3f1ea', R * 1.42, 8); rail(R * 1.68, 1.3, '#f6f4ee', 0.8); t.mark(oct(R * 2.2), 0.7)
  for (let i = 0; i < 17; i++) { const a = i * 1.31, d = R * (1.95 + t.r() * 0.45); t.rock(x + Math.sin(a) * d, z + Math.cos(a) * d, 0.5 + t.r() * 0.8) }
  for (let i = 0; i < 6; i++) t.box(x + Math.sin(0.39) * (R * 1.75 + 0.3 + i * 0.35), 0.3, z + Math.cos(0.39) * (R * 1.75 + 0.3 + i * 0.35), 3.4, 1 - i * 0.16, 0.4, '#efece3', -0.39)
  let y = 2
  for (let i = 0; i < tiers; i++) {
    const r = R * (1 - i * 0.078), h = H * (1 - i * 0.03), m = r * Math.cos(A / 2)
    t.cyl(x, y, z, r, h, '#f8f6f0', r, 8)
    for (let k = 0; k < 8; k++) {
      const a = k * A + A / 2, b = k * A, S = Math.sin(a), C = Math.cos(a), w = r * 0.3; t.cyl(x + Math.sin(b) * r, y, z + Math.cos(b) * r, 0.17, h, '#b23a2c', 0.17, 8)
      for (const [o, g, c] of [[0.03, 0.16, '#b23a2c'], [0.07, 0, '#3a2f2c']] as const) { t.box(x + S * m, y + 0.15, z + C * m, w + g * 2, h * 0.5, o * 2, c, -a); t.shape(new THREE.CircleGeometry(w / 2 + g, 14, 0, Math.PI), x + S * (m + o), y + 0.15 + h * 0.5, z + C * (m + o), c, [0, a, 0]) }
      t.box(x + S * m, y + h * 0.87, z + C * m, r * 0.72, 0.16, 0.1, '#b23a2c', -a)
    }
    if (i) { t.cyl(x, y - 0.05, z, r + 0.9, 0.14, '#efece3', r + 0.9, 8); rail(r + 0.82, y + 0.09, '#b23a2c', 0.75) }
    skirt(r * 0.94, y + h + 0.95, r * 1.56, y + h - 0.15, 0.75, '#b8432f'); y += h + 0.78
  }
  skirt(0.12, y + 2.6, R * 0.78, y + 0.1, 0.5, '#b8432f'); t.cyl(x, y + 2.4, z, 0.34, 0.5, '#d9a93b', 0.2, 12); for (let i = 0; i < 6; i++) t.shape(new THREE.SphereGeometry(0.4 - i * 0.055, 14, 10), x, y + 3.1 + i * 0.52, z, '#d9a93b')
  t.block(x, z, R * 3, R * 3, 40); t.block(x, z, R * 3, R * 3, 40, 0.7854)
}

/** Four-sided tiled roof whose corners sweep up. W runs along `ang`; y is the height of the eaves. */
function hipRoof(t: Town, x: number, z: number, ang: number, W: number, D: number, y: number, rise: number, color = '#b8432f') {
  const c = Math.cos(ang), s = Math.sin(ang), rw = Math.max(0.25, (W - D) / 2 + 0.6), O: Pt[] = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]], I: Pt[] = [[-rw, 0], [rw, 0], [rw, 0], [-rw, 0]], N = 8, M = 4
  const at = (k: number, i: number, j: number): [number, number, number] => { const q = i / N, v = j / M, e = Math.abs(q * 2 - 1) ** 3, n = (k + 1) % 4, mix = (a: number) => (I[k][a] + (I[n][a] - I[k][a]) * q) * (1 - v) + (O[k][a] + (O[n][a] - O[k][a]) * q) * v * (1 + e * 0.05 * v), u = mix(0), w = mix(1); return [x + u * c - w * s, y + rise * (1 - v ** 0.62) + e * Math.min(0.9, D * 0.11) * v * v, z + u * s + w * c] }
  for (let k = 0; k < 4; k++) { const nu = [0, 1, 0, -1][k], nv = [-1, 0, 1, 0][k], n: [number, number, number] = [(nu * c - nv * s) * 0.5, 0.85, (nu * s + nv * c) * 0.5], l = (k % 2 ? D : W) / 12; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = [at(k, i, j), at(k, i + 1, j), at(k, i + 1, j + 1), at(k, i, j + 1)]; t.quad('seam', q, n, color, [[(i / N) * l, j / M], [((i + 1) / N) * l, j / M], [((i + 1) / N) * l, (j + 1) / M], [(i / N) * l, (j + 1) / M]]); if (j === M - 1) t.quad('plain', [q[3], q[2], [q[2][0], q[2][1] - 0.18, q[2][2]], [q[3][0], q[3][1] - 0.18, q[3][2]]], [n[0] * 2, 0, n[2] * 2], '#e8c98a') } }
  t.box(x, y + rise - 0.08, z, rw * 2 + 0.3, 0.32, 0.26, '#8f3226', ang); for (const e of [-1, 1]) t.box(x + c * rw * e, y + rise, z + s * rw * e, 0.3, 0.62, 0.24, '#8f3226', ang)
}

/** The marble boat: curved stone hull, open bow pavilion, long hall and a two-storey stern. */
function stoneBoat(t: Town, x: number, z: number, ang: number, L: number) {
  const c = Math.cos(ang), s = Math.sin(ang), at = (u: number, v: number): Pt => [x + u * c - v * s, z + u * s + v * c], N = 24, half = (k: number) => 3.1 * (1 - Math.abs(k) ** 5 * 0.55), deck = (k: number) => 1.15 + Math.abs(k) ** 4 * 1.25, stone = '#ece8dd'
  const P = (k: number, e: number, y: number, inset = 0): [number, number, number] => { const p = at((k * L) / 2, e * (half(k) - inset)); return [p[0], y, p[1]] }
  for (let i = 0; i < N; i++) { const a = (i / N) * 2 - 1, b = ((i + 1) / N) * 2 - 1
    for (const e of [-1, 1]) { const n: [number, number, number] = [-s * e, 0, c * e]; t.quad('plain', [P(a, e, 0, 0.35), P(b, e, 0, 0.35), P(b, e, deck(b)), P(a, e, deck(a))], n, stone); t.quad('plain', [P(a, e, deck(a) - 0.32, -0.05), P(b, e, deck(b) - 0.32, -0.05), P(b, e, deck(b) - 0.12, -0.05), P(a, e, deck(a) - 0.12, -0.05)], n, '#b8ac92'); t.quad('plain', [P(a, e, deck(a) + 0.62), P(b, e, deck(b) + 0.62), P(b, e, deck(b) + 0.74), P(a, e, deck(a) + 0.74)], n, stone); const q = P(a, e, 0, 0.06); t.box(q[0], deck(a), q[2], 0.17, 0.9, 0.17, stone, ang) }
    t.quad('plain', [P(a, -1, deck(a)), P(b, -1, deck(b)), P(b, 1, deck(b)), P(a, 1, deck(a))], [0, 1, 0], '#d9d3c4') }
  for (const e of [-1, 1]) t.quad('plain', [P(e, -1, 0, 0.35), P(e, 1, 0, 0.35), P(e, 1, deck(e)), P(e, -1, deck(e))], [c * e, 0, s * e], stone)
  const room = (u: number, w: number, d: number, y: number, h: number, open: boolean) => {
    if (!open) { const p = at(u, 0); t.box(p[0], y, p[1], w - 0.5, h, d - 0.5, '#f6f1e4', ang) }
    for (let k = 0, n = Math.max(1, Math.round(w / 2.2)); k <= n; k++) for (const e of [-1, 1]) { const p = at(u - w / 2 + (w * k) / n, (e * d) / 2); t.cyl(p[0], y, p[1], 0.13, h, '#b23a2c', 0.13, 8); if (k < n && !open) { const q = at(u - w / 2 + (w * (k + 0.5)) / n, e * (d / 2 - 0.22)); t.box(q[0], y + 0.8, q[1], w / n - 0.6, h - 1.4, 0.08, '#ffe3a6', ang, 'light'); for (const g of [-1, 0, 1]) { const r = at(u - w / 2 + (w * (k + 0.5)) / n + g * (w / n - 0.65) * 0.5, e * (d / 2 - 0.17)); t.box(r[0], y + 0.75, r[1], 0.07, h - 1.3, 0.06, '#8f3226', ang) } t.box(q[0], y + h * 0.52, q[1], w / n - 0.6, 0.07, 0.14, '#8f3226', ang) } }
    for (const e of [-1, 1]) { const p = at(u, (e * d) / 2); t.box(p[0], y + h - 0.3, p[1], w, 0.3, 0.16, '#b23a2c', ang) }
    if (!open) for (const e of [-1, 1]) for (const g of [-0.28, 0, 0.28]) { const p = at(u + e * (w / 2 - 0.23), g * d); t.box(p[0], y + (g ? 0.8 : 0), p[1], 0.08, h - (g ? 1.2 : 0.4), d * 0.2, g ? '#ffe3a6' : '#8f3226', ang, g ? 'light' : 'plain'); t.box(p[0], y + h * 0.5, p[1], 0.14, 0.07, d * 0.24, '#8f3226', ang) }
  }
  const top = (u: number, w: number, d: number, y: number, r: number) => { const p = at(u, 0); hipRoof(t, p[0], p[1], ang, w + 2, d + 2, y, r) }
  room(-L * 0.29, 4.4, 4, 1.2, 2.9, true); top(-L * 0.29, 4.4, 4, 4.1, 1.9)
  room(0, L * 0.34, 3.9, 1.2, 2.6, false); top(0, L * 0.34, 3.9, 3.8, 1.5)
  room(L * 0.29, 5.6, 4.2, 1.2, 2.8, false); { const p = at(L * 0.29, 0); t.box(p[0], 4, p[1], 6.6, 0.16, 5.2, stone, ang) } room(L * 0.29, 5, 3.8, 4.15, 2.5, false); top(L * 0.29, 5, 3.8, 6.65, 2)
  t.block(x, z, L, 6.2, 5, ang)
}

/** Granite lantern for the garden paths. */
function lantern(t: Town, x: number, z: number) {
  const c = '#a9a69d'; t.cyl(x, 0, z, 0.34, 0.16, c, 0.3, 6); t.cyl(x, 0.16, z, 0.12, 0.72, c, 0.11, 10); t.cyl(x, 0.88, z, 0.2, 0.12, c, 0.31, 6); t.box(x, 1, z, 0.3, 0.3, 0.3, '#ffe9b0', 0, 'light'); for (const a of [-1, 1]) for (const b of [-1, 1]) t.box(x + a * 0.15, 1, z + b * 0.15, 0.07, 0.3, 0.07, c); t.shape(new THREE.ConeGeometry(0.46, 0.3, 6), x, 1.45, z, c); t.shape(new THREE.SphereGeometry(0.08, 8, 6), x, 1.65, z, c); t.block(x, z, 0.6, 0.6, 1.4)
}
function paifang(t: Town, x: number, z: number, ang: number, text: string) {
  const c = Math.cos(ang), s = Math.sin(ang), at = (u: number): Pt => [x + u * c, z + u * s]
  for (const [u, h] of [[-7, 5.6], [-3, 7.4], [3, 7.4], [7, 5.6]]) { const p = at(u); t.cyl(p[0], 0, p[1], 0.6, 0.7, '#d9d0bd'); t.cyl(p[0], 0.7, p[1], 0.32, h - 0.7, '#b3372a'); t.block(p[0], p[1], 1.1, 1.1, 7) }
  for (const [u, w, y] of [[0, 7.6, 7.4], [-5, 4.8, 5.6], [5, 4.8, 5.6]]) { const p = at(u); t.box(p[0], y - 1.5, p[1], w - 1, 1.1, 0.02, '#f3efe4', ang); t.box(p[0], y - 0.35, p[1], w + 0.2, 0.35, 0.7, '#2f6b5a', ang); hipRoof(t, p[0], p[1], ang, w + 1.8, 3, y, 1.5) }
  for (const [u, y] of [[-6.2, 4.35], [-3.9, 4.35], [-2.1, 5.2], [2.1, 5.2], [3.9, 4.35], [6.2, 4.35]]) { const p = at(u); t.cyl(p[0], y, p[1], 0.015, 0.9, '#6b2a1c', 0.015, 4); t.shape(new THREE.SphereGeometry(0.34, 14, 10), p[0], y, p[1], '#ff5a3a', [0, 0, 0], [1, 0.85, 1], 'light'); for (const e of [-0.3, 0.26]) t.cyl(p[0], y + e, p[1], 0.15, 0.06, '#e8b94a', 0.15, 10) }
  t.lamp(x, 5, z, '#ffc890', 0.9)
  t.sign(text, x, 6.45, z, 5.6, 0.95, -ang, '#f3efe4', '#a02c22', true)
}

/** On open grass: not in water, on a road, on a path or inside a building. */
const dry = (d: TownData, x: number, z: number, m = 1.6) => Math.max(Math.abs(x), Math.abs(z)) < d.half - 6 && !d.water.some((w) => inside([x, z], w.poly) && !w.holes.some((h) => inside([x, z], h))) && !d.buildings.some((b) => inside([x, z], b.poly)) && ![...d.roads.map((q) => ({ line: q.line, w: q.w / 2 })), ...d.paths.map((q) => ({ line: q.line, w: 1.5 }))].some(({ line, w }) => line.some((p, i) => { if (!i) return false; const a = line[i - 1], l = len(a, p) || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * (p[0] - a[0]) + (z - a[1]) * (p[1] - a[1])) / (l * l))); return Math.hypot(x - a[0] - (p[0] - a[0]) * k, z - a[1] - (p[1] - a[1]) * k) < w + m - 1.1 }))

/** The giant board games in Jurong Central Park. */
function boardGames(t: Town, data: TownData) {
  const near = (x: number, z: number, m: number): Pt => { for (let r = 0; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.5) { const p: Pt = [x + Math.cos(a) * r, z + Math.sin(a) * r]; if ([[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([u, v]) => dry(data, p[0] + u, p[1] + v))) return p } return [x, z] }
  const [x, z] = near(127, 95, 4); t.keep.push({ x, z, r: 8, green: true }); t.shape(new THREE.CylinderGeometry(6, 6, 0.02, 40), x, 0.013, z, '#c9b79a')
  const pips: Record<number, Pt[]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] }
  for (const [i, c] of (['#d3332b', '#f3f1ea', '#2f6fb0'] as const).entries()) { const s = 2.7 - i * 0.3, y = [0, 2.7, 5.1][i], a = i * 0.5 + 0.3, C = Math.cos(a), S = Math.sin(a); t.box(x, y, z, s, s, s, c, a); for (let k = 0; k < 4; k++) { const [dx, dz] = [[C, S], [-S, C], [-C, -S], [S, -C]][k]; for (const [u, v] of pips[((k + i * 2) % 6) + 1]) t.shape(new THREE.CircleGeometry(s * 0.09, 18), x + dx * (s / 2 + 0.02) - dz * u * s * 0.27, y + s / 2 + v * s * 0.27, z + dz * (s / 2 + 0.02) + dx * u * s * 0.27, i === 1 ? '#1c1d20' : '#ffffff', [0, Math.atan2(dx, dz), 0]) } }
  t.block(x, z, 2.8, 2.8, 8); t.cyl(x, 7.2, z, 1, 0.3, '#33383d', 1, 24); for (const s of [1, -1]) t.shape(new THREE.CircleGeometry(0.8, 24), x, 6.3, z + s * 1.4, '#ffffff', [0, s > 0 ? 0 : Math.PI, 0])
  t.spots.push({ name: 'the giant dice', x: x + 6, z: z + 2, r: 5 })
  const [lx, lz] = near(214, 45, 8); t.keep.push({ x: lx, z: lz, r: 12, green: true }); const Q = ['#d3332b', '#2f8f4e', '#e8b32b', '#2f6fb0'], sq = (u: number, v: number, w: number, d: number, c: string, y: number) => t.flat([[lx + u - w / 2, lz + v - d / 2], [lx + u + w / 2, lz + v - d / 2], [lx + u + w / 2, lz + v + d / 2], [lx + u - w / 2, lz + v + d / 2]], y, c)
  sq(0, 0, 18, 18, '#f1efe8', 0.013); for (const [i, [u, v]] of ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Pt[]).entries()) { sq(u * 5.4, v * 5.4, 6.6, 6.6, Q[i], 0.016); sq(u * 5.4, v * 5.4, 4.4, 4.4, '#f8f7f2', 0.019); for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) { t.cyl(lx + u * 5.4 + a, 0, lz + v * 5.4 + b, 0.42, 0.12, Q[i], 0.42, 18); t.shape(new THREE.ConeGeometry(0.36, 1.1, 18), lx + u * 5.4 + a, 0.67, lz + v * 5.4 + b, Q[i]); t.shape(new THREE.SphereGeometry(0.25, 16, 12), lx + u * 5.4 + a, 1.3, lz + v * 5.4 + b, Q[i]); t.block(lx + u * 5.4 + a, lz + v * 5.4 + b, 0.8, 0.8, 1.4) } }
  for (let i = 0; i < 6; i++) for (const [dx, dz, c] of [[1, 0, 1], [-1, 0, 3], [0, 1, 2], [0, -1, 0]]) sq(dx * (2.1 + i * 1.3), dz * (2.1 + i * 1.3), 1.1, 1.1, Q[c], 0.017)
  t.spots.push({ name: 'the ludo garden', x: lx + 11, z: lz, r: 5 })
}

function gardens(t: Town, data: TownData) {
  const find = (n: string) => centre(data.buildings.find((b) => b.name === n)!.poly), P = find("Ru Yum T'a")
  pagoda(t, P[0], P[1], 7, 5.4, 4.3); t.spots.push({ name: 'the Pagoda', x: P[0] + 15, z: P[1] - 6, r: 7 })
  for (const b of data.buildings.filter((q) => /Pavilion/.test(q.name ?? ''))) { // open tea pavilions
    const [x, z] = centre(b.poly); t.keep.push({ x, z, r: 6 }); t.cyl(x, 0, z, 4.2, 0.14, '#d9d0bd', 4.2, 6)
    for (let i = 0; i < 6; i++) { const a = i * 1.047; t.cyl(x + Math.sin(a) * 3.3, 0.1, z + Math.cos(a) * 3.3, 0.17, 3.4, '#b3372a'); t.block(x + Math.sin(a) * 3.3, z + Math.cos(a) * 3.3, 0.5, 0.5, 3, 0, 3.4) }
    t.shape(new THREE.ConeGeometry(5.1, 2.1, 6), x, 4.5, z, '#b8432f'); t.shape(new THREE.SphereGeometry(0.3, 10, 8), x, 5.7, z, '#e2b93b')
  }
  // Stone boat, moored where the map has it
  const ring = data.buildings.find((b) => b.name === 'Stoneboat')!.poly, f = frame(ring), m = f.at((f.u0 + f.u1) / 2, (f.v0 + f.v1) / 2), L = f.u1 - f.u0
  stoneBoat(t, m[0], m[1], f.ang, L)
  for (const p of data.paths) if (!p.cross) for (let i = 1, run = 0; i < p.line.length; i++) { const a = p.line[i - 1], b = p.line[i], l = len(a, b); for (let k = 5; k < l; k += 11, run++) { const s = run % 2 ? 1 : -1, x = a[0] + ((b[0] - a[0]) * k) / l - ((b[1] - a[1]) / l) * 2.1 * s, z = a[1] + ((b[1] - a[1]) * k) / l + ((b[0] - a[0]) / l) * 2.1 * s; if (!dry(data, x, z)) continue; if (run % 3 === 0) lantern(t, x, z); else if (run % 7 === 1) { t.box(x, 0.38, z, 1.7, 0.12, 0.5, '#a9a69d', Math.atan2(b[1] - a[1], b[0] - a[0])); for (const q of [-0.6, 0.6]) t.box(x + ((b[0] - a[0]) / l) * q, 0, z + ((b[1] - a[1]) / l) * q, 0.2, 0.38, 0.42, '#8f8c84', Math.atan2(b[1] - a[1], b[0] - a[0])) } else if (run % 5 === 0) for (let j = 0; j < 3; j++) t.rock(x - ((b[1] - a[1]) / l) * (1 + j) * s, z + ((b[0] - a[0]) / l) * (1 + j) * s, 0.35 + t.r() * 0.6) } }
  t.spots.push({ name: 'the Stone Boat', x: m[0] + 14, z: m[1] + 8, r: 6 })
}

const HAWKER_BL: [string, string, string][] = [['Uncle Lim Kopi', '#5a2f16', '#ffe9c2'], ['Ah Hock Fishball', '#c4302b', '#fff'], ['Chicken Rice 88', '#e6a92f', '#5a1a12'], ['Prata House', '#2f7f86', '#fff'], ['Nasi Lemak', '#3f7d5a', '#fff8e8'], ['Sugar Cane', '#7d9f52', '#fff'], ['Satay Power', '#8f2f22', '#ffe27a'], ['Ice Kachang', '#c9648a', '#fff'], ['Laksa Mama', '#e07b3e', '#fff'], ['Rojak Raja', '#6a4a1f', '#f3e2b0']]

/** Assembles one town: map data first, then its landmarks. */
export function buildTown(id: TownId, all: Record<TownId, TownData>) {
  const data = all[id]
  if (id === 'boonlay') // the plot south of the station, where the food centre and interchange stand in this version
    data.roads = data.roads.filter((r) => !(r.kind === 'service' && r.line.every(([x, z]) => x > -100 && x < 50 && z > 128 && z < 300)))
  const t = new Town(id, data), special = /^(Jurong Point|Jurong West Library|Ru Yum T'a|Stoneboat|Pavilion|Tea Pavilion|Play Pavilion)$/
  for (const b of data.buildings) {
    if (b.kind === 'residential') t.hdb(b)
    else if (b.kind === 'train_station' || special.test(b.name ?? '')) continue
    else {
      const h = b.h && b.h > 3 ? b.h : b.kind === 'garage' ? 15 : b.kind === 'roof' ? 4.5 : b.kind === 'school' ? 13 : b.poly.length < 5 ? 5 : id === 'chinesegarden' ? 5.5 : 10
      if (b.kind === 'yes' && h > 24) { t.condo(b.poly, h); continue }
      const clinic = /Medical/.test(b.name ?? '')
      t.prism(b.poly, 0, h, b.kind === 'garage' ? 'garage' : b.kind === 'school' ? 'corridor' : clinic || /office|public|commercial/.test(b.kind) || h > 9 ? 'office' : 'panel', b.kind === 'garage' ? '#fff' : pick(t.r, ['#f3f1ec', '#e8e4da', '#dfe5e8', '#efe3d8'])); t.mark(b.poly, h)
      b.poly.forEach((a, i) => { const q = b.poly[(i + 1) % b.poly.length], l = len(a, q); if (l < 3) return; const n: Pt = [(q[1] - a[1]) / l, -(q[0] - a[0]) / l], m: Pt = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2], g = Math.atan2(q[1] - a[1], q[0] - a[0]); t.box(m[0], h - 0.1, m[1], l + 0.4, 0.7, 0.5, clinic ? '#c8242b' : '#eceae4', g); if (clinic) t.box(m[0] + n[0] * 0.1, 4, m[1] + n[1] * 0.1, l + 0.3, 1.2, 0.4, '#c8242b', g); else if (b.kind === 'school') for (let y = 3; y < h; y += 3) t.box(m[0] + n[0] * 0.6, y, m[1] + n[1] * 0.6, l, 1.1, 0.14, y % 2 ? '#e9b44c' : '#f6f3ea', g) })
      if (b.name && !/McDonald/.test(b.name)) { const e = b.poly.map((a, i) => ({ a, b: b.poly[(i + 1) % b.poly.length] })).sort((p, q) => len(q.a, q.b) - len(p.a, p.b))[0], l = len(e.a, e.b), n: Pt = [(e.b[1] - e.a[1]) / l, -(e.b[0] - e.a[0]) / l]; if (l > 5) t.sign(b.name, (e.a[0] + e.b[0]) / 2 + n[0] * 0.35, Math.min(h - 1.2, 7), (e.a[1] + e.b[1]) / 2 + n[1] * 0.35, Math.min(l * 0.8, 14), Math.min(l * 0.1, 1.5), Math.atan2(n[0], n[1]), clinic ? '#f6f6f4' : '#33383d', clinic ? '#c8242b' : '#ffffff') }
    }
  }
  const st = station(t, data.buildings.find((b) => b.kind === 'train_station')!.poly, { boonlay: 'EW27', lakeside: 'EW26', chinesegarden: 'EW25' }[id])
  const spot = (name: string, x: number, z: number, r = 6) => t.spots.push({ name, x, z, r })
  const out = (d: { x: number; z: number; nx: number; nz: number }, k: number): Pt => [d.x + d.nx * k, d.z + d.nz * k]

  if (id === 'boonlay') {
    const m = mall(t, data.buildings.find((b) => b.name === 'Jurong Point')!.poly), lib = library(t, data.buildings.find((b) => b.name === 'Jurong West Library')!.poly)
    const hk = hawker(t, -32, 181, -0.32, 52, 'BOON LAY KOPITIAM', HAWKER_BL)
    { const m = hk.at(-3, 27.5); pasarMalam(t, m[0], m[1], -0.32, 8, 'the pasar malam') }
    interchange(t, -30, 236, -0.32); boardGames(t, data)
    const front = hk.fronts[0]; spot("Uncle Lim's kopi stall", front[0], front[1], 2.5)
    for (const u of [-18, -8, 2, 12, 22]) { const p = hk.at(u, 0); spot('Boon Lay Kopitiam', p[0], p[1], 3) }
    const near = st.best([-32, 181]), p = out(near, 6); spot('Boon Lay MRT', p[0], p[1], 5); spot('Boon Lay MRT', st.hall[0], st.hall[1], 4)
    spot('the bus interchange', -34, 235, 9); spot('the bus interchange', -14, 228, 7)
    spot('Jurong Point', m.centre[0] + 13, m.centre[1], 6); const md = [...m.doors].sort((a, b) => Math.hypot(a.x + 32, a.z - 181) - Math.hypot(b.x + 32, b.z - 181)); for (const d of md.slice(0, 2)) { const q = out(d, 7); spot('Jurong Point entrance', q[0], q[1], 5) }
    const l = out(lib[0], 6); spot('Jurong West Library', l[0], l[1], 5)
    const h0 = hk.at(-38, -1); t.spawn = { x: h0[0], z: h0[1], face: 0 }
    { const q = hk.at(0, -3); t.spawn.face = Math.atan2(q[0] - h0[0], q[1] - h0[1]) } // straight at the food centre
  } else if (id === 'lakeside') {
    dragonPlayground(t, -62, -205); spot('the dragon playground', -50, -200, 7)
    const d = st.best([0, 80]), p = out(d, 9), d2 = st.best([-60, -40]), q = out(d2, 8)
    { const s: Pt = [p[0] + d.nx * 30 + 12, p[1] + d.nz * 30]; t.spawn = { x: s[0], z: s[1], face: Math.atan2(d.x - 14 - s[0], d.z - s[1]) }; t.keep.push({ x: s[0], z: s[1], r: 12, green: true }, { x: p[0] + 8, z: p[1] + 8, r: 13, green: true }) } spot('Lakeside MRT', p[0], p[1], 6); spot('Lakeside MRT', q[0], q[1], 6); spot('Lakeside MRT', st.hall[0], st.hall[1], 4)
    for (const no of ['517C', '517D', '517A', '516', '34', '30']) { const b = data.buildings.find((k) => k.no === no); if (b) { const c = centre(b.poly); spot(`the Block ${no} void deck`, c[0] + 6, c[1] + 6, 6) } }
    spot('the lake', 148, 125, 9); spot('the lake', 122, 60, 8); spot('the lake boardwalk', 210, 130, 5); christmasTree(t, p[0] + d.nx * 14 + 8, p[1] + d.nz * 14, 8)
    pasarMalam(t, p[0] + d.nx * 17 - 20, p[1] + d.nz * 17, Math.atan2(d.nx, -d.nz) + Math.PI, 5, 'the pasar malam', 3)
  } else {
    gardens(t, data)
    const d = st.best([0, 100]), p = out(d, 9); t.spawn = { x: 40, z: 58, face: Math.atan2(-73 - 40, 182 - 58) }; for (const k of [0, 1, 2, 3, 4]) t.keep.push({ x: 40 - k * 9, z: 58 + k * 10, r: 10, green: true }) // by the garden gate, with the pagoda across the lake
    spot('Chinese Garden MRT', p[0], p[1], 6); spot('Chinese Garden MRT', st.hall[0], st.hall[1], 4)
    paifang(t, 31.4, 67.4, 0.739, 'CHINESE GARDEN'); spot('the garden gate', 18, 84, 6); spot('the main lawn', -20, 120, 9); spot('the bonsai garden', -165, 235, 8); spot('the lotus pond', -120, 130, 8); spot('the main lawn', 10, 140, 8); spot('the garden path', 70, 20, 8); spot('the lakeside path', 40, -40, 9)
    picnic(t, 4, 66); picnic(t, -16, 82); spot('the picnic', 4, 66, 6); spot('the picnic', -16, 82, 6); pasarMalam(t, 56, 81, -0.5, 4, 'the garden fair', 6)
  }
  return t.finish()
}

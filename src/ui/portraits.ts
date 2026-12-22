import * as THREE from 'three'
import { Person, type Look } from '../people.ts'
import { NPCS, npcById } from '../npcs.ts'
import { FRAMES, type Frame } from './studio.ts'

const W = 240, H = 288
let gl: { r: THREE.WebGLRenderer; s: THREE.Scene; c: THREE.PerspectiveCamera } | null = null
const done = new Map<string, string>(), waiting = new Map<string, HTMLImageElement[]>(), fitting: { key: string; img: HTMLImageElement; look: Look; frame: Frame }[] = []
export const BACK = ['#ffd277', '#f7a08f', '#a9ddcd', '#c6dc9c', '#f5b7c6', '#a9c4ea']

function shoot(look: Look, age: number, id: string, back: string | null, y: number, tall: number, turn: number) {
  if (!gl) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.toneMapping = THREE.NeutralToneMapping
    const s = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff0d8', 2.7), rim = new THREE.DirectionalLight('#dff0ff', 1.8); sun.position.set(-1.5, 2, 3); rim.position.set(2, 1.5, -2); s.add(sun, rim, new THREE.HemisphereLight('#eef6ff', '#d8b890', 1.6))
    gl = { r, s, c: new THREE.PerspectiveCamera(20, W / H, 0.1, 30) }
  }
  const p = new Person(look, age, id), k = p.height, d = (tall * k) / 2 / Math.tan(Math.PI / 18); p.root.rotation.y = turn; p.posing = true; for (let i = 0; i < 4; i++) p.update(0.2)
  gl.s.background = back ? new THREE.Color(back) : null; gl.s.add(p.root); gl.c.position.set(0, y * k + d * 0.04, d); gl.c.lookAt(0, y * k, 0); gl.r.render(gl.s, gl.c)
  const url = gl.r.domElement.toDataURL(back ? 'image/jpeg' : 'image/webp', 0.9); p.dispose(); return url
}
let running = false
const go = () => { if (!running) { running = true; setTimeout(pump, 0) } }
function pump() {
  const f = fitting.shift()
  if (f) { const [y, h, t] = FRAMES[f.frame]; if (f.img.isConnected) last.set(f.key, (f.img.src = shoot(f.look, 24, 'you', null, y, h, t))); setTimeout(pump, 0); return }
  const next = waiting.keys().next(); if (next.done) { running = false; return }
  const id = next.value, n = npcById.get(id)!, kid = n.age < 14, url = shoot(n.look, n.age, id, BACK[NPCS.indexOf(n) % BACK.length], kid ? 1.5 : 1.47, kid ? 1.02 : 0.94, 0.28); done.set(id, url); for (const img of waiting.get(id)!) img.src = url
  waiting.delete(id); setTimeout(pump, 8)
}
/** Photo of an NPC, taken from the same 3D model you meet in the game. */
export function portrait(id: string) {
  const img = document.createElement('img'); img.alt = npcById.get(id)?.name ?? ''; img.width = W; img.height = H; const u = done.get(id)
  if (u) img.src = u; else { waiting.set(id, [...(waiting.get(id) ?? []), img]); go() }
  return img
}
/** Photos of you in each option of the wardrobe. While a new photo is taken the tile keeps its last one. */
const last = new Map<string, string>()
export const stopTryOn = () => { fitting.length = 0 }
export function tryOn(list: { key: string; look: Look; frame: Frame }[]) {
  return list.map(({ key, look, frame }) => { const img = document.createElement('img'), old = last.get(key); img.alt = ''; img.width = W; img.height = H; if (old) img.src = old; fitting.push({ key, img, look, frame }); go(); return img })
}

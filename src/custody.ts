import * as THREE from 'three'
import { Person } from './people.ts'
import { LOOKS } from './police.ts'
import { Town } from './world.ts'

/** Where the camera sits for each shot, and what it looks at. The bottom third of the screen belongs to the answers. */
const SHOTS = { room: [[2.25, 2.05, 2.5], [-0.35, 0.45, -0.3]], cop: [[0.62, 1.4, 0.72], [-0.06, 0.8, -1.1]], you: [[-0.62, 1.4, -0.6], [0.06, 0.8, 1.1]] } as const
const WALL = '#c3cdc6', LOW = '#5f7f78', STEEL = '#8d949a'

/** The interview room at the neighbourhood police post: you on one side of the table, an officer on the other. */
export class Custody {
  town: Town; group: THREE.Group; seated!: Person; private pair: Person[]; private shot: keyof typeof SHOTS = 'room'; private talk = 0; private t = 0
  private big: THREE.Mesh; private small: THREE.Mesh; private shown = 0; /** Minutes held so far. */ held = 0
  constructor() {
    const t = (this.town = new Town('boonlay', { name: 'Police post', half: 16, buildings: [], roads: [], paths: [], rail: [], water: [], parks: [], busStops: [] })), box = t.box.bind(t)
    box(0, -0.1, 0, 5.6, 0.1, 6.6, '#8b8f8c'); box(0, 2.9, 0, 5.6, 0.1, 6.6, '#d9dcd6')
    for (const [x, z, w, d] of [[-2.75, 0, 0.1, 6.6], [2.75, 0, 0.1, 6.6], [0, -3.25, 5.6, 0.1], [0, 3.25, 5.6, 0.1]]) { box(x, 0, z, w, 2.9, d, WALL); box(x, 0, z, w + 0.03, 1.05, d + 0.03, LOW) }
    box(0, 0.72, 0, 1.7, 0.05, 0.95, '#a7784d'); for (const x of [-0.76, 0.76]) for (const z of [-0.4, 0.4]) box(x, 0, z, 0.05, 0.72, 0.05, STEEL)
    for (const s of [1, -1]) { const z = s * 1.12; box(0, 0.4, z, 0.46, 0.05, 0.44, '#2f4858'); box(0, 0.5, z + s * 0.22, 0.46, 0.42, 0.04, '#2f4858'); for (const x of [-0.2, 0.2]) for (const k of [-0.19, 0.19]) box(x, 0, z + k, 0.03, 0.4, 0.03, STEEL) }
    // On the table: the case file, a tape recorder and the flask of kopi
    box(-0.25, 0.77, -0.2, 0.32, 0.02, 0.24, '#d8b45a', 0.15); box(-0.25, 0.79, -0.2, 0.27, 0.005, 0.2, '#fbfaf5', 0.1); box(0.42, 0.77, 0.02, 0.24, 0.05, 0.14, '#26292e'); box(0.34, 0.82, 0.02, 0.02, 0.01, 0.02, '#ff3b2f', 0, 'light')
    t.cyl(0.66, 0.77, -0.26, 0.05, 0.24, '#b8332b'); t.cyl(0.66, 1.01, -0.26, 0.035, 0.04, '#e8e4da'); t.cyl(0.5, 0.77, -0.3, 0.035, 0.07, '#f3efe6')
    box(0, 2.42, 0, 0.9, 0.05, 0.3, '#fff3d6', 0, 'light'); for (const x of [-0.4, 0.4]) box(x, 2.47, 0, 0.015, 0.43, 0.015, '#33363a')
    // The mirror nobody believes is a mirror, the door and the notices
    box(2.68, 1.15, 0, 0.05, 1.1, 2.4, '#33393d'); box(2.65, 1.22, 0, 0.03, 0.96, 2.26, '#6d8791'); box(-2.68, 0, -1.9, 0.05, 2.15, 1, '#3d5a66'); box(-2.64, 1.0, -1.55, 0.05, 0.05, 0.14, STEEL)
    t.sign('NEIGHBOURHOOD POLICE POST', 0, 2.55, -3.18, 2.6, 0.24, 0, '#1d3f8f', '#ffffff'); t.sign('Check first. Then forward.', 1.55, 1.75, -3.18, 1.5, 0.3, 0, '#f4c542', '#1d2440'); t.sign('No kopi for suspects', -1.6, 1.75, 3.18, 1.4, 0.26, Math.PI, '#ffffff', '#b8332b')
    t.shape(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 28), -1.35, 1.85, -3.17, '#26292e', [0, Math.PI / 2, Math.PI / 2]); t.shape(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 28), -1.35, 1.85, -3.16, '#fbfaf5', [0, Math.PI / 2, Math.PI / 2])
    this.group = t.part(); t.bare()
    const hand = (l: number, w: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.01).translate(0, l / 2, 0), new THREE.MeshBasicMaterial({ color: '#1d2440' })); m.position.set(-1.35, 1.85, -3.125); this.group.add(m); return m }
    this.big = hand(0.2, 0.015); this.small = hand(0.13, 0.024)
    this.pair = LOOKS.map(([name, age, look]) => new Person(look, age, name)); this.group.add(...this.pair.map((p) => p.root))
  }
  enter(name: string) {
    const i = Math.max(0, LOOKS.findIndex((l) => l[0] === name)); this.seated = this.pair[i]; this.held = this.shown = 0; this.shot = 'room'; this.talk = 0
    for (const p of this.pair) { const at = p === this.seated; p.sit = at; p.feeling = ''; p.root.position.set(at ? 0 : -1.95, 0, at ? -1.06 : -2.3); p.root.rotation.y = at ? 0 : 0.7 }
  }
  look(shot: keyof typeof SHOTS) { this.shot = shot }
  speak(seconds: number) { this.talk = seconds; this.shot = 'cop' }
  update(dt: number, you: Person, cam: THREE.PerspectiveCamera) {
    this.t += dt; this.talk -= dt; this.seated.talking = this.talk > 0; for (const p of this.pair) p.update(dt)
    you.root.visible = true; you.root.position.set(0, 0, 1.06); you.root.rotation.y = Math.PI; you.sit = true; you.speed = 0; you.air = false; you.update(dt)
    this.shown += (this.held - this.shown) * Math.min(1, dt * 2.2); const m = 9 * 60 + 40 + this.shown; this.big.rotation.z = -(m / 60) * Math.PI * 2; this.small.rotation.z = -(m / 720) * Math.PI * 2
    const [p, q] = SHOTS[this.shot], wide = Math.max(1, 1.25 / cam.aspect), drift = Math.sin(this.t * 0.35) * 0.05; cam.position.set(q[0] + (p[0] - q[0]) * wide + drift, p[1], Math.max(-3, Math.min(3, q[2] + (p[2] - q[2]) * wide))); cam.lookAt(q[0], q[1], q[2])
  }
}

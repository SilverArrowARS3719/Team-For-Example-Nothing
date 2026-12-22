import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Person, type Look } from '../people.ts'
import { NPCS } from '../npcs.ts'
import { ease, lerp } from '../util.ts'
import { tile } from './tile.ts'

/** Which part of the body the camera looks at: middle height, how tall a slice to show, and the turn that shows it best. */
export const FRAMES = { all: [0.92, 2.15, 0.35], face: [1.55, 0.6, 0.3], head: [1.58, 0.84, 0.5], torso: [1.12, 0.9, 0.35], legs: [0.46, 1.1, 0.35], feet: [0.12, 0.46, 0.75], back: [1.2, 1.1, 2.5], carry: [1.12, 1.05, 0.2] } as const
export type Frame = keyof typeof FRAMES
const CAST = ['kurung', 'fire', 'apron', 'santa', 'sari', 'army', 'pinafore', 'chef', 'dino', 'police', 'batik']

/** A photo studio of its own, used behind the title and for trying on clothes. */
export class Studio {
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60); private r: THREE.WebGLRenderer
  private cast: Person[] = []; private you: Person | null = null; private podium = new THREE.Group(); private word: THREE.Mesh; private fog = new THREE.Fog('#a9ddcd', 9, 19); private frame: Frame = 'all'; private y = 0.92; private h = 2.15; private turn = 0.35; private want = 0.35; private px = 0; private py = 0; private t = 0
  spin = 0; zoom = 1; side = 0
  constructor(r: THREE.WebGLRenderer) {
    this.r = r; const s = this.scene, back = '#a9ddcd'; s.background = new THREE.Color(back); s.fog = this.fog
    s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; s.environmentIntensity = 0.32
    const key = new THREE.DirectionalLight('#fff1dc', 2.7); key.position.set(-3.2, 5.5, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; const c = key.shadow.camera; c.left = -5; c.right = 5; c.bottom = -3; c.top = 5; c.far = 20
    const rim = new THREE.DirectionalLight('#fff', 1.9); rim.position.set(4, 3.5, -4); s.add(key, rim, new THREE.HemisphereLight('#eafff7', '#d9b9a0', 1.25))
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#8fcfbc', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.121; floor.receiveShadow = true; s.add(floor)
    const tx = new THREE.CanvasTexture(tile(512)); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(7, 7); tx.anisotropy = 8
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.12, 80), [new THREE.MeshStandardMaterial({ color: '#f0513c', roughness: 0.6 }), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.45 }), floor.material]); disc.position.y = -0.06; disc.receiveShadow = true; this.podium.add(disc); s.add(this.podium)
    const w = document.createElement('canvas'); w.width = 2048; w.height = 860; const g = w.getContext('2d')!; g.fillStyle = '#f0513c'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    for (const [text, y] of [['Kaypoh', 392], ['Town', 812]] as const) { g.font = '800 480px "Bricolage Grotesque Variable"'; const m = Math.min(1, 1900 / g.measureText(text).width); g.font = `800 ${480 * m}px "Bricolage Grotesque Variable"`; g.fillStyle = '#9c2415'; for (let d = 26; d > 0; d -= 2) g.fillText(text, 1024 + d * 0.35, y + d); g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#fff6e6'; g.strokeText(text, 1024, y); g.fillStyle = '#f0513c'; g.fillText(text, 1024, y) }
    const wt = new THREE.CanvasTexture(w); wt.colorSpace = THREE.SRGBColorSpace; wt.anisotropy = 8; this.word = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 2.08), new THREE.MeshBasicMaterial({ map: wt, transparent: true, fog: false, toneMapped: false })); this.word.position.set(0, 2.6, -1.9); s.add(this.word)
    addEventListener('pointermove', (e) => { this.px = (e.clientX / innerWidth) * 2 - 1; this.py = (e.clientY / innerHeight) * 2 - 1 })
  }
  /** The neighbours line up for the title. */
  title() {
    this.leave(); this.word.visible = true; this.podium.scale.set(5.4, 1, 3.4)
    CAST.forEach((o, i) => {
      const n = NPCS.find((q) => q.look.outfit === o); if (!n) return; const p = new Person(n.look, n.age, n.id), row = i % 2, x = (i - (CAST.length - 1) / 2) * 0.6
      p.root.position.set(x, 0, row ? 0.25 : -0.5 + Math.abs(x) * 0.08); p.root.rotation.y = -x * 0.1; this.cast.push(p); this.scene.add(p.root)
    })
  }
  wear(look: Look) { const was = this.you; this.you = new Person(look, 24, 'you'); this.word.visible = false; this.podium.scale.set(1.25, 1, 1.25); if (was) was.dispose(); else { for (const p of this.cast) p.dispose(); this.cast = [] } this.scene.add(this.you.root); this.fog.near = 9; this.fog.far = 19 }
  hello() { if (this.you) this.you.wave = 1.1 }
  focus(f: Frame) { if (f !== this.frame) { this.frame = f; this.want = FRAMES[f][2] - this.spin } }
  leave() { for (const p of [...this.cast, this.you]) p?.dispose(); this.cast = []; this.you = null }

  draw(dt: number) {
    const W = innerWidth, H = innerHeight, c = this.cam, e = ease(6, dt); this.t += dt; c.aspect = W / H
    if (this.you) {
      const [y, h] = FRAMES[this.frame], k = this.you.height; this.y = lerp(this.y, y * k + (this.frame === 'all' ? 0.02 : 0), e); this.h = lerp(this.h, h * k * this.zoom, e); this.turn = lerp(this.turn, this.want + this.spin, ease(9, dt)); this.you.root.rotation.y = this.turn; const a = Math.atan2(Math.sin(this.turn), Math.cos(this.turn)); this.you.glance = Math.abs(a) < 1.9 ? -a * Math.min(0.85, 0.55 / Math.max(0.01, Math.abs(a))) : 0
      this.you.update(dt); const wide = W > 900, d = this.h / 2 / Math.tan((c.fov * Math.PI) / 360); c.position.set(0, this.y + d * 0.05, d); c.lookAt(0, this.y, 0)
      c.setViewOffset(W, H, wide ? this.side / 2 : 0, wide ? 0 : H * 0.27, W, H)
    } else {
      c.clearViewOffset(); this.cast.forEach((p, i) => { if (p.wave <= 0 && Math.random() < dt * 0.09) p.wave = 1.2; p.talking = Math.sin(this.t * 0.7 + i * 2.1) > 0.75; p.update(dt) })
      const d = Math.max(9.6, 14.6 / c.aspect); c.position.x = lerp(c.position.x, this.px * 0.55, ease(3, dt)); c.position.y = lerp(c.position.y, 2.2 - this.py * 0.18, ease(3, dt)); c.position.z = d; c.lookAt(0, 1.08, 0); this.fog.near = d - 1; this.fog.far = d + 10 // the haze starts behind the people however far back a narrow window pushes the camera
    }
    c.updateProjectionMatrix(); this.r.render(this.scene, c)
  }
}

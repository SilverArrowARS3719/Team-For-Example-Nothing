import * as THREE from 'three'
import { useLights } from './night.ts'
import { Stage } from './scene.ts'
import { buildTown } from './landmarks.ts'
import { Player, input } from './player.ts'
import { ease, lerp } from './util.ts'
import { Crowd, NPCS, npcById, type Agent } from './npcs.ts'
import { Walkers } from './walkers.ts'
import { Traffic } from './traffic.ts'
import { Person, type Look } from './people.ts'
import { GIRL, toLook } from './wardrobe.ts'
import { Studio } from './ui/studio.ts'
import { RumourBook } from './rumours.ts'
import { Play, type Group } from './play.ts'
import { Police } from './police.ts'
import { Quests } from './quests.ts'
import { Custody } from './custody.ts'
import { Ride } from './ride.ts'
import { connectBrain } from './brain/index.ts'
import type { BrainEvent, TownId } from './brain/contract.ts'
import { Town, type TownData } from './world.ts'

export interface Story { title: string; body: string; at: number; read: boolean; final: boolean; who?: string }
export interface Message { from: string; to: string; text: string; reply: string; at: number }
type Events = { toast: [text: string, kind?: 'news' | 'info']; news: [Story]; message: [Message]; heard: []; read: []; night: [on: boolean]; group: [Group]; town: [Town]; near: [Agent | null, 'talk' | 'train' | 'exit' | null]; ride: [on: boolean]; /** An escalator took you to the platform, or back down. */ board: [] }

export class Game {
  stage: Stage; studio!: Studio; player: Player; crowd = new Crowd(); walkers = new Walkers(); book = new RumourBook(); brain = connectBrain()
  town!: Town; traffic!: Traffic; name = 'You'; look: Look = toLook(GIRL)
  mode: 'title' | 'creator' | 'play' = 'title'; news: Story[] = []; messages: Message[] = []; secrets = new Set<string>(); trust = new Map<string, number>()
  near: Agent | null = null; atGate = false; talkingTo: Agent | null = null; panic = 0; heat = false; fps = 60
  play = new Play(this); police = new Police(this); quests = new Quests(this); ride: Ride | null = null; riding = false; /** Set while you are being questioned. */ held: Custody | null = null; private cell: Custody | null = null; private wasNight = false; private bumped = 0
  private built = new Map<TownId, { town: Town; traffic: Traffic }>(); private data!: Record<TownId, TownData>; private on: { [K in keyof Events]?: ((...a: Events[K]) => void)[] } = {}
  private last = 0; private beat = 0; private slow = 0; private frames = 0; private span = 0; private paused = false; private heatMesh: THREE.Mesh; private heatCanvas = document.createElement('canvas')
  every: ((dt: number, now: number) => void)[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas); this.player = new Player(canvas); this.crowd.knows = (id) => this.book.knows(id)
    this.heatCanvas.width = this.heatCanvas.height = 512; const t = new THREE.CanvasTexture(this.heatCanvas); t.colorSpace = THREE.SRGBColorSpace
    this.heatMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, fog: false })); this.heatMesh.rotation.x = -Math.PI / 2; this.heatMesh.position.y = 0.06; this.heatMesh.visible = false; this.stage.scene.add(this.heatMesh)
  }
  listen<K extends keyof Events>(k: K, f: (...a: Events[K]) => void) { ((this.on[k] ??= []) as ((...a: Events[K]) => void)[]).push(f) }
  tell<K extends keyof Events>(k: K, ...a: Events[K]) { for (const f of this.on[k] ?? []) f(...a) }

  async init(progress: (k: number) => void) {
    const r = await fetch('/towns.json'); if (!r.ok) throw new Error('The town map file is missing.')
    this.data = await r.json(); await document.fonts.load('800 40px "Bricolage Grotesque Variable"').catch(() => {})
    this.studio = new Studio(this.stage.renderer); this.brain.start(NPCS.map(({ look: _look, ...p }) => p), (e) => this.event(e))
    await this.go('boonlay', progress); this.dress(); requestAnimationFrame((t) => { this.last = t; this.loop(t) })
  }
  /** Through the gates and up to the platform. */
  async station() {
    this.paused = true; await new Promise((r) => setTimeout(r, 40)); this.play.lose(); this.police.escape('The train gates closed behind you. The police lost you.')
    this.ride ??= new Ride(); this.stage.scene.remove(this.town.group); this.stage.scene.add(this.ride.group); useLights(this.ride.town.lights, 64); this.heatMesh.visible = false
    this.ride.enter(this.town.id); this.player.place(5.2, 0.4, -Math.PI / 2); this.near = null; this.atGate = false; this.riding = true; this.paused = false; this.tell('near', null, null); this.tell('ride', true)
  }
  /** Back down to street level, in whichever town the train brought you to. */
  async street(progress: (k: number) => void) {
    const r = this.ride!; this.stage.scene.remove(r.group); this.riding = false
    if (r.at === this.town.id) { this.stage.scene.add(this.town.group); useLights(this.town.lights, this.town.data.half) } else { this.play.jobs.add('ride'); await this.go(r.at, progress) }
    const { gate, spawn, grid } = this.town, d = Math.hypot(spawn.x - gate.x, spawn.z - gate.z) || 1, [x, z] = grid.snap(gate.x + ((spawn.x - gate.x) / d) * 5, gate.z + ((spawn.z - gate.z) / d) * 5); this.player.place(x, z, Math.atan2(spawn.x - x, spawn.z - z)); this.tell('ride', false)
  }
  /** Into the interview room. Neighbours keep gossiping while you sit there. */
  async hold(officer: string) {
    this.paused = true; await new Promise((r) => setTimeout(r, 40)); const c = (this.held = this.cell ??= new Custody()); c.enter(officer)
    this.stage.scene.remove(this.town.group); this.stage.scene.add(c.group); useLights(c.town.lights, 16); this.heatMesh.visible = false; this.wasNight = this.stage.night; this.stage.night = true
    this.near = null; this.atGate = false; this.tell('near', null, null); this.paused = false
  }
  /** Back out on the street, after dark if they kept you long enough. */
  free(late: boolean) {
    const c = this.held; if (!c) return; this.stage.scene.remove(c.group); this.stage.scene.add(this.town.group); useLights(this.town.lights, this.town.data.half); this.held = null
    this.stage.night = this.wasNight || late; this.tell('night', this.stage.night); this.player.person!.sit = false; const s = this.town.spawn; this.player.place(s.x, s.z, s.face)
  }
  async go(id: TownId, progress: (k: number) => void) {
    this.paused = true; progress(0.05); await new Promise((r) => setTimeout(r, 40))
    if (this.town) this.stage.scene.remove(this.town.group); this.play.lose(); this.crowd.rush = this.walkers.rush = null
    let b = this.built.get(id)
    if (!b) { const town = buildTown(id, this.data); b = { town, traffic: new Traffic(town) }; this.built.set(id, b) }
    progress(0.4); this.town = b.town; this.traffic = b.traffic; this.stage.scene.add(this.town.group); useLights(this.town.lights, this.town.data.half)
    await this.crowd.enter(this.town, (k) => progress(0.4 + k * 0.45)); await this.walkers.enter(this.town); this.police.enter(this.town)
    const s = this.town.spawn; this.player.place(s.x, s.z, s.face); this.heatMesh.scale.setScalar(this.town.data.half * 2); this.paused = false; this.tell('town', this.town)
  }
  dress() { this.player.person?.dispose(); this.player.person = new Person(this.look, 24, 'you'); this.stage.scene.add(this.player.person.root) }

  /** Puts a story of the game's own on the front page. */
  publish(s: { title: string; body: string; who?: string }) { const n: Story = { ...s, at: performance.now(), read: false, final: false }; this.news.unshift(n); this.tell('news', n) }

  /** Everything the brain says comes through here. */
  private event(e: BrainEvent) {
    const now = performance.now()
    if (e.type === 'headline') {
      const s = { title: e.title, body: e.body, at: now, read: false, final: !!e.final, who: this.book.get(e.rumourId)?.heard.keys().next().value }; this.news.unshift(s)
      if (e.final) { const r = this.book.get(e.rumourId); if (r) r.over = true; this.play.suspect(12) }
      this.tell('news', s); return
    }
    const a = this.crowd.byId.get(e.from), b = this.crowd.byId.get(e.to); if (!a || !b) return
    if (this.book.chat(e, now, { town: b.town, x: b.x, z: b.z })) { this.tell('heard'); this.play.heard(this.book.get(e.rumourId)!, e.to, e.version!) } else if (!e.rumourId) b.feel(Math.random() < 0.5 ? 'laugh' : 'angry', 5)
    if (e.via === 'phone') {
      const m = { from: e.from, to: e.to, text: e.lines[0]?.text ?? '', reply: e.lines[1]?.text ?? '', at: now }; this.messages.unshift(m); this.messages.length = Math.min(this.messages.length, 60); this.tell('message', m)
      for (const k of [a, b]) if (k.person) { k.person.phone = true; setTimeout(() => k.person && (k.person.phone = false), 5000) }
      return
    }
    const each = 2.7, total = e.lines.length * each
    if (a.town === b.town && !this.busy(a) && !this.busy(b)) { this.crowd.converse(a, b, total); this.crowd.converse(b, a, total) }
    e.lines.forEach((l, i) => setTimeout(() => this.crowd.byId.get(l.speaker)?.say(l.text, each + 0.3), i * each * 1000))
  }
  private busy(a: Agent) { return a === this.talkingTo }

  startTalk() { const a = this.near; if (!a) return null; this.play.jobs.once('meet', a.p.id); this.talkingTo = a; this.crowd.converse(a, this.player, 9999); a.person!.wave = 0.9; this.player.face = Math.atan2(a.x - this.player.x, a.z - this.player.z); return a }
  endTalk() { const a = this.talkingTo; if (a) { a.talk = 1.2; a.wait = 1.5 } this.talkingTo = null }
  async whisper(a: Agent, text: string) {
    const r = await this.brain.whisper(a.p.id, text, this.name); this.trust.set(a.p.id, r.trust)
    if (r.believed && r.rumourId && this.book.whisper(r.rumourId, text, performance.now(), a.p.id, { town: a.town, x: a.x, z: a.z })) { this.tell('heard'); this.play.heard(this.book.get(r.rumourId)!, a.p.id, text) }
    this.play.whispered(a, r.believed)
    // Gossip is a trade: the first time someone believes you, you learn a secret in return.
    const others = NPCS.filter((n) => n.id !== a.p.id && !this.secrets.has(n.id)), swap = r.believed && others.length ? others[Math.floor(Math.random() * others.length)] : null
    if (swap) { this.secrets.add(swap.id); this.play.check() }
    return { ...r, swap }
  }
  get reach() { const r = this.book.all.filter((x) => !x.over).sort((a, b) => b.heard.size - a.heard.size)[0]; return r?.heard.size ?? 0 }
  get mood() { const n = this.reach; return n >= 40 ? 'Full panic' : n >= 20 ? 'Kancheong' : n >= 6 ? 'Kaypoh' : n ? 'Whispers' : 'Chill' }

  /** Paints where a rumour has been heard, for the ground glow and the map. */
  drawHeat(c: CanvasRenderingContext2D, town: TownId, size: number, half: number, wide = 1) {
    c.clearRect(0, 0, size, size); const k = size / (half * 2), dot = (x: number, z: number, q: number, a: number) => { const r = q * wide, X = (x + half) * k, Z = (z + half) * k, g = c.createRadialGradient(X, Z, 0, X, Z, r * k); g.addColorStop(0, `rgba(226,32,24,${a})`); g.addColorStop(0.4, `rgba(255,120,20,${a * 0.62})`); g.addColorStop(0.72, `rgba(255,196,40,${a * 0.3})`); g.addColorStop(1, 'rgba(255,220,80,0)'); c.fillStyle = g; c.fillRect(X - r * k, Z - r * k, r * k * 2, r * k * 2) }
    for (const r of this.book.all) if (!r.over) for (const q of r.heard.values()) { if (q.town === town) dot(q.x, q.z, 15, 0.5); const a = this.crowd.byId.get(q.npc)!; if (a.town === town && town === this.town.id) dot(a.x, a.z, 8, 0.55) }
  }

  private loop = (now: number) => {
    requestAnimationFrame(this.loop)
    const raw = now - this.last, dt = Math.min(0.05, Math.max(0, raw) / 1000); this.last = now; if (this.paused) return
    this.span += raw; if (++this.frames >= 40) { this.fps = (this.frames * 1000) / this.span; this.frames = this.span = 0; if (document.visibilityState === 'visible' && this.fps < 48 && this.fps > 5) { if (++this.slow === 3 && this.stage.scale > 0.75) { this.stage.scale = Math.max(0.75, this.stage.scale - 0.25); this.stage.size(); this.slow = 0 } } else this.slow = 0 }
    if (this.mode !== 'play') { this.studio.draw(dt); return }
    const { player: p, town, crowd, stage } = this, here = crowd.here()
    input.on = !document.body.classList.contains('modal'); crowd.evening = stage.night
    if (this.held) { this.questioned(dt, now); return }
    if (this.riding) { this.onTrain(dt, now); return }
    this.panic = this.reach >= 20 ? 1 : 0
    for (const a of here) a.panic = !!this.panic && this.book.knows(a.p.id) && a.p.gossip > 0.42
    p.update(dt, town.grid, this.traffic.cars, town.lifts); if (p.lift && !p.lift.deck && p.y > 2.4) { this.tell('board'); return } crowd.update(dt, p, stage.cam.position); this.walkers.update(dt, p, stage.cam, !!this.talkingTo); this.play.update(dt); this.police.update(dt); this.quests.update(dt); this.traffic.update(dt, [p, ...here])
    for (const u of town.updaters) u(now / 1000, dt)
    if (Math.hypot(p.vx, p.vz) > 5.5 && now > this.bumped) { const a = here.find((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.85 && o !== this.talkingTo); if (a) { this.bumped = now + 2500; a.say(['Oi! Watch where you are going!', 'Aiyo! Slowly lah!', 'Eh, never say sorry one ah?'][Math.floor(Math.random() * 3)], 2.6); a.feel('angry', 3); a.wait = 2; a.path = []; this.trust.set(a.p.id, Math.max(0, (this.trust.get(a.p.id) ?? 60) - 4)) } }
    this.beat += dt
    if (this.beat > 1) {
      this.beat -= 1; this.brain.tick(crowd.agents.filter((a) => a !== this.talkingTo).map((a) => ({ id: a.p.id, town: a.town, x: a.x, z: a.z })))
      this.heatMesh.visible = this.heat; if (this.heat) { this.drawHeat(this.heatCanvas.getContext('2d')!, town.id, 512, town.data.half); ((this.heatMesh.material as THREE.MeshBasicMaterial).map!).needsUpdate = true }
    }
    {
      let best: Agent | null = null, d = 6; if (!this.talkingTo) for (const a of here) { const l = Math.hypot(a.x - p.x, a.z - p.z), q = l < 3.3 ? l * (1.45 - 0.75 * ((-Math.sin(p.yaw) * (a.x - p.x) - Math.cos(p.yaw) * (a.z - p.z)) / (l || 1))) : 9; if (q < d) { d = q; best = a } } // whoever you are looking at wins over whoever is nearest
      const gate = Math.hypot(town.gate.x - p.x, town.gate.z - p.z) < 4.5
      if (gate && d > 0.9) best = null // at the fare gates the train comes first, unless you are right in front of someone
      if (best !== this.near || gate !== this.atGate) { this.near = best; this.atGate = gate; this.tell('near', best, best ? 'talk' : gate ? 'train' : null) }
      p.camera(stage.cam, town.grid, dt); this.closeUp(dt)
    }
    for (const f of this.every) f(dt, now)
    stage.render(now / 1000, dt, p.x, p.z, town.grid.roof(p.x, p.z) > 0)
  }
  /** One frame on the platform or the train. The towns carry on without you. */
  private onTrain(dt: number, now: number) {
    const { player: p, stage, crowd } = this, r = this.ride!, away = { x: 1e4, z: 1e4 }
    p.update(dt, r.town.grid, [], r.town.lifts); if (p.floor < -0.9) { this.tell('board'); return } r.update(dt, p); crowd.update(dt, away, this.nowhere); this.quests.update(dt)
    if ((this.beat += dt) > 1) { this.beat -= 1; this.brain.tick(crowd.agents.map((a) => ({ id: a.p.id, town: a.town, x: a.x, z: a.z }))) }
    if (r.near !== this.atGate) { this.atGate = r.near; this.tell('near', null, r.near ? 'exit' : null) }
    p.camera(stage.cam, r.town.grid, dt); r.sway(stage.cam, now / 1000)
    for (const f of this.every) f(dt, now)
    stage.render(now / 1000, dt, p.x, p.z, true)
  }
  private questioned(dt: number, now: number) {
    const { stage, crowd } = this; this.held!.update(dt, this.player.person!, stage.cam); crowd.update(dt, { x: 1e4, z: 1e4 }, this.nowhere)
    if ((this.beat += dt) > 1) { this.beat -= 1; this.brain.tick(crowd.agents.map((a) => ({ id: a.p.id, town: a.town, x: a.x, z: a.z }))) }
    stage.render(now / 1000, dt, 0, 0, true)
  }
  private nowhere = new THREE.Vector3(1e4, 0, 1e4)
  /** Over-the-shoulder shot while you talk, framed in the part of the screen above the whisper box. */
  private closeUp(dt: number) {
    const { player: p, stage: { cam }, town: { grid } } = this; if (this.talkingTo) this.framed = this.talkingTo
    const a = this.framed, on = this.talkingTo && !p.first; this.shot = lerp(this.shot, on ? 1 : 0, ease(on ? 5 : 8, dt)); if (!a?.person || this.shot < 0.004) return
    const l = Math.hypot(a.x - p.x, a.z - p.z) || 1, dx = (a.x - p.x) / l, dz = (a.z - p.z) / l, head = 1.62 * a.person.height, y = Math.max(head, 1.45) + 0.12
    const side = [1, -1].find((s) => !grid.hits(p.x - dx * 1.1 - dz * 1 * s, y, p.z - dz * 1.1 + dx * 1 * s)); if (!side) return
    this.lens.position.set(p.x - dx * 0.7 - dz * 1.05 * side, y, p.z - dz * 0.7 + dx * 1.05 * side); this.lens.lookAt(a.x, head - 0.5, a.z)
    cam.position.lerp(this.lens.position, this.shot); cam.quaternion.slerp(this.lens.quaternion, this.shot)
  }
  private shot = 0; private framed: Agent | null = null; private lens = new THREE.PerspectiveCamera()
  private maps = new Map<TownId, { map: HTMLCanvasElement; half: number }>()
  /** Flat map of any town, drawn from the map data even if you have not been there yet. */
  townMap(id: TownId) { let m = this.maps.get(id); if (!m) { const t = this.built.get(id)?.town ?? new Town(id, this.data[id]); if (!this.built.has(id)) t.drawMap(); m = { map: t.map, half: t.data.half }; this.maps.set(id, m) } return m }
  profile(id: string) { return npcById.get(id)! }
}

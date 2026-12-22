import * as THREE from 'three'
import type { Game } from '../game.ts'
import { ease, lerp } from '../util.ts'
import { h, root } from './dom.ts'
import { portrait } from './portraits.ts'
import { icon } from './icons.ts'
import { SKIN } from '../wardrobe.ts'
import { tone } from './who.ts'

/** The phone. In first person it is a real object in your hand, with the screen laid exactly over the glass. */
export class Phone {
  open = false; private el: HTMLElement; private view = h('div', { className: 'view' }); private tab: 'news' | 'chats' = 'news'; private group = 'class'; private rig = new THREE.Group(); private glass: THREE.Mesh; private k = 0; private g: Game; private v = new THREE.Vector3(); private was = false
  constructor(g: Game) {
    this.g = g
    const tab = (t: 'news' | 'chats', label: string) => h('button', { type: 'button', onclick: () => { this.tab = t; this.draw() } }, icon(t === 'news' ? 'news' : 'chat'), label)
    this.el = h('section', { id: 'phone', hidden: true, role: 'dialog', 'aria-label': 'Your phone' }, h('div', { className: 'bar' }, h('time'), h('span', {}, 'Lah-Tel 5G')), this.view, h('nav', {}, tab('news', 'News'), tab('chats', 'Group chats')))
    root.append(this.el); g.listen('news', () => this.draw()); g.listen('message', () => this.draw()); g.listen('group', () => this.draw())
    const m = (c: string, r = 0.7) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); this.rig.add(o); return o }
    const W = 0.1, H = 0.2, s = new THREE.Shape(), r = 0.013, w = W / 2 + 0.004, t = H / 2 + 0.004
    s.moveTo(-w + r, -t); s.lineTo(w - r, -t); s.quadraticCurveTo(w, -t, w, -t + r); s.lineTo(w, t - r); s.quadraticCurveTo(w, t, w - r, t); s.lineTo(-w + r, t); s.quadraticCurveTo(-w, t, -w, t - r); s.lineTo(-w, -t + r); s.quadraticCurveTo(-w, -t, -w + r, -t)
    add(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 3 }), m('#1a1c20', 0.35), 0, 0, -0.0105)
    this.glass = add(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#f7f2e6' }), 0, 0, 0.0002)
    const cap = (rad: number, len: number) => new THREE.CapsuleGeometry(rad, len, 6, 12)
    this.skin = m('#c98f62'); this.sleeve = m('#e6a92f')
    add(new THREE.SphereGeometry(0.045, 20, 14), this.skin, 0.02, -0.075, -0.04).scale.set(1, 1.25, 0.55)
    for (let i = 0; i < 4; i++) { add(cap(0.0095, 0.035), this.skin, -0.06, -0.035 - i * 0.021, -0.012, 0.5, 0, 0.12); add(cap(0.0095, 0.05), this.skin, -0.036, -0.035 - i * 0.021, -0.026, 0, 0, 1.45) } // fingers wrap round the back
    add(cap(0.0125, 0.045), this.skin, 0.061, -0.05, -0.004, 0.15, 0, 0.28); add(cap(0.034, 0.12), this.skin, 0.045, -0.17, -0.06, -0.35, 0, 0.32); add(cap(0.05, 0.2), this.sleeve, 0.105, -0.31, -0.115, -0.35, 0, 0.36)
    this.rig.visible = false; g.stage.cam.add(this.rig); g.every.push((dt) => this.update(dt))
  }
  private skin: THREE.MeshStandardMaterial; private sleeve: THREE.MeshStandardMaterial

  toggle(on = !this.open) {
    if (on === this.open) return; this.open = on; document.body.classList.toggle('phoning', on); const p = this.g.player
    if (on) { this.was = p.first; p.first = true; this.skin.color.set(SKIN[this.g.look.skin - 1]); this.sleeve.color.set(this.g.look.topColor ?? '#e6a92f'); if (document.pointerLockElement) document.exitPointerLock(); this.draw() }
    else { p.first = this.was; if (p.person) p.person.phone = false }
  }
  private draw() {
    if (!this.open) return
    const ago = (t: number) => { const s = Math.round((performance.now() - t) / 1000); return s < 60 ? 'Just now' : `${Math.floor(s / 60)} min ago` }, [a, b] = this.el.querySelectorAll('nav button'); a.setAttribute('aria-pressed', String(this.tab === 'news')); b.setAttribute('aria-pressed', String(this.tab === 'chats'))
    this.el.querySelector('time')!.textContent = new Date(new Date().setHours(this.g.stage.night ? 21 : new Date().getHours())).toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit' })
    if (this.g.news.some((s) => !s.read)) { for (const s of this.g.news) s.read = true; this.g.tell('read') }
    if (this.tab === 'news') this.view.replaceChildren(h('header', { className: 'masthead' }, h('h3', {}, 'The Strait-Up Times'), h('span', {}, 'All the news that somebody said')), ...this.g.news.map((s, i) => h('article', { className: `${i ? '' : 'lead'}${s.final ? ' final' : ''}` }, h('b', { className: 'flash' }, s.final ? 'Correction' : i ? 'Earlier' : 'Breaking'), !i && s.who && h('figure', {}, portrait(s.who), h('figcaption', {}, `${this.g.profile(s.who).name}, who "heard it first"`)), h('h4', {}, s.title), h('p', {}, s.body), h('time', {}, ago(s.at)))), ...(this.g.news.length ? [] : [h('p', { className: 'none' }, 'A quiet day. Nothing has happened in Jurong. Go and whisper something.')]))
    else {
      const gs = this.g.play.groups, q = gs.find((x) => x.id === this.group); if (q) q.unread = 0
      const tabs = h('div', { className: 'groups' }, ...[...gs, { id: 'all', name: 'Neighbours', unread: 0 }].map((x) => h('button', { type: 'button', 'aria-pressed': String(x.id === this.group), onclick: () => { this.group = x.id; this.draw() } }, x.name, x.unread ? h('i', {}, String(x.unread)) : null)))
      this.view.replaceChildren(tabs, h('header', { className: 'chat' }, h('h3', {}, q?.name ?? 'Neighbours'), h('span', {}, `${q?.who.length ?? 100} members`)), ...(q ? q.posts.map((m) => h('div', { className: 'msg' }, portrait(m.from), h('div', { style: `background:${tone(m.from)}` }, h('b', {}, this.g.profile(m.from).name), h('p', {}, m.text), m.like && h('em', {}, m.like)))) : this.g.messages.slice(0, 25).map((m) => h('div', { className: 'pairup' }, h('div', { className: 'msg' }, portrait(m.from), h('div', { style: `background:${tone(m.from)}` }, h('b', {}, this.g.profile(m.from).name), h('p', {}, m.text))), h('div', { className: 'msg reply' }, h('div', { style: `background:${tone(m.to)}` }, h('b', {}, this.g.profile(m.to).name), h('p', {}, m.reply)), portrait(m.to))))),
        ...((q ? q.posts : this.g.messages).length ? [] : [h('p', { className: 'none' }, 'No messages yet. Once a rumour gets going, the group chats wake up.')]))
    }
  }
  private update(dt: number) {
    const p = this.g.player; this.k = lerp(this.k, this.open ? 1 : 0, ease(this.open ? 9 : 14, dt))
    const first = p.first, live = this.k > 0.02; if (p.person) p.person.phone = this.open
    this.rig.visible = live && first; this.el.hidden = !live || !this.open; this.el.classList.toggle('held', first); if (!live) return
    if (!first) { this.el.style.cssText = ''; return }
    const q = 1 - this.k, bob = Math.sin(performance.now() / 700) * 0.0012, x = innerWidth > 800 ? 0.045 : 0
    this.rig.position.set(x + q * 0.12, -0.012 - q * 0.34 + bob, -0.27 + q * 0.06); this.rig.rotation.set(-q * 1.2, q * 0.5, -q * 0.5)
    this.g.stage.cam.updateMatrixWorld(); this.rig.updateMatrixWorld(true)
    const at = (a: number, b: number) => { this.v.set(a, b, 0).applyMatrix4(this.glass.matrixWorld).project(this.g.stage.cam); return [((this.v.x + 1) / 2) * innerWidth, ((1 - this.v.y) / 2) * innerHeight] }, [l, t] = at(-0.05, 0.1), [r, b] = at(0.05, -0.1)
    this.el.style.cssText = `left:${l}px;top:${t}px;width:330px;height:660px;transform:scale(${(r - l) / 330},${(b - t) / 660});opacity:${this.k > 0.93 ? 1 : 0}`
  }
}

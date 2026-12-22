import * as THREE from 'three'
import type { Game } from '../game.ts'
import type { Agent } from '../npcs.ts'
import { h, root, sound } from './dom.ts'
import { portrait } from './portraits.ts'
import { icon } from './icons.ts'
import { ask, talkBack } from './play.ts'
import { VOICE } from '../data/voices.ts'
import { rumour } from '../brain/smalltalk.ts'
import { tone } from './who.ts'
import { CODE, TOWN, closeButton, closeModal, modal } from './screens.ts'

const MOODS = ['Chill', 'Whispers', 'Kaypoh', 'Kancheong', 'Full panic']

const IDEAS = ['The MRT is shutting down tomorrow', 'There is a crocodile in Jurong Lake', 'Chicken rice is free today', 'All exams are cancelled', 'Kopi will cost 8 dollars soon', 'Someone found gold under the void deck']

const FACE: Record<string, string> = { shock: '😱', cry: '😭', laugh: '😂', angry: '😡' }

export function hud(g: Game) {
  const mood = h('b'), count = h('span'), steps = MOODS.map(() => h('i')), place = h('h2'), code = h('i'), prompt = h('div', { id: 'prompt', hidden: true }), toasts = h('div', { id: 'toasts', role: 'status' }), labels = h('div', { id: 'labels', 'aria-hidden': 'true' })
  const mini = h('canvas', { width: 200, height: 200 }), badge = h('i', { hidden: true })
  const el = h('div', { id: 'hud' },
    h('div', { id: 'status' }, h('div', { className: 'sign' }, code, place), h('div', { className: 'mood' }, mood, h('div', { className: 'steps' }, ...steps)), h('p', {}, count)),
    h('div', { id: 'mini' }, mini), prompt, toasts,
    h('nav', { id: 'keys' }, ...([['P', 'Phone', 'phone'], ['H', 'Heatmap', 'heat'], ['T', 'Who told whom', 'tree'], ['N', 'The 100', 'people'], ['M', 'Quests', 'star'], ['C', 'Wardrobe', 'top'], ['L', 'Night', 'moon'], ['Esc', 'Controls', 'help']] as const).map(([k, t, pic]) => h('button', { type: 'button', id: `key-${k}`, onclick: () => dispatchEvent(new KeyboardEvent('keydown', { code: k === 'Esc' ? 'Escape' : `Key${k}` })) }, icon(pic), h('span', {}, t), h('kbd', {}, k), k === 'P' ? badge : null))))
  root.append(labels, el)

  const status = () => { const n = g.reach; mood.textContent = g.mood; count.textContent = n ? n === 1 ? 'One person believes it' : `${n} of 100 people believe it` : 'No rumours yet. Find someone and press E.'; steps.forEach((s, i) => (s.className = i <= MOODS.indexOf(g.mood) ? 'on' : '')); el.dataset.mood = String(MOODS.indexOf(g.mood)); badge.hidden = !g.news.some((s) => !s.read) }
  const toast = (text: string, kind = 'info') => { const t = h('div', { className: `toast ${kind}` }, kind === 'news' && h('b', {}, 'The Strait-Up Times'), text, kind === 'news' && h('small', {}, 'Press P to read it')); toasts.prepend(t); while (toasts.children.length > 3) toasts.lastElementChild!.remove(); setTimeout(() => t.classList.add('gone'), kind === 'news' ? 7000 : 4000); setTimeout(() => t.remove(), kind === 'news' ? 7400 : 4400) }
  let wasPanic = false
  g.listen('heard', () => { status(); sound.pop(); if (g.panic && !wasPanic) { sound.panic(); toast('People are panicking. Look around you.') } wasPanic = !!g.panic })
  g.listen('night', (on) => { const b = el.querySelector('#key-L')!; b.querySelector('svg')!.replaceWith(icon(on ? 'sun' : 'moon')); b.querySelector('span')!.textContent = on ? 'Day' : 'Night' })
  g.listen('read', status); g.listen('news', (s) => { status(); sound.buzz(); toast(s.title, 'news') }); g.listen('toast', toast)
  g.listen('town', (t) => { place.textContent = TOWN[t.id]; code.textContent = CODE[t.id]; status() })
  g.listen('near', (a, k) => { prompt.hidden = !k; prompt.replaceChildren(...(k === 'talk' ? [portrait(a!.p.id), h('span', {}, 'Talk to ', h('b', {}, a!.p.name), h('small', {}, a!.p.job)), h('kbd', {}, 'E')] : k === 'train' ? [icon('turn'), h('span', {}, h('b', {}, 'Tap in'), h('small', {}, 'Go up to the platform')), h('kbd', {}, 'E')] : k === 'exit' ? [icon('turn'), h('span', {}, h('b', {}, `Exit to ${TOWN[g.ride!.at]}`), h('small', {}, 'Down the escalator')), h('kbd', {}, 'E')] : [])) })
  place.textContent = TOWN[g.town.id]; code.textContent = CODE[g.town.id]; status()

  // Name tags and speech bubbles, drawn over the 3D view
  const tags = new Map<Agent, { el: HTMLElement; name: HTMLElement; text: HTMLElement; w: string }>(), v = new THREE.Vector3(), eye = new THREE.Vector3()
  const name = (e: HTMLElement, c: string) => { if (e.style.background !== c) { e.style.background = c; e.style.color = c && 'var(--ink)' } }
  const c = mini.getContext('2d')!, heat = document.createElement('canvas'); heat.width = heat.height = 256; let tick = 0
  g.every.push((dt, now) => {
    if (g.mode !== 'play' || g.riding) { labels.hidden = true; return }
    labels.hidden = false; const cam = g.stage.cam; eye.copy(cam.position); let shown = 0
    const mark = (a: Agent) => (g.quests.step?.who === a.p.id ? '?' : g.quests.offer(a.p.id) ? '!' : '')
    const list = g.crowd.here().map((a) => ({ a, d: Math.hypot(a.x - eye.x, a.z - eye.z) })).filter((o) => o.d < 34).sort((p, q) => p.d - q.d), seen = new Set<Agent>()
    for (const { a, d } of list) {
      const talk = a.bubble.until > now, knows = g.book.knows(a.p.id); if (!a.person || shown >= 14 || !(talk || d < 13 || (g.heat && knows) || (d < 26 && mark(a)))) continue
      a.person.headWorld(v); if (g.talkingTo && a !== g.talkingTo) continue
      let blocked = false; for (let k = 1; k < d * 1.4; k++) { const t = k / (d * 1.4); if (g.town.grid.hits(eye.x + (v.x - eye.x) * t, eye.y + (v.y - eye.y) * t, eye.z + (v.z - eye.z) * t)) { blocked = true; break } }
      v.project(cam); if (blocked || v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.1) continue
      let t = tags.get(a); if (!t) { const name = h('span'), text = h('p'); t = { el: h('div', { className: 'tag' }, text, name), name, text, w: '' }; text.style.background = tone(a.p.id); tags.set(a, t); labels.append(t.el) }
      const f = a.moodUntil > now ? FACE[a.mood] ?? '' : ''; if (t.name.dataset.f !== f) { t.name.dataset.f = f; t.name.textContent = f ? `${f} ${a.p.name}` : a.p.name }
      const w = talk ? a.bubble.text : ''; if (t.w !== w) { t.w = w; t.text.textContent = w }
      t.el.dataset.q = mark(a); name(t.name, talk ? tone(a.p.id) : ''); t.el.className = `tag${talk ? ' talk' : ''}${knows ? ' knows' : ''}`; t.el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px,${((1 - v.y) / 2) * innerHeight}px) translate(-50%,-100%) scale(${Math.max(0.72, Math.min(1, 9 / d))})`; t.el.style.zIndex = String(1000 - Math.round(d * 10)); seen.add(a); shown++
    }
    for (const [a, t] of tags) if (!seen.has(a)) { t.el.remove(); tags.delete(a) }
    if ((tick += dt) < 0.12) return; tick = 0
    const H = g.town.data.half, S = 200, z = 1.25, k = 1024 / (H * 2), p = g.player
    c.clearRect(0, 0, S, S); c.save(); c.fillStyle = '#dfeee2'; c.fillRect(0, 0, S, S); c.translate(100, 100); c.rotate(p.yaw); c.scale(z, z); c.translate(-p.x, -p.z)
    c.drawImage(g.town.map, 0, 0, 1024, 1024, -H, -H, 1024 / k, 1024 / k); if (g.heat) { g.drawHeat(heat.getContext('2d')!, g.town.id, 256, H); c.drawImage(heat, -H, -H, H * 2, H * 2) }
    for (const a of g.crowd.here()) { c.fillStyle = g.book.knows(a.p.id) ? '#f0513c' : '#1d2440'; c.beginPath(); c.arc(a.x, a.z, 2.3, 0, 7); c.fill() }
    const dot = (x: number, z: number, r: number, fill: string) => { c.fillStyle = fill; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); c.stroke() }
    for (const k of g.police.cops) dot(k.x, k.z, 4.4, '#2458d6'); if (g.play.raj) dot(g.play.raj.x, g.play.raj.z, 4.4, '#d3201a')
    for (const a of g.crowd.here()) if (g.quests.offer(a.p.id)) dot(a.x, a.z, 4, '#ffc52e')
    const aim = g.quests.target(); if (aim) { const ax = aim.x - p.x, az = aim.z - p.z, f = Math.max(1, Math.hypot(ax, az) / 66); dot(p.x + ax / f, p.z + az / f, 6, '#ffa800') }
    const gx = g.town.gate.x - p.x, gz = g.town.gate.z - p.z, far = Math.max(1, Math.hypot(gx, gz) / 70); c.fillStyle = '#0a8a4a'; c.beginPath(); c.arc(p.x + gx / far, p.z + gz / far, 6, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); c.restore()
    c.save(); c.translate(100, 100); c.rotate(p.yaw - p.face + Math.PI); c.fillStyle = '#f0513c'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, -12); c.lineTo(9, 9); c.lineTo(0, 4); c.lineTo(-9, 9); c.closePath(); c.fill(); c.stroke(); c.restore()
  })
  return { toast }
}

export function whisperBox(g: Game) {
  const a = g.startTalk(); if (!a) return
  let busy = false; const n = a.p, trust = h('i'), feel = h('span'), log = h('div', { className: 'log', role: 'log', tabIndex: 0, 'aria-label': 'Conversation' }), first = n.name.split(' ').slice(0, 2).join(' ')
  /** Your words sit on the right in yellow, theirs on the left in their own colour. */
  const add = (text: string, me = false, extra = '') => { const b = h('p', { className: `${me ? 'me' : 'them'} ${extra}` }, h('b', {}, me ? 'You' : first), text); if (!me) b.style.background = tone(n.id); log.append(b); log.scrollTop = log.scrollHeight; return b }
  const setTrust = (t: number) => { trust.style.transform = `scaleX(${t / 100})`; feel.textContent = t < 25 ? 'Does not trust you' : t < 50 ? 'Suspicious of you' : t < 80 ? 'Trusts you' : 'Trusts you a lot' }; setTrust(g.trust.get(n.id) ?? 60)
  const input = h('input', { maxLength: 200, placeholder: 'Say hi, ask something or spread a rumour', autocomplete: 'off', 'aria-label': 'Say something', 'data-focus': '' }), send = h('button', { className: 'go', type: 'submit' }, 'Say it')
  const reply = (you: string, t: string) => { add(you, true); add(t); a.say(t, 5); sound.pop() }
  const submit = async (e: Event) => {
    e.preventDefault(); const text = input.value.trim(); if (busy || !text) return
    const news = rumour(text), before = [...log.children].slice(-6).map((e) => e.textContent!)
    busy = send.disabled = true; add(text, true); input.value = ''; const wait = add('...')
    try {
      if (!news) { const t = await talkBack(g, a, text, before); wait.lastChild!.textContent = t; a.say(t, 5); sound.pop(); return }
      const r = await g.whisper(a, news); wait.lastChild!.textContent = r.reply; wait.append(h('em', { className: r.believed ? 'yes' : 'no' }, r.believed ? 'Believes you' : 'Does not believe you')); a.say(r.reply, 5); setTrust(r.trust); r.believed ? sound.whisper() : sound.no(); g.quests.onChange()
      if (r.swap) add(`Since you told me, I tell you one. ${r.swap.name} told me: "${VOICE.get(r.swap.id)!.secret}."`, false, 'secret')
      if (r.believed) { tell.hidden = false; done.textContent = 'Watch it spread' }
    } catch { wait.lastChild!.textContent = 'Sorry ah, too noisy. Say again?' } finally { busy = send.disabled = false; log.scrollTop = log.scrollHeight; input.focus() }
  }
  const done = h('button', { className: 'plain', type: 'button', onclick: closeModal }, 'Walk away')
  const chip = (t: string, f: () => void, className = '') => h('button', { type: 'button', className, onclick: f }, t)
  const direct = () => g.book.all.some((r) => !r.over && r.heard.get(n.id)?.from === 'you')
  const tell = chip('Keep my name out of it', () => { reply('Please don\'t tell anyone it was me.', g.police.hush(a)); setTrust(g.trust.get(n.id) ?? 60) }, 'deny'); tell.hidden = !direct()
  const ideas = [...IDEAS].sort(() => Math.random() - 0.5).slice(0, 2), job = h('div', { className: 'job-offer' })
  const quest = () => { const q = g.quests.talk(a); job.replaceChildren(); job.hidden = !q; if (!q) return; add(q.say); job.append(h('button', { type: 'button', className: 'go', onclick: () => { add(q.button, true); q.act(); sound.whisper(); quest() } }, q.button)) }
  const el = h('section', { id: 'whisper', className: 'panel', role: 'dialog', 'aria-label': `Talk to ${n.name}` }, closeButton(), portrait(n.id), h('div', {},
    h('h2', {}, n.name), h('p', { className: 'job' }, `${n.job}. ${n.personality}.`), h('div', { className: 'trust' }, h('div', { className: 'meter' }, trust), feel), log, job,
    h('form', { onsubmit: submit }, input, send, done), h('div', { className: 'chips' }, h('span', {}, 'Ask'), ...['What have you heard?', 'Who told you?', 'How are you?', 'Got secret?'].map((t) => chip(t, () => reply(t, ask(g, a, t)))), g.play.suspicion > 5 && chip('It wasn\'t me!', () => { reply('It wasn\'t me!', g.play.deny(a)); setTrust(g.trust.get(n.id) ?? 60) }, 'deny'), tell), h('div', { className: 'chips' }, h('span', {}, 'Gossip'), ...ideas.map((t) => chip(t, () => { input.value = t; input.focus() })))))
  modal(el, () => g.endTalk()); add(n.catchphrase); quest()
}

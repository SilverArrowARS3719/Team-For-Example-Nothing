import * as THREE from 'three'
import type { Game } from '../game.ts'
import type { Agent } from '../npcs.ts'
import { NPCS } from '../npcs.ts'
import { MISSIONS } from '../play.ts'
import { JOBS } from '../jobs.ts'
import { QUESTS } from '../quests.ts'
import type { Chaser } from '../chaser.ts'
import { VOICE } from '../data/voices.ts'
import { converse } from '../brain/real.ts'
import { smalltalk } from '../brain/smalltalk.ts'
import { beep, h, root, rumble, sound, speak } from './dom.ts'
import { portrait } from './portraits.ts'
import { CODE, TOWN, closeButton, closeModal, loading, modal } from './screens.ts'
import { ending, minutes, questions, type Kind } from '../questions.ts'

const coin = (n: number) => h('span', { className: 'coin' }, String(n))

/** Coins, suspicion, the mission card, the chase and the front page. */
export function playHud(g: Game) {
  const p = g.play, steps = h('div', { className: 'walked' }), purse = h('b'), heat = h('i'), word = h('span'), police = h('div', { className: 'case', role: 'status', hidden: true }), task = h('button', { type: 'button', className: 'task', onclick: () => missions(g) })
  document.getElementById('status')!.append(h('div', { className: 'purse' }, h('div', { className: 'sus' }, h('span', {}, 'Suspicion'), h('div', { className: 'meter' }, heat), word), h('div', { className: 'coins', title: 'Coins' }, purse)), steps, police, task)
  let key = ''
  const draw = () => {
    purse.textContent = String(p.coins); steps.textContent = `Walked ${Math.floor(p.jobs.have.walk ?? 0)} of ${JOBS[0].goal} m for ${JOBS[0].coins} coins`; heat.style.transform = `scaleX(${p.suspicion / 100})`; heat.style.background = p.suspicion > 60 ? 'var(--coral)' : p.suspicion > 30 ? '#e0a100' : 'var(--jade)'; word.textContent = p.raj ? 'Run!' : p.suspicion > 60 ? 'High' : p.suspicion > 30 ? 'Rising' : 'Low'
    const c = g.police.open; police.hidden = !c && !g.police.wanted; police.classList.toggle('hot', g.police.wanted); police.textContent = g.police.wanted ? 'Wanted! Get out of sight, change clothes, or catch a train' : c ? `Police are asking ${g.profile(c.at).name}. ${c.steps === 1 ? 'You are next in the chain!' : `${c.steps} people away from you.`}` : ''
    const q = g.quests.now, s = g.quests.step; if (q && s) { const to = g.quests.target(), far = to && to.town !== g.town.id ? ` in ${TOWN[to.town]}` : '', left = Math.ceil(g.quests.left), k2 = `${q.id}${g.quests.at}${far}${left}${g.quests.progress}`; if (k2 === key) return; key = k2; task.replaceChildren(h('b', {}, q.title), h('small', {}, s.text + far), h('span', {}, s.test ? `${g.quests.progress} of ${s.count}` : `Step ${g.quests.at + 1} of ${q.steps.length}${left > 0 ? `, ${left} s left` : ''}`), coin(q.coins)); return }
    const m = p.mission, n = m ? Math.min(m.goal, m.count(p)) : 0, k = `${m?.id}${n}`; if (k === key) return; key = k
    task.replaceChildren(...(m ? [h('b', {}, m.title), h('small', {}, m.text), h('span', {}, `${n} of ${m.goal}`), coin(m.coins)] : [h('b', {}, 'All missions done'), h('small', {}, 'You are officially the kaypoh of the town')]))
  }
  p.onChange = g.police.onChange = g.quests.onChange = draw; draw()
  const banner = (cls: string, ...kids: (Node | string)[]) => { document.querySelector(`.${cls}`)?.remove(); const b = h('div', { className: `banner ${cls}`, role: 'status' }, ...kids); root.append(b); setTimeout(() => b.classList.add('gone'), 3600); setTimeout(() => b.remove(), 4000) }
  p.onMission = (m) => { banner('won', h('small', {}, 'Mission complete'), h('b', {}, m.title), coin(m.coins)); beep([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.35]], 'triangle', 0.05) }
  p.onJob = (j) => { g.tell('toast', `+${j.coins} coins. ${j.title}: ${j.text.split('.')[0].toLowerCase()}, done!`); beep([[988, 0, 0.1], [1319, 0.1, 0.3]], 'triangle', 0.05) }
  g.quests.onDone = (q) => { banner('won', h('small', {}, 'Quest complete'), h('b', {}, q.title), coin(q.coins)); beep([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.35]], 'triangle', 0.05) }
  const edge = h('div', { id: 'edge', hidden: true }), gap = h('div', { id: 'gap', hidden: true }), wind = h('i'), breath = h('div', { id: 'breath', hidden: true, title: 'Breath' }, wind), way = h('div', { id: 'way', hidden: true }, h('i'), h('b'), h('span')); root.append(edge, gap, breath, way)
  const chasing = () => { edge.hidden = gap.hidden = !(p.raj || g.police.wanted); edge.classList.toggle('siren', g.police.wanted); draw() }
  p.onChase = (on) => { if (on) { banner('hunt', h('b', {}, 'Mr Raj is after you!'), h('small', {}, 'Hold Shift and run, or get through the MRT gates')); sound.panic() } chasing() }
  g.police.onWanted = (on) => { if (on) { banner('hunt', h('b', {}, 'The police know it was you!'), h('small', {}, 'Break their line of sight, then change your clothes')); sound.panic() } chasing() }
  g.player.onHit = (big) => { const n = p.pay(big ? 40 : 25); banner('hunt', h('b', {}, big ? 'A bus hit you!' : 'A car hit you!'), h('small', {}, n ? `You lost ${n} coins. Look both ways before you cross.` : 'Look both ways before you cross.')); beep([[110, 0, 0.18], [70, 0.06, 0.3], [420, 0.35, 0.5], [340, 0.35, 0.5]], 'sawtooth', 0.05) }
  p.onCaught = () => caught(g, p.pay(30), 'Mr Raj, discipline master', `"${g.name}. We meet again. Who has been telling everybody all this nonsense?"`, [['It wasn\'t me, sir!', () => p.answer('deny')], ['Blame someone else', () => p.answer('blame')], ['Sorry, sir', () => p.answer('sorry')]])
  g.police.onCaught = (c) => { let taken = false; caught(g, p.pay(50), `${c.name}, neighbourhood police`, `"${g.name}, we have followed this story from person to person, and it ends with you. Did you make it up?"`, [['Tell the truth', () => g.police.answer('truth')], ['Say nothing', () => { taken = true; return 'Okay lor. Then you can say nothing at the police post. Come.' }], ['It was a joke, officer', () => g.police.answer('joke')]], () => taken ? 'Go with them' : 'Walk away quickly', () => { if (taken) void interview(g, c.name) }) }
  const v = new THREE.Vector3(), tags = new Map<Chaser, HTMLElement>(); let beat = 0, second = 0
  g.every.push((dt) => {
    breath.hidden = g.player.breath > 0.98; wind.style.transform = `scaleX(${g.player.breath})`; wind.style.background = g.player.breath < 0.3 ? 'var(--coral)' : 'var(--jade)'
    const r = p.raj, hot = g.police.wanted, all = g.riding ? [] : [...(r ? [r] : []), ...g.police.cops], near = r ?? [...g.police.cops].sort((a, b) => a.far(g.player) - b.far(g.player))[0]
    for (const [c, e] of tags) if (!all.includes(c)) { e.remove(); tags.delete(c) }
    for (const c of all) {
      const talk = c.sayUntil > performance.now(), d = c.far(g.player); let e = tags.get(c); if (!e) { e = h('div', { className: 'actor' }, h('p'), h('span', {}, c.name)); e.classList.toggle('cop', c !== r); root.append(e); tags.set(c, e) }
      c.person.headWorld(v).project(g.stage.cam); e.hidden = v.z > 1 || Math.abs(v.x) > 1 || d > (talk || hot || c === r ? 60 : 14); if (e.hidden) continue
      e.classList.toggle('talk', talk); if (e.firstElementChild!.textContent !== c.say) e.firstElementChild!.textContent = c.say; e.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px,${((1 - v.y) / 2) * innerHeight}px) translate(-50%,-100%)`
    }
    if ((r || hot) && near && !g.riding) {
      const d = near.far(g.player); edge.style.opacity = String(hot && g.police.lost > 1 ? 0.25 : Math.max(0.15, Math.min(1, 1.25 - d / 26))); gap.textContent = r ? `Mr Raj: ${Math.round(d)} m` : g.police.lost > 1 ? `Out of sight. Stay hidden: ${Math.max(0, Math.ceil(16 - g.police.lost))} s` : `Police can see you: ${Math.round(d)} m`
      if ((beat -= dt) < 0) { beat = d < 12 ? 0.27 : 0.42; beep(hot ? [[660, 0, 0.16], [495, 0.2, 0.16]] : [[d < 12 ? 196 : 147, 0, 0.1]], hot ? 'triangle' : 'sawtooth', 0.02); if (hot) beat = 0.9 }
    }
    // The marker for whatever the quest wants next, pinned to the edge of the screen when it is behind you.
    const to = g.riding || document.body.classList.contains('modal') ? null : g.quests.target(); way.hidden = !to
    if (to) {
      const d = Math.hypot(to.x - g.player.x, to.z - g.player.z); v.set(to.x, 2.7, to.z).project(g.stage.cam); let x = v.x, y = v.y; if (v.z > 1) { x = -x; y = -1 } const k = Math.max(1, Math.abs(x) / 0.88, Math.abs(y) / 0.62); x /= k; y /= k
      way.style.transform = `translate(${((x + 1) / 2) * innerWidth}px,${((1 - y) / 2) * innerHeight}px) translate(-50%,-100%)`; way.children[1].textContent = to.label; way.children[2].textContent = `${Math.round(d)} m`
    }
    if ((second += dt) > 0.5) { second = 0; if (g.quests.now || g.police.open) draw(); if (g.riding) trip() } if (g.riding) rumble(g.ride!.speed / 20)
  })
  // The platform display, the line map and the announcements
  const line = h('div', { id: 'trip', hidden: true }); root.append(line)
  const trip = () => {
    const t = g.ride!, order = ['boonlay', 'lakeside', 'chinesegarden'] as const, i = order.indexOf(t.at), go = t.aboard && t.to, from = go ? order.indexOf(t.to!) - t.aboard!.s : i, k = go ? from + t.aboard!.s * t.done : i
    line.replaceChildren(h('div', { className: 'stops' }, h('i', { style: `left:${16.66 + k * 33.33}%` }), ...order.map((id) => h('span', { className: id === (go ? t.to : t.at) ? 'on' : '' }, h('b', {}, CODE[id]), TOWN[id]))), h('p', {}, ...(go ? [`Next station: ${TOWN[t.to!]}`] : t.trains.map((q) => h('span', {}, h('b', {}, `Platform ${q.platform}`), ` to ${q.name}: `, q.phase === 'open' ? 'boarding now' : q.phase === 'closing' ? 'doors closing' : q.phase === 'leaving' ? 'leaving' : q.phase === 'coming' ? 'arriving' : q.wait > 900 ? 'not in service' : `${q.wait} s`)))))
  }
  g.listen('ride', (on) => {
    document.body.classList.toggle('riding', on); line.hidden = !on; if (!on) { rumble(0); document.getElementById('pa')?.remove(); return }
    trip(); g.ride!.say = (text, kind) => { document.getElementById('pa')?.remove(); const e = h('div', { id: 'pa', role: 'status' }, text); root.append(e); setTimeout(() => e.remove(), 5200); if (kind === 'close') beep([0, 0.28, 0.56, 0.84, 1.12, 1.4].map((t) => [932, t, 0.14] as [number, number, number]), 'square', 0.014); else if (kind === 'chime') beep([[784, 0, 0.3], [659, 0.28, 0.45]], 'sine', 0.05); speak(text) }
  })
  // The front page spins in whenever news breaks.
  g.listen('news', (s) => {
    if (document.body.classList.contains('phoning') || document.body.classList.contains('caught')) return
    document.getElementById('paper')?.remove(); const el = h('div', { id: 'paper', 'aria-hidden': 'true' }, h('header', {}, 'The Strait-Up Times'), h('h2', {}, s.title), h('div', {}, s.who && portrait(s.who), h('p', {}, s.body))); root.append(el); setTimeout(() => el.classList.add('gone'), 4600); setTimeout(() => el.remove(), 5100)
  })
  g.listen('group', () => { if (Math.random() < 0.5) sound.pop() })
}

export function missions(g: Game) {
  const p = g.play, q = g.quests, row = (cls: string, title: string, text: string, state: Node | string, coins: number) => h('li', { className: cls }, h('div', {}, h('b', {}, title), h('small', {}, text)), h('span', {}, state), coin(coins))
  modal(h('section', { id: 'missions', className: 'panel', tabIndex: -1, role: 'dialog', 'aria-label': 'Quests' }, closeButton(), h('h2', {}, 'Quests'), h('p', {}, 'Neighbours with a yellow ! have something for you to do. Coins buy new clothes: press C.'),
    h('ol', {}, ...QUESTS.map((o) => { const on = q.now === o, n = g.profile(o.giver); return row(q.done.has(o.id) ? 'done' : on ? 'now' : '', o.title, on ? q.step!.text : `${n.name}, ${TOWN[n.town]}`, q.done.has(o.id) ? 'Done' : on ? h('button', { type: 'button', className: 'drop', onclick: () => { q.drop(); missions(g) } }, 'Give up') : '', o.coins) })),
    h('h3', {}, 'Earn again and again'),
    h('ol', {}, ...JOBS.map((j) => row('', j.title, j.text, `${Math.floor(p.jobs.have[j.id] ?? 0)} of ${j.goal}${j.unit}`, j.coins))),
    h('h3', {}, 'Troublemaker challenges'),
    h('ol', {}, ...MISSIONS.map((m) => { const done = p.done.has(m.id), n = done ? m.goal : Math.min(m.goal, m.count(p)); return row(done ? 'done' : m === p.mission ? 'now' : '', m.title, m.text, done ? 'Done' : `${n} of ${m.goal}`, m.coins) }))))
}

/** Someone has caught you. The last choice is what happens if you just close the box. */
function caught(g: Game, fine: number, who: string, line: string, choices: [string, () => string][], leave = () => 'Walk away quickly', then = () => {}) {
  document.body.classList.add('caught'); sound.no(); let said = false
  const log = h('div', { className: 'log' }, h('p', { className: 'them boss' }, h('b', {}, who.split(',')[0]), line)), row = h('div', { className: 'row' })
  row.append(...choices.map(([t, f], i) => h('button', { className: 'plain', type: 'button', ...(i ? {} : { 'data-focus': '' }), onclick: () => { said = true; log.append(h('p', { className: 'me' }, h('b', {}, g.name), t), h('p', { className: 'them boss' }, h('b', {}, who.split(',')[0]), f())); row.replaceChildren(h('button', { className: 'go', type: 'button', onclick: closeModal }, leave())); (row.firstElementChild as HTMLElement).focus() } }, t)))
  modal(h('section', { id: 'caught', className: 'panel', role: 'dialog', 'aria-label': `${who} caught you` }, h('h2', {}, 'Caught!'), h('p', { className: 'job' }, who), h('p', { className: 'fine' }, fine ? `Fine: ${fine} coins` : 'You have no coins left to fine'), log, row), () => { document.body.classList.remove('caught'); if (!said) choices.at(-1)![1](); then() })
}

const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000))
/** Silence got you taken in. The officer works through what the neighbours said, and the clock on the wall keeps going. */
async function interview(g: Game, officer: string) {
  const e = g.police.evidence(); if (!e) { g.tell('toast', g.police.answer('silent')); return }
  document.body.classList.add('held', 'modal', 'caught'); const l = loading(); l.set(0.5, 'In the back of the police car'); await g.hold(officer); l.set(1); l.done()
  const room = g.held!, time = h('span'), log = h('div', { className: 'log', role: 'log' }), row = h('div', { className: 'row' }), said: Kind[] = []
  const box = h('section', { id: 'desk', className: 'panel', role: 'dialog', 'aria-label': 'Police interview' }, h('header', {}, h('b', {}, `${TOWN[g.town.id]} police post`), time), log, row); root.append(box)
  const clock = () => { const m = room.held; time.textContent = `Held for ${m >= 60 ? `${Math.floor(m / 60)} h ` : ''}${m % 60 || m < 60 ? `${m % 60} min` : ''}`.trim() }; clock()
  const line = (who: string, text: string, cls: string) => { log.append(h('p', { className: cls }, h('b', {}, who), text)); log.scrollTop = log.scrollHeight }
  const cop = async (text: string) => { const s = Math.min(3.2, 0.8 + text.length / 45); line(officer, text, 'them boss'); room.speak(s); sound.pop(); await wait(s) }
  const choose = <T>(all: [string, T][]) => new Promise<T>((done) => { row.replaceChildren(...all.map(([t, v]) => h('button', { className: all.length > 1 ? 'plain' : 'go', type: 'button', onclick: () => { row.replaceChildren(); done(v) } }, t))); (row.firstElementChild as HTMLElement).focus() })
  await wait(1.4)
  for (const q of questions(e)) {
    await cop(q.ask); const a = await choose(q.answers.map((o) => [o.say, o])); said.push(a.kind); room.held += minutes(a.kind); clock(); room.look(a.kind === 'quiet' ? 'room' : 'you')
    if (a.kind === 'quiet') { line(g.name, '...', 'me'); beep([0, 0.6, 1.2, 1.8, 2.4].map((t) => [1900, t, 0.03] as [number, number, number]), 'square', 0.02); await wait(3) } else { line(g.name, a.say, 'me'); await wait(1.3) }
    if (a.blames) g.trust.set(a.blames, Math.max(0, (g.trust.get(a.blames) ?? 60) - 25))
    room.seated.feeling = a.kind === 'lie' ? 'angry' : ''; await cop(a.back); if (a.kind === 'confess') break
  }
  const end = ending(said); room.seated.feeling = ''; await cop(g.police.answer(end).replace(/^"|"$/g, '')); await choose([['Walk out', 0]])
  box.remove(); document.body.classList.remove('held', 'modal', 'caught'); g.free(end === 'silent')
}

/** An answer from what the neighbour knows about the game: people, rumours, secrets, Mr Raj. Everything else is ordinary talk. */
export function ask(g: Game, a: Agent, text: string): string {
  const n = a.p, q = text.toLowerCase(), voice = VOICE.get(n.id)!, news = latest(g, a)
  const who = NPCS.find((o) => o.id !== n.id && (q.includes(o.name.toLowerCase()) || o.name.toLowerCase().split(' ').some((w) => w.length > 3 && !/^(uncle|auntie|grandma|granny|officer|master)$/.test(w) && new RegExp(`\\b${w}\\b`).test(q))))
  if (who) { const at = g.crowd.byId.get(who.id)!; return `${who.name}? The ${who.job.toLowerCase()}. ${who.personality}. Last I saw, around ${TOWN[at.town]}.` }
  if (/who (told|said|start)|where.*hear/.test(q)) return news ? news.h.from === 'you' ? 'You told me yourself! Pretend some more lah.' : `${g.profile(news.h.from).name} told me. Don't say I said.` : 'Told me what? Nobody tells me anything.'
  if (/\b(hear|heard|news|happen\w*|rumou?rs?|gossip|is it true)\b/.test(q)) return news ? news.r.over ? 'That one was fake news. I feel so stupid.' : `I heard this: ${news.h.version}` : 'So quiet today. Boring. You got anything for me?'
  if (/secret/.test(q)) { if ((g.trust.get(n.id) ?? 60) >= 62) { if (!g.secrets.has(n.id)) { g.secrets.add(n.id); g.play.check() } return `Promise not to laugh. ${voice.secret}.` } return 'Secret? We are not that close yet. Tell me something first.' }
  if (/\braj\b/.test(q)) return 'Mr Raj? Best runner in Boon Lay Secondary. If he shouts your name, just run.'
  if (/\bpolice\b/.test(q)) return 'They walk around here a lot. If your story is dangerous, they will find out who started it.'
  const near = [...g.town.spots].sort((s, t) => Math.hypot(s.x - a.x, s.z - a.z) - Math.hypot(t.x - a.x, t.z - a.z))[0]
  return smalltalk(n, text, { you: g.name, trust: g.trust.get(n.id) ?? 60, now: voice.now, place: near?.name ?? 'here', town: TOWN[a.town], night: g.stage.night })
}
const latest = (g: Game, a: Agent) => { for (const r of [...g.book.all].reverse()) { const h = r.heard.get(a.p.id); if (h) return { r, h } } return null }
/** The AI writes the answer when there is a key. Secrets always come from the game, because it keeps track of them. */
export async function talkBack(g: Game, a: Agent, text: string, history: string[]) {
  const news = latest(g, a), ai = /secret/i.test(text) ? undefined : await converse(a.p.id, text, g.name, VOICE.get(a.p.id)!.now, news && !news.r.over ? `${news.h.version} (told by ${news.h.from === 'you' ? 'the player' : g.profile(news.h.from).name})` : '', history)
  return ai ?? ask(g, a, text)
}

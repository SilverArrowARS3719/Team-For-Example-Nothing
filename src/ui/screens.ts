import type { Game } from '../game.ts'
import { NPCS } from '../npcs.ts'
import type { TownId } from '../brain/contract.ts'
import { h, root } from './dom.ts'
import { portrait } from './portraits.ts'
import { creator } from './creator.ts'
import { icon } from './icons.ts'

export const CODE: Record<TownId, string> = { boonlay: 'EW27', lakeside: 'EW26', chinesegarden: 'EW25' }
export const TOWN: Record<TownId, string> = { boonlay: 'Boon Lay', lakeside: 'Lakeside', chinesegarden: 'Chinese Garden' }

let open: { el: HTMLElement; closed?: () => void } | null = null
/** One panel at a time. Opening one frees the mouse; closing it hands control back to the game. */
export function modal(el: HTMLElement, closed?: () => void) {
  closeModal(); open = { el, closed }; root.append(el); document.body.classList.add('modal'); if (document.pointerLockElement) document.exitPointerLock()
  ;(el.querySelector<HTMLElement>('[data-focus]') ?? el).focus(); return el
}
export function closeModal() { const o = open; if (!o) return false; open = null; o.el.remove(); document.body.classList.remove('modal'); o.closed?.(); return true }
export const isOpen = (id: string) => open?.el.id === id
export const anyOpen = () => !!open
export const closeButton = (f: () => void = closeModal) => h('button', { className: 'close', type: 'button', onclick: f, title: 'Close (Esc)', 'aria-label': 'Close' }, icon('close'))

export function loading() {
  const bar = h('i'), el = h('div', { id: 'loading' }, h('b', {}, 'Kaypoh Town'), h('div', { className: 'bar' }, bar), h('span', {}, 'Waking up the uncles and aunties'))
  root.append(el); return { set: (k: number, text?: string) => { bar.style.transform = `scaleX(${k})`; if (text) el.lastElementChild!.textContent = text }, done: () => { el.classList.add('gone'); setTimeout(() => el.remove(), 500) } }
}

export function title(g: Game, start: () => void) {
  g.mode = 'title'; g.studio.title()
  const el = h('main', { id: 'title' },
    h('h1', { className: 'sr' }, 'Kaypoh Town'), h('p', {}, 'Whisper one rumour. A hundred neighbours will do the rest.'),
    h('div', { className: 'row' }, h('button', { className: 'go', type: 'button', onclick: () => { el.remove(); g.mode = 'creator'; creator(g, start) } }, 'Play'), h('button', { className: 'plain', type: 'button', onclick: () => people(g) }, icon('people'), 'Meet the 100'), h('a', { className: 'plain', href: '/' }, '2D or 3D')),
    h('small', {}, 'Map data © ', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noreferrer' }, 'OpenStreetMap contributors'), '. All people and news are made up.'))
  root.append(el)
}

export function people(g: Game) {
  let town: TownId | 'all' = 'all', q = ''
  const grid = h('div', { className: 'faces' }), count = h('span', { role: 'status' }), side = h('aside', { hidden: true })
  const show = (id: string) => {
    const n = g.profile(id), trust = g.trust.get(id), knows = g.book.all.filter((r) => r.heard.has(id)).at(-1)?.heard.get(id)
    side.hidden = false; side.replaceChildren(portrait(id), h('h3', {}, n.name), h('p', { className: 'job' }, `${n.job}, ${n.age} · ${TOWN[n.town]}`), h('q', {}, n.catchphrase), h('dl', {}, h('dt', {}, 'Personality'), h('dd', {}, n.personality), h('dt', {}, 'Problem'), h('dd', {}, n.problem), h('dt', {}, 'Secret'), h('dd', { className: g.secrets.has(id) ? '' : 'locked' }, g.secrets.has(id) ? n.secret : 'Not found out yet. Trade gossip to learn it.'), trust !== undefined && h('dt', {}, 'Trust in you'), trust !== undefined && h('dd', {}, `${Math.round(trust)} out of 100`), knows && h('dt', {}, 'Currently believes'), knows && h('dd', {}, knows.version)))
  }
  const list = () => { const xs = NPCS.filter((n) => (town === 'all' || n.town === town) && `${n.name} ${n.job}`.toLowerCase().includes(q)); count.textContent = `${xs.length} ${xs.length === 1 ? 'person' : 'people'}`; grid.replaceChildren(...xs.map((n) => h('button', { type: 'button', className: g.book.knows(n.id) ? 'knows' : '', onclick: () => show(n.id) }, portrait(n.id), h('b', {}, n.name), h('span', {}, n.job))), ...(xs.length ? [] : [h('p', { className: 'none' }, 'Nobody by that name here. Try a job, like "student".')])) }
  const tabs = h('div', { className: 'chips' }, ...(['all', 'boonlay', 'lakeside', 'chinesegarden'] as const).map((t) => h('button', { type: 'button', 'aria-pressed': t === town, onclick: (e: Event) => { town = t; for (const b of tabs.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); list() } }, t === 'all' ? 'Everyone' : TOWN[t])))
  list(); modal(h('section', { id: 'people', className: 'panel wide', tabIndex: -1, role: 'dialog', 'aria-label': 'The 100' }, h('header', {}, h('h2', {}, 'The 100'), tabs, h('input', { type: 'search', placeholder: 'Search name or job', 'aria-label': 'Search name or job', 'data-focus': '', oninput: (e: Event) => { q = (e.target as HTMLInputElement).value.toLowerCase(); list() } }), count, closeButton()), h('div', { className: 'split' }, grid, side)))
}

export function help() {
  const k = (keys: string, what: string) => h('li', {}, h('span', {}, ...keys.split(' ').map((x) => h('kbd', {}, x))), what)
  modal(h('section', { id: 'help', className: 'panel', tabIndex: -1, role: 'dialog', 'aria-label': 'Controls' }, closeButton(), h('h2', {}, 'Controls'), h('ul', { className: 'keys' }, k('W A S D', 'Walk'), k('Shift', 'Sprint, until you run out of breath'), k('Space', 'Jump'), k('Mouse', 'Look around (click the game first)'), k('E', 'Talk to someone, or go through the MRT gates'), k('P', 'Take out your phone'), k('L', 'Switch between day and night'), k('V', 'First or third person'), k('H', 'Gossip heatmap'), k('T', 'Who told whom'), k('N', 'The 100'), k('M', 'Quests'), k('C', 'Wardrobe and shop'), k('Esc', 'Close or show this')), h('button', { className: 'go', type: 'button', 'data-focus': '', onclick: closeModal }, 'Back to town')))
}

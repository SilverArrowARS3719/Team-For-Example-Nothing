import type { Game } from '../game.ts'
import type { Rumour } from '../rumours.ts'
import type { TownId } from '../brain/contract.ts'
import { h } from './dom.ts'
import { portrait } from './portraits.ts'
import { TOWN, closeButton, isOpen, modal } from './screens.ts'

const none = () => h('p', { className: 'none' }, 'No rumours yet. Walk up to somebody, press E and whisper one.')

export function heatmap(g: Game) {
  const maps = (['boonlay', 'lakeside', 'chinesegarden'] as TownId[]).map((id) => ({ id, map: h('canvas', { width: 512, height: 512 }), heat: h('canvas', { width: 512, height: 512 }), n: h('span') }))
  const draw = () => { if (!isOpen('heat')) return clearInterval(timer); for (const m of maps) { const t = g.townMap(m.id); m.map.getContext('2d')!.drawImage(t.map, 0, 0, 512, 512); g.drawHeat(m.heat.getContext('2d')!, m.id, 512, t.half, 4); const n = g.book.all.filter((r) => !r.over).reduce((s, r) => s + [...r.heard.values()].filter((q) => q.town === m.id).length, 0); m.n.textContent = n ? `Heard ${n} ${n === 1 ? 'time' : 'times'}` : 'All quiet' } }
  modal(h('section', { id: 'heat', className: 'panel wide', tabIndex: -1, role: 'dialog', 'aria-label': 'Gossip heatmap' }, h('header', {}, h('h2', {}, 'Gossip heatmap'), h('span', {}, 'The glow also shows on the ground in town. Press H to switch it off.'), closeButton()), h('div', { className: 'maps' }, ...maps.map((m) => h('figure', {}, h('div', {}, m.map, m.heat), h('figcaption', {}, h('b', {}, TOWN[m.id]), m.n))))))
  const timer = setInterval(draw, 700); draw()
}

export function tree(g: Game) {
  let r: Rumour | undefined = [...g.book.all].sort((a, b) => b.heard.size - a.heard.size)[0], size = -1, picked = '', first = true
  const board = h('div', { className: 'board' }), info = h('footer', {}, 'Pick a person to see what they heard.'), tabs = h('div', { className: 'chips' })
  const COL = 196, ROW = 46
  const choose = (id: string) => {
    picked = id; const chain: string[] = []; for (let k = id; k !== 'you' && r; k = r.heard.get(k)!.from) chain.unshift(k)
    for (const b of board.querySelectorAll('button')) b.classList.toggle('on', chain.includes(b.dataset.id!)); for (const l of board.querySelectorAll('path')) l.classList.toggle('on', chain.includes(l.dataset.id!))
    const q = r!.heard.get(id)!, by = q.from === 'you' ? 'you' : g.profile(q.from).name; info.replaceChildren(h('b', {}, `${g.profile(id).name} heard from ${by}${q.phone ? ' by phone' : ''}: `), `"${q.version}"`)
  }
  const draw = () => {
    if (!isOpen('tree')) return clearInterval(timer)
    if (!r) return board.replaceChildren(none()); if (r.heard.size === size) return; size = r.heard.size
    const kids = new Map<string, string[]>(); for (const q of r.heard.values()) kids.set(q.from, [...(kids.get(q.from) ?? []), q.npc])
    const at = new Map<string, [number, number]>(); let row = 0, deep = 0
    const place = (id: string, d: number): number => { deep = Math.max(deep, d); const ys = (kids.get(id) ?? []).map((k) => place(k, d + 1)), y = ys.length ? (ys[0] + ys.at(-1)!) / 2 : row++; at.set(id, [d, y]); return y }
    place('you', 0)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), W = (deep + 1) * COL + 20, H = row * ROW + 20; svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H))
    for (const [id, [d, y]] of at) { if (id === 'you') continue; const [pd, py] = at.get(r.heard.get(id)!.from)!, x0 = pd * COL + 166, y0 = py * ROW + 29, x1 = d * COL + 10, y1 = y * ROW + 29, p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', `M${x0} ${y0}C${x0 + 18} ${y0} ${x1 - 18} ${y1} ${x1} ${y1}`); p.dataset.id = id; if (r.heard.get(id)!.phone) p.classList.add('phone'); svg.append(p) }
    const nodes = [...at].map(([id, [d, y]]) => { const st = `left:${d * COL + 10}px;top:${y * ROW + 10}px`; return id === 'you' ? h('div', { className: 'you', style: st }, g.name) : h('button', { type: 'button', style: st, title: r!.heard.get(id)!.version, 'data-id': id, onclick: () => choose(id) }, portrait(id), h('span', {}, g.profile(id).name)) })
    board.replaceChildren(h('div', { style: `position:relative;width:${W}px;height:${H}px` }, svg as unknown as HTMLElement, ...nodes)); if (picked && r.heard.has(picked)) choose(picked)
    if (first) { first = false; board.scrollTop = at.get('you')![1] * ROW - board.clientHeight / 2 }
  }
  const pickRumour = (x: Rumour) => { r = x; size = -1; picked = ''; first = true; info.textContent = 'Pick a person to see what they heard.'; for (const [i, b] of [...tabs.children].entries()) b.setAttribute('aria-pressed', String(g.book.all[i] === x)); draw() }
  tabs.append(...g.book.all.map((x) => h('button', { type: 'button', 'aria-pressed': x === r, onclick: () => pickRumour(x) }, `${x.text.slice(0, 34)}${x.text.length > 34 ? '…' : ''} (${x.heard.size})`)))
  modal(h('section', { id: 'tree', className: 'panel wide', tabIndex: -1, role: 'dialog', 'aria-label': 'Who told whom' }, h('header', {}, h('h2', {}, 'Who told whom'), tabs, closeButton()), board, info))
  const timer = setInterval(draw, 1000); draw()
}

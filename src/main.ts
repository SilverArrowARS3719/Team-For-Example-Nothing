import '@fontsource-variable/bricolage-grotesque'
import './ui/style.css'
import { Game } from './game.ts'
import { beep, sound } from './ui/dom.ts'
import { tile } from './ui/tile.ts'
import { hud, whisperBox } from './ui/hud.ts'
import { Phone } from './ui/phone.ts'
import { missions, playHud } from './ui/play.ts'
import { creator } from './ui/creator.ts'
import { heatmap, tree } from './ui/gossip.ts'
import { TOWN, closeModal, help, isOpen, loading, people, title, anyOpen } from './ui/screens.ts'

document.documentElement.style.setProperty('--tile', `url(${tile(112).toDataURL()})`)
const load = loading()
try {
  const g = new Game(document.querySelector('canvas')!); await g.init(load.set); load.done()
  let phone: Phone | null = null
  title(g, () => { g.studio.leave(); g.dress(); const s = g.town.spawn; g.player.place(s.x, s.z, s.face); g.mode = 'play'; phone = new Phone(g); const ui = hud(g); playHud(g); ui.toast('Uncle Lim is at his kopi stall, right in front of you. Go and say something.') })

  let moving = false
  g.listen('board', () => void gates())
  const gates = async () => {
    if (moving) return; moving = true; phone?.toggle(false); beep([[1318, 0, 0.09], [1760, 0.1, 0.14]], 'sine', 0.05); const l = loading(), up = !g.riding; l.set(0.3, up ? `Tapping in at ${TOWN[g.town.id]} MRT` : `Welcome to ${TOWN[g.ride!.at]}`); g.mode = 'title'
    try { await (up ? g.station() : g.street(l.set)) } finally { g.mode = 'play'; moving = false; l.set(1); l.done() }
  }
  addEventListener('keydown', (e) => {
    if (g.mode !== 'play' || g.held || e.repeat || e.metaKey || e.ctrlKey) { if (e.code === 'Escape') closeModal(); return }
    if (e.code === 'Escape') { if (closeModal()) return; if (phone?.open) phone.toggle(false); else help(); return }
    if ((e.target as HTMLElement).matches?.('input')) return
    const swap = (id: string, open: () => void) => { if (isOpen(id)) closeModal(); else { phone?.toggle(false); open() } }
    if (e.code === 'KeyN') swap('people', () => people(g))
    else if (e.code === 'KeyT') swap('tree', () => tree(g))
    else if (e.code === 'KeyM') swap('missions', () => missions(g))
    else if (e.code === 'KeyC') { if (anyOpen()) return; if (g.play.raj) { g.tell('toast', 'Not now, Mr Raj is right behind you!'); return } if (g.riding) { g.tell('toast', 'Cannot change on the train lah. Get off first.'); return } phone?.toggle(false); document.body.classList.add('dressing'); g.mode = 'creator'; creator(g, () => { g.studio.leave(); g.dress(); g.mode = 'play'; document.body.classList.remove('dressing'); g.police.disguise() }, true) }
    else if (e.code === 'KeyH') { if (isOpen('heat')) { closeModal(); g.heat = false } else if (g.heat && !anyOpen()) { g.heat = false; g.tell('toast', 'Heatmap off') } else swap('heat', () => { g.heat = true; heatmap(g) }) }
    else if (!anyOpen()) {
      if (e.code === 'KeyL') { g.stage.night = !g.stage.night; g.tell('night', g.stage.night); sound.pop() }
      if (e.code === 'KeyP') { phone?.toggle(); sound.pop() }
      else if (e.code === 'KeyV') g.player.first = !g.player.first
      else if (e.code === 'KeyE') { if (g.near) { phone?.toggle(false); whisperBox(g); e.preventDefault() } else if (g.atGate) void gates() }
    }
  })
  if (import.meta.env.DEV) Object.assign(window, { G: g })
} catch (e) { console.error(e); load.set(0, 'The town could not open. This game needs a browser with WebGL 2; try refreshing, or use Chrome.') }

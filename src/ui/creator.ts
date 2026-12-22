import type { Game } from '../game.ts'
import { SKIN, type Face, type Pattern, type Shoe } from '../wardrobe.ts'
import { BAGS, BEARDS, BOTTOMS, BOY, COLOURS, COVERS, DYES, EYES, GIRL, GLASSES, HAIR, HATS, LIPS, PATTERNS, SHOES, TOPS, isWhole, setsFor, suits, tidy, toLook, type Style } from '../wardrobe.ts'
import { h, root, sound } from './dom.ts'
import { icon, type IconName } from './icons.ts'
import { stopTryOn, tryOn } from './portraits.ts'
import type { Frame } from './studio.ts'

const TABS: [id: IconName, label: string, frame: Frame][] = [['outfit', 'Outfits', 'all'], ['body', 'Body', 'all'], ['face', 'Face', 'face'], ['hair', 'Hair', 'head'], ['top', 'Top', 'torso'], ['bottom', 'Bottoms', 'legs'], ['shoes', 'Shoes', 'feet'], ['extras', 'Extras', 'head']]
const SAVED = 'kaypoh-town-you', pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]

/** Things that cost coins, by "rack:item". Everything else is free. */
const PRICES: Record<string, number> = { 'Ready-made outfits:Dino': 150, 'Ready-made outfits:Christmas': 100, 'Ready-made outfits:National Day': 60, 'Hat:crown': 200, 'Hat:santa': 60, 'Hat:headphones': 50, 'Glasses:shades': 40, 'Glasses:aviator': 60, 'Bag or thing to carry:durian': 80, 'Bag or thing to carry:plushie': 60, 'Bag or thing to carry:umbrella': 30, 'Style:mohawk': 50, 'Style:pompadour': 40 }

export function creator(g: Game, start: () => void, shop = false) {
  const locked = (key: string) => (PRICES[key] && !g.play.owned.has(key) ? PRICES[key] : 0), purse = h('span', { className: 'coin big' })
  const both: Record<'m' | 'f', Style> = { m: structuredClone(BOY), f: structuredClone(GIRL) }; let sex: 'm' | 'f' = 'f', tab: IconName = 'outfit', called = ''
  try { const was = JSON.parse(localStorage.getItem(SAVED) ?? 'null'); if (was?.style?.sex) { sex = was.style.sex === 'm' ? 'm' : 'f'; both[sex] = tidy({ ...both[sex], ...was.style, sex, face: { ...both[sex].face, ...was.style.face } }); called = String(was.name ?? '') } } catch { /* a damaged save just means starting fresh */ }
  if (shop) called = g.name
  const S = () => both[sex], set = (v: Partial<Style>, redraw = true) => { Object.assign(S(), v); wear(); if (redraw) draw() }, look = (v: Partial<Style>) => toLook({ ...S(), ...v })
  const save = () => { try { localStorage.setItem(SAVED, JSON.stringify({ name: name.value.trim(), style: S() })) } catch { /* private windows cannot save */ } }
  const wear = () => { g.look = toLook(S()); g.studio.wear(g.look); save() }
  const name = h('input', { id: 'name', maxLength: 18, placeholder: 'Type your name', value: called, autocomplete: 'off', spellcheck: false }), body = h('div', { className: 'racks' })

  const mine = <T extends readonly [string, ...unknown[]]>(list: readonly T[]) => list.filter((o) => suits(sex, o[0]))
  const group = (label: string, ...kids: (HTMLElement | false)[]) => h('fieldset', {}, h('legend', {}, label), ...kids)
  /** Photo tiles: each one is you, wearing that option. */
  const tiles = (label: string, list: readonly (readonly [string, string, ...unknown[]])[], now: string, frame: (id: string) => Frame, patch: (id: string) => Partial<Style>, small = false) => {
    const pics = tryOn(list.map(([id]) => ({ key: sex + label + id, look: look(patch(id)), frame: frame(id) })))
    return group(label, h('div', { className: small ? 'tiles small' : 'tiles' }, ...list.map(([id, text], i) => {
      const key = `${label}:${id}`, price = locked(key)
      return h('button', { type: 'button', 'aria-pressed': String(id === now), className: price ? 'locked' : '', onclick: () => {
        if (price && !g.play.buy(key, price)) { sound.no(); note.textContent = `You need ${price - g.play.coins} more coins for that. Walk around, finish quests and spread rumours to earn them.`; note.hidden = false; return }
        note.hidden = true; set(patch(id)); price ? sound.whisper() : sound.pop() } }, pics[i], h('span', {}, text), price ? h('i', { className: 'coin' }, String(price)) : null) })))
  }
  const swatches = (label: string, list: readonly string[], now: string, f: (v: string, i: number) => void, custom = true) => {
    const any = h('input', { type: 'color', value: /^#.{6}$/.test(now) ? now : '#cccccc', 'aria-label': `${label}: any colour` }); any.oninput = () => { f(any.value, -1); wear() }; any.onchange = () => draw()
    return group(label, h('div', { className: 'swatches' }, ...list.map((v, i) => h('button', { type: 'button', className: v ? '' : 'natural', 'aria-pressed': String(v === now), 'aria-label': v ? `${label} ${i + 1}` : 'Natural', title: v ? '' : 'Natural', style: v ? `--c:${v}` : '', onclick: () => { f(v, i); wear(); draw(); sound.pop() } })), custom && h('label', { className: 'any', title: 'Any colour' }, any)))
  }
  const slider = (label: string, lo: string, hi: string, min: number, max: number, now: number, f: (v: number) => void) => { const i = h('input', { type: 'range', min: String(min), max: String(max), step: '0.01', value: String(now), 'aria-label': label }); i.oninput = () => { f(+i.value); wear() }; return h('label', { className: 'slide' }, h('b', {}, label), h('span', {}, lo), i, h('span', {}, hi)) }
  const chips = (label: string, list: [string, string][], now: string, f: (v: string) => void) => group(label, h('div', { className: 'chips' }, ...list.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === now), onclick: () => { f(v); wear(); draw(); sound.pop() } }, t))))
  const face = (v: Partial<Face>) => ({ face: { ...S().face, ...v } }), same = (f: Frame) => () => f

  const rack: Record<string, () => HTMLElement[]> = {
    outfit: () => { const s = S(); return [tiles('Ready-made outfits', setsFor(sex).map(([n]) => [n, n] as const), setsFor(sex).find(([, p]) => Object.entries(p).every(([k, v]) => s[k as keyof Style] === v))?.[0] ?? '', same('all'), (id) => ({ bag: 'none', hat: 'none', ...setsFor(sex).find((q) => q[0] === id)![1] }))] },
    body: () => { const s = S(); return [swatches('Skin', SKIN, SKIN[s.skin - 1], (_v, i) => (s.skin = i + 1), false), group('Shape', slider('Height', 'Short', 'Tall', 0.84, 1.1, s.tall, (v) => (s.tall = v)), slider('Build', 'Slim', 'Big', -0.7, 1.5, s.build, (v) => (s.build = v)))] },
    face: () => { const s = S(), f = s.face; return [group('Features', slider('Jaw', 'Narrow', 'Wide', 0.86, 1.2, f.jaw ?? 1, (v) => (f.jaw = v)), slider('Eyes', 'Small', 'Big', 0.86, 1.2, f.eyes ?? 1, (v) => (f.eyes = v)), slider('Nose', 'Small', 'Big', 0.55, 1.4, f.nose ?? 1, (v) => (f.nose = v)), slider('Eyebrows', 'Thin', 'Thick', 0.4, 1.7, f.brow ?? 1, (v) => (f.brow = v))),
      swatches('Eye colour', EYES, f.eyeColor ?? '', (v) => (f.eyeColor = v)), ...(sex === 'f' ? [swatches('Lips', LIPS, f.lips ?? '', (v) => (f.lips = v), false)] : []), chips('Freckles', [['', 'No'], ['y', 'Yes']], f.freckles ? 'y' : '', (v) => (f.freckles = !!v)),
      tiles('Glasses', GLASSES, f.glasses ?? 'none', same('face'), (id) => face({ glasses: id }), true), ...(sex === 'm' ? [tiles('Facial hair', BEARDS, f.beard ?? 'none', same('face'), (id) => face({ beard: id }), true)] : [])] },
    hair: () => { const s = S(), cover = COVERS.has(s.hair); return [cover ? swatches('Colour', COLOURS, s.hatColor, (v) => (s.hatColor = v)) : swatches('Hair colour', DYES, s.hairColor, (v) => (s.hairColor = v)), tiles('Style', mine(HAIR), s.hair, same('head'), (id) => ({ hair: id, ...(COVERS.has(id) ? { hat: 'none' } : {}) }))] },
    top: () => { const s = S(); return [swatches('Colour', COLOURS, s.topColor, (v) => (s.topColor = v)), tiles('Style', mine(TOPS), s.top, (id) => (TOPS.find((t) => t[0] === id)![2] ? 'all' : 'torso'), (id) => ({ top: id })), tiles('Print', PATTERNS, s.pattern, same('torso'), (id) => ({ pattern: id as Pattern }), true), ...(s.pattern !== 'plain' || s.top === 'sari' ? [swatches(s.top === 'sari' ? 'Sash colour' : 'Print colour', COLOURS, s.alt, (v) => (s.alt = v))] : [])] },
    bottom: () => { const s = S(), label = TOPS.find((t) => t[0] === s.top)![1]; return [swatches('Colour', COLOURS, s.bottomColor, (v) => (s.bottomColor = v)), isWhole(s) ? h('p', { className: 'note' }, `Your ${label.toLowerCase()} is a full outfit. Pick a different top to choose bottoms.`) : tiles('Style', mine(BOTTOMS).map(([a, b]) => [a, b] as const), s.bottom, same('legs'), (id) => ({ bottom: id }))] },
    shoes: () => { const s = S(); return [swatches('Colour', COLOURS, s.shoeColor, (v) => (s.shoeColor = v)), tiles('Style', mine(SHOES), s.shoes, same('feet'), (id) => ({ shoes: id as Shoe }))] },
    extras: () => { const s = S(); return [...(COVERS.has(s.hair) ? [h('p', { className: 'note' }, 'Hats are off while you wear a head covering.')] : [tiles('Hat', mine(HATS), s.hat, same('head'), (id) => ({ hat: id }), true), ...(['none', 'crown'].includes(s.hat) ? [] : [swatches('Hat colour', COLOURS, s.hatColor, (v) => (s.hatColor = v))])]), tiles('Bag or thing to carry', mine(BAGS), s.bag, (id) => (id === 'backpack' ? 'back' : id === 'umbrella' ? 'all' : 'carry'), (id) => ({ bag: id }), true), ...(['backpack', 'tote', 'sling'].includes(s.bag) ? [swatches('Bag colour', COLOURS, s.bagColor, (v) => (s.bagColor = v))] : []), chips('Watch', [['', 'No'], ['y', 'Yes']], s.watch ? 'y' : '', (v) => (s.watch = !!v))] },
  }
  const note = h('p', { className: 'note', hidden: true, role: 'status' })
  const draw = () => { purse.textContent = String(g.play.coins); const keep = body.scrollTop; stopTryOn(); body.replaceChildren(...rack[tab]()); body.scrollTop = keep; for (const b of sexes.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === sex)); for (const b of rail.children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.id === tab)) }
  const open = (id: IconName) => { tab = id; g.studio.spin = 0; g.studio.zoom = 1; g.studio.focus(TABS.find((t) => t[0] === id)![2]); body.scrollTop = 0; draw() }
  const sexes = h('div', { className: 'pair', role: 'group', 'aria-label': 'Boy or girl' }, ...([['m', 'Boy'], ['f', 'Girl']] as const).map(([id, t]) => h('button', { type: 'button', 'data-id': id, onclick: () => { sex = id; wear(); draw(); g.studio.hello() } }, t)))
  const rail = h('div', { className: 'rail', role: 'tablist', 'aria-label': 'Wardrobe' }, ...TABS.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'data-id': id, onclick: () => open(id) }, icon(id), h('span', {}, label))))
  const surprise = () => {
    const c = () => pick(COLOURS), [, clothes] = pick(setsFor(sex).filter(([n]) => !locked(`Ready-made outfits:${n}`))), mix = Math.random() < 0.6, hair = pick(mine(HAIR).filter(([id]) => id !== 'bald' && !locked(`Style:${id}`)))[0]
    set({ skin: 1 + Math.floor(Math.random() * 6), tall: (sex === 'm' ? 0.94 : 0.88) + Math.random() * 0.13, build: Math.random() * 1.2 - 0.5, hair, hairColor: Math.random() < 0.7 ? pick(DYES.slice(0, 4)) : pick(DYES), hat: Math.random() < 0.3 ? pick(mine(HATS).filter(([id]) => !locked(`Hat:${id}`)))[0] : 'none', hatColor: c(), bag: Math.random() < 0.6 ? pick(mine(BAGS).filter(([id]) => !locked(`Bag or thing to carry:${id}`)))[0] : 'none', bagColor: c(), bottom: 'chinos', ...clothes,
      ...(mix ? { top: pick(mine(TOPS).filter((t) => !t[2]))[0], topColor: c(), alt: c(), pattern: pick(PATTERNS)[0], bottom: pick(mine(BOTTOMS))[0], bottomColor: c(), shoes: pick(mine(SHOES))[0], shoeColor: c() } : {}),
      face: { jaw: (sex === 'm' ? 0.98 : 0.89) + Math.random() * 0.14, eyes: 0.94 + Math.random() * 0.18, nose: 0.7 + Math.random() * 0.45, brow: (sex === 'm' ? 0.85 : 0.55) + Math.random() * 0.5, eyeColor: pick(EYES.slice(0, 3)), lips: '', freckles: Math.random() < 0.15, glasses: Math.random() < 0.3 ? pick(GLASSES.filter(([id]) => !locked(`Glasses:${id}`)))[0] : 'none', beard: sex === 'm' && Math.random() < 0.25 ? pick(BEARDS)[0] : 'none' } })
    g.studio.hello(); sound.whisper()
  }
  const reset = () => { both[sex] = structuredClone(sex === 'm' ? BOY : GIRL); wear(); draw() }
  const done = (e: Event) => { e.preventDefault(); g.name = name.value.trim() || (sex === 'm' ? 'Ah Boy' : 'Ah Girl'); save(); for (const f of off) f(); el.remove(); start() }
  const panel = h('form', { className: 'wardrobe', onsubmit: done }, h('header', {}, h('h2', {}, 'Your look'), purse, sexes), rail, note, body, h('footer', {}, h('label', { htmlFor: 'name' }, 'Name'), name, h('button', { className: 'go', type: 'submit' }, shop ? 'Back to town' : 'Enter Boon Lay')))
  const el = h('main', { id: 'creator' }, panel, h('div', { className: 'under' }, h('button', { className: 'plain', type: 'button', onclick: surprise }, icon('dice'), 'Surprise me'), h('button', { className: 'plain', type: 'button', onclick: reset }, icon('undo'), 'Start over'), h('span', {}, icon('turn'), 'Drag to turn, scroll to zoom')))
  const canvas = g.stage.renderer.domElement, drag = (e: PointerEvent) => { if (e.buttons) g.studio.spin += e.movementX * 0.011 }, wheel = (e: WheelEvent) => { g.studio.zoom = Math.max(0.45, Math.min(1.4, g.studio.zoom + e.deltaY * 0.0012)) }, size = () => (g.studio.side = panel.offsetWidth)
  canvas.addEventListener('pointermove', drag); canvas.addEventListener('wheel', wheel, { passive: true }); addEventListener('resize', size); const off = [() => canvas.removeEventListener('pointermove', drag), () => canvas.removeEventListener('wheel', wheel), () => removeEventListener('resize', size)]
  root.append(el); size(); wear(); draw(); g.studio.hello(); if (import.meta.env.DEV) Object.assign(window, { C: { open, set, S, surprise, sex: (v: 'm' | 'f') => { sex = v; wear(); draw() } } })
}

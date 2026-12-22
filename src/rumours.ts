import type { BrainEvent, TownId } from './brain/contract.ts'

export interface Hearing { npc: string; from: string; version: string; at: number; town: TownId; x: number; z: number; phone: boolean }
export interface Rumour { id: string; text: string; heard: Map<string, Hearing>; over: boolean; started: number }

/** The record of who told whom. The heatmap and the tree are both drawn from this. */
export class RumourBook {
  all: Rumour[] = []
  get(id?: string) { return this.all.find((r) => r.id === id) }
  get latest() { return this.all.at(-1) }
  knows(npc: string) { return this.all.some((r) => !r.over && r.heard.has(npc)) }
  whisper(id: string, text: string, at: number, npc: string, where: { town: TownId; x: number; z: number }) {
    let r = this.get(id)
    if (!r) this.all.push((r = { id, text, heard: new Map(), over: false, started: at }))
    if (r.heard.has(npc)) return false
    r.heard.set(npc, { npc, from: 'you', version: text, at, phone: false, ...where }); return true
  }
  /** Ignores anything that would break the tree: unknown rumours, tellers who never heard it, repeats. */
  chat(e: Extract<BrainEvent, { type: 'chat' }>, at: number, where: { town: TownId; x: number; z: number }) {
    const r = this.get(e.rumourId)
    if (!r || !e.version || !r.heard.has(e.from) || r.heard.has(e.to)) return false
    r.heard.set(e.to, { npc: e.to, from: e.from, version: e.version, at, phone: e.via === 'phone', ...where }); return true
  }
}

// The whole agreement between the game (world, bodies, UI) and the brain (memory, talking, AI).
// Change this file only when both of you agree.

export type TownId = 'boonlay' | 'lakeside' | 'chinesegarden'

export interface NpcProfile {
  id: string
  name: string
  age: number
  job: string
  town: TownId
  personality: string
  secret: string
  problem: string
  catchphrase: string
  /** 0 to 1: how eagerly they pass things on. */
  gossip: number
}

export interface NpcPosition { id: string; town: TownId; x: number; z: number }

export interface WhisperResult {
  reply: string
  believed: boolean
  /** 0 to 100, after this whisper. */
  trust: number
  /** Set when they believed it. Every later chat about it carries the same id. */
  rumourId?: string
}

export type BrainEvent =
  | {
      type: 'chat'
      from: string
      to: string
      lines: { speaker: string; text: string }[]
      /** Only when `from` passed a rumour to `to`: the rumour, and the words `to` now believes. */
      rumourId?: string
      version?: string
      /** 'phone' = WhatsApp, so the two need not be near each other. */
      via?: 'phone'
    }
  | {
      type: 'headline'
      rumourId: string
      title: string
      body: string
      /** True when this story ends the rumour (say, it was proven false): people calm down. */
      final?: boolean
    }

export interface Brain {
  /** Called once, before anything else. Call `emit` whenever something happens. */
  start(npcs: NpcProfile[], emit: (e: BrainEvent) => void): void
  /** Called about once a second with where everybody is, in metres. */
  tick(positions: NpcPosition[]): void
  whisper(npcId: string, text: string, playerName: string): Promise<WhisperResult>
}

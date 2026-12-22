import type { Brain, BrainEvent, NpcProfile } from './contract.ts'
import { MockBrain } from './mock.ts'
import { realBrain } from './real.ts'

/** Uses the real brain, and switches to the offline one for good if it fails or takes over 8 seconds. */
export function connectBrain(real: Brain | null = realBrain, limit = 8000): Brain {
  const mock = new MockBrain()
  let live = real, send: (e: BrainEvent) => void = () => {}
  const drop = (why: unknown) => { if (live) console.warn('Real brain dropped, using the offline one:', why); live = null }
  return {
    start(npcs: NpcProfile[], emit) { send = emit; mock.start(npcs, (e) => { if (!live) send(e) }); try { live?.start(npcs, (e) => { if (live) send(e) }) } catch (e) { drop(e) } },
    tick(p) { if (live) try { live.tick(p) } catch (e) { drop(e) } else mock.tick(p) },
    async whisper(id, text, player) {
      if (live) {
        let timer: ReturnType<typeof setTimeout> | undefined
        try { return await Promise.race([live.whisper(id, text, player), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('timed out')), limit) })]) } catch (e) { drop(e) } finally { clearTimeout(timer) }
      }
      return mock.whisper(id, text)
    },
  }
}

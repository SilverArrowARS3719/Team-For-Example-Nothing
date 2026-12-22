/** Ways to earn that never run out: reach the goal, get paid, start again. */
export interface Job { id: string; title: string; text: string; goal: number; unit: string; coins: number }
export const JOBS: Job[] = [
  { id: 'walk', title: 'Steps for coins', text: 'Travel 500 metres on foot', goal: 500, unit: ' m', coins: 100 },
  { id: 'run', title: 'Kancheong spider', text: 'Run 300 metres. Hold Shift', goal: 300, unit: ' m', coins: 50 },
  { id: 'meet', title: 'Friendly neighbour', text: 'Talk to 5 neighbours you have not met', goal: 5, unit: '', coins: 60 },
  { id: 'explore', title: 'See the neighbourhood', text: 'Find 4 new places', goal: 4, unit: '', coins: 80 },
  { id: 'ride', title: 'Next station', text: 'Take the MRT to another town', goal: 1, unit: '', coins: 40 },
]
export class Tally {
  have: Record<string, number> = {}; private seen = new Set<string>(); private paid: (j: Job) => void
  constructor(paid: (j: Job) => void) { this.paid = paid }
  add(id: string, n = 1) { const j = JOBS.find((o) => o.id === id)!; let v = (this.have[id] ?? 0) + n; while (v >= j.goal) { v -= j.goal; this.paid(j) } this.have[id] = v }
  /** Counts each person or place only once. */
  once(id: string, what: string) { const k = `${id}:${what}`; if (!this.seen.has(k)) { this.seen.add(k); this.add(id) } }
}

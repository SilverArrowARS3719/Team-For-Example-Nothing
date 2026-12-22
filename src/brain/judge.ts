import type { NpcProfile } from './contract.ts'

/** How a sensible person weighs up a story: who they are, what they know, who is telling them, and how silly it sounds. */
const WILD = /\b(alien|ufo|dragon|ghost|zombie|dinosaur|magic|vampire|unicorn|giant|godzilla|merlion walk|time travel|moon|superhero|pontianak)/i
const DOUBTER = /teacher|principal|professor|librarian|police|nurse|lawyer|pilot|researcher|engineer|manager|detective|officer|architect|technician/i
/** People who would know better, and what they say. */
const KNOWS: [RegExp, RegExp, string][] = [
  [/\b(mrt|train|station)/i, /train station|bus captain/i, 'I work in transport. If that was true, I would have been told first.'],
  [/\b(exam|school|psle|homework|class)/i, /teacher|principal|childcare/i, 'I am from the school side. Nobody told us anything like that.'],
  [/\b(crocodile|otter|lake|fish)/i, /otter researcher|lake historian|park ranger|boat uncle|koi/i, 'I am at the lake every day. I have seen no such thing.'],
  [/\b(library|book)/i, /librarian/i, 'I work in the library, you know. Not true.'],
  [/\b(rain|storm|flood|weather|haze|snow)/i, /weather/i, 'I read the forecast this morning. No such thing.'],
  [/\b(police|crime)/i, /police/i, 'If that happened, it would be on my desk.'],
  [/\b(fire|explode|burn)/i, /firefighter/i, 'We had no call about that at the station.'],
  [/\b(mall|jurong point|sale)/i, /mall manager/i, 'I manage the mall. That is news to me.'],
]
/** What gets each sort of person excited. */
const CARES: [RegExp, (p: NpcProfile) => boolean][] = [
  [/\b(exam|school|homework|psle|cancel)/i, (p) => p.age < 23 && p.age > 6],
  [/\b(free|cheap|discount|sale|price|dollar|cents|gst)/i, (p) => p.age > 40],
  [/\b(rice|kopi|food|noodle|prata|laksa|durian|satay|bubble tea|chicken)/i, () => true],
  [/\b(mrt|train|bus)/i, (p) => p.age > 17 && p.age < 60],
  [/\b(crocodile|snake|otter|cat|dog|animal)/i, (p) => p.age < 14 || /mum|caregiver|pet|cat|dog|fisherman/i.test(p.job)],
]
const expert = (p: NpcProfile, text: string) => KNOWS.find(([topic, job]) => topic.test(text) && job.test(p.job))

/** The chance, 0 to 1, that this person believes it. `sources` counts the others who already told them. */
export function belief(p: NpcProfile, text: string, trust: number, sources = 0) {
  let k = 0.32 + (trust / 100) * 0.5 + p.gossip * 0.2 + sources * 0.22
  if (CARES.some(([topic, who]) => topic.test(text) && who(p))) k += 0.13
  if (DOUBTER.test(p.job)) k -= 0.16
  if (WILD.test(text)) k -= p.age < 12 ? 0.05 : 0.38
  if (/!{2,}|\b(definitely|100%|confirm|trust me|swear)\b/i.test(text)) k -= 0.06 // trying too hard
  if (expert(p, text)) k = Math.min(k - 0.45, 0.3)
  return Math.max(0.02, Math.min(0.97, k))
}
/** Why they do not buy it, in their own terms. */
export function doubt(p: NpcProfile, text: string, trust: number) {
  const e = expert(p, text); if (e) return e[2]
  if (trust < 35) return 'After last time? I am not listening to you.'
  if (WILD.test(text)) return p.age < 14 ? 'Even I know that is not real.' : 'Wah, you watch too many movies ah?'
  if (DOUBTER.test(p.job)) return 'Got proof or not? Show me where you read it.'
  return p.gossip > 0.6 ? 'Hmm, nobody else told me this. I wait and see.' : 'Sure or not? I don’t buy it, leh.'
}
/** How likely two people are to have each other’s number and use it. */
export const closeness = (a: NpcProfile, b: NpcProfile) => (a.town === b.town ? 2 : 0) + (Math.abs(a.age - b.age) < 12 ? 2 : 0) + ((a.age < 22) === (b.age < 22) ? 1 : 0)

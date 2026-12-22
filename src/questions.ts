/** What the police already know from asking around. All of it comes from the real record of who told whom. */
export interface Evidence { text: string; witness: string; count: number; last: string; version: string; blame: { id: string; name: string; by: string } }
/** `tell` is the truth, `lie` can be checked, `quiet` is nothing at all, `dodge` changes the subject. */
export type Kind = 'tell' | 'lie' | 'quiet' | 'dodge' | 'confess'
export interface Answer { say: string; kind: Kind; back: string; blames?: string }
export interface Question { ask: string; answers: Answer[] }
export type Ending = 'truth' | 'lied' | 'silent' | 'warned'

const quiet = (back: string): Answer => ({ say: 'Say nothing', kind: 'quiet', back })
export const questions = (e: Evidence): Question[] => [
  { ask: `Sit. ${e.witness} says you told them "${e.text}". Is that right?`, answers: [
    { say: `Yes, I told ${e.witness}`, kind: 'tell', back: 'Good. That matches what we were told.' },
    { say: `I never spoke to ${e.witness}`, kind: 'lie', back: `Funny. ${e.witness} described you very clearly. Even the shoes.` },
    quiet('Never mind. I have a full flask of kopi and nowhere to be.')] },
  { ask: e.count > 1 ? `${e.count} people have heard it now. ${e.last} heard it as "${e.version}". Who made this up?` : 'So who made this up?', answers: [
    { say: 'I did. I made it up', kind: 'confess', back: 'Thank you. That is all we wanted to know.' },
    { say: `${e.blame.name} did!`, kind: 'lie', blames: e.blame.id, back: `We called ${e.blame.name} just now. They heard it from ${e.blame.by}. And now they are very angry with you.` },
    quiet('You hear that clock? It is louder when nobody talks.')] },
  { ask: 'Before you told anybody, did you check whether it was true?', answers: [
    { say: 'No. I should have', kind: 'tell', back: 'Most people sitting in that chair say the same thing.' },
    { say: 'Yes, I saw it myself', kind: 'lie', back: 'We sent someone to look. There is nothing there.' },
    quiet('Okay lor. I write down: "Looked at the table."')] },
  { ask: 'Last question. Do you want to tell me how it really started?', answers: [
    { say: 'Okay. It was me', kind: 'confess', back: 'There. Not so hard, right?' },
    { say: 'Can I call home first?', kind: 'dodge', back: 'We called already. They are on the way, and they did not sound happy.' },
    quiet('Up to you. We can both sit here.')] },
]
/** Silence is slow. Four of them make the two hours. */
export const minutes = (k: Kind) => (k === 'quiet' ? 30 : 10)
export function ending(said: Kind[]): Ending {
  const n = (k: Kind) => said.filter((s) => s === k).length
  return n('confess') ? 'truth' : n('lie') > 1 ? 'lied' : n('quiet') > 2 ? 'silent' : 'warned'
}

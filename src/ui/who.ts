import { NPCS } from '../npcs.ts'

const at = new Map(NPCS.map((n, i) => [n.id, i]))
/** Everyone has a colour of their own, used wherever they speak: over their head, in the talk box and in the chats. Yours is yellow. */
export const tone = (id: string) => `oklch(${(at.get(id) ?? 0) % 2 ? 0.9 : 0.85} .085 ${(((at.get(id) ?? 0) * 137.5 + 140) % 300) + 105})`

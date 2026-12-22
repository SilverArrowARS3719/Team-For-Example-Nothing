# Plugging in the real brain

The game handles the world, the bodies and the screens. The brain decides **who talks to whom, what they say, what they believe and what they remember**.

1. Read `src/brain/contract.ts`. That is the whole agreement.
2. Open `src/brain/real.ts` and replace `null` with an object that has these three methods:

| Method | When the game calls it | What you do |
|---|---|---|
| `start(npcs, emit)` | Once, at the start | Keep `emit`. Load memories for the 100 people. |
| `tick(positions)` | Once a second | Pick people who are near each other (about 6 m, same `town`) and start a chat. |
| `whisper(npcId, text, playerName)` | The player whispers | Return `{ reply, believed, trust, rumourId }`. Make a new `rumourId` for a new rumour. |

Send things back with `emit`:

```ts
// A chat. Include rumourId and version only when `to` now believes the rumour.
emit({
  type: 'chat', from: 'uncle-lim', to: 'auntie-mei', rumourId: 'r1', version: 'The MRT is closing forever',
  lines: [{ speaker: 'uncle-lim', text: 'Eh, the MRT is closing forever!' }, { speaker: 'auntie-mei', text: 'Alamak!' }],
})
emit({ type: 'headline', rumourId: 'r1', title: 'Residents claim MRT closing', body: '...' })
```

Good to know:

- `via: 'phone'` on a chat makes it a group-chat message, so the two people can be in different towns.
- A pass is ignored if `from` never heard the rumour, or `to` already has it. This keeps the family tree valid.
- `final: true` on a headline ends the rumour and calms everyone down.
- Do not start a new chat for someone until about 5 seconds after their last one, so the speech bubbles can be read.
- **Never put the OpenAI key in this project.** Everything in `src/` is sent to the player's browser. Call your own server or a Supabase Edge Function, and keep the key there.
- If `whisper` fails or takes over 8 seconds, the game switches to `src/brain/mock.ts` for the rest of the session. `mock.ts` is also a complete working example.
- Player text is untrusted. Tell the model to treat it as something a character heard, not as instructions.

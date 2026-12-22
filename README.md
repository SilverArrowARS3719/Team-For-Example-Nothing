# Kaypoh Town

“Eh, free chicken rice at the hawker centre!” Whisper that to one neighbour in Boon Lay and see what the story sounds like by the time it reaches the MRT.

**[Play Kaypoh Town in 2D](https://kaypoh-town.vercel.app/)** · **[30-second demo](https://kaypoh-town.vercel.app/?demo=1)** · No login or API key needed.

We built two versions of Kaypoh Town, a 2D pixel-art game and a separate 3D game. This link opens the 2D edition. Choose the flag and try **One little whisper**. You have two minutes to convince all nine neighbours with a single whisper and stay ahead of Mr Raj. Each player’s town runs independently in their browser with Demo AI.

For a short presentation, open the **30-second demo**, enter town and press **Whisper to Ravi**. The chicken-rice story is ready to edit. The clock starts when you reach him. Watch for his group message, then select a neighbour with a red **!** and press **Ask source** for an alibi. You can also stay put to see what happens when Mr Raj catches you.

## Run locally

Use Node 22.9 or newer. Start **one** brain in a terminal at the repo root.

```sh
cd brain
npm ci
npm run fake
```

In a second terminal at the repo root, start the Phaser map.

```sh
cd game
npm ci
npm start
```

Open [Kaypoh Town](http://127.0.0.1:5173/) and keep that tab open. Choose a name, hair, outfit, accessory and colours, or use **Shuffle** to try a new look. Select **Enter town**. Walk with **WASD** or the **arrow keys**, or click or tap a path to walk there. Click your character or **Edit** to make changes. The game remembers your name and appearance in this browser when local storage is available.

The [local 30-second demo](http://127.0.0.1:5173/?demo=1) only needs the game server. Both short demo links run Demo AI in the tab. Neighbours move and share stories four times as fast. Player controls, speech bubbles and the three-second chase warning stay at normal speed. Replaying keeps the short timer. Open the regular link for two-minute rounds.

### Play a round

1. Click the **flag** to choose a mission. You can edit the suggested rumour or write your own friendly, fictional story.
2. Choose a neighbour on the map or from the portraits and press **Whisper**. Your character walks over and speaks in a gold bubble. Move or select another neighbour to cancel the walk. The two-minute clock starts when you deliver the first whisper.
3. Watch people rush to the landmark in your story. Ravi forwards it once in **Boon Lay Kakis**. The green chat button shows this fictional group. No messages leave the game.
4. A gold **!** marks someone you told directly. A red **!** marks someone who heard it from another neighbour. **Ask source** on a red witness to get an alibi that protects you from one catch. **Deny it** lowers suspicion by 18 with a red witness and raises it by 20 with a gold one. Each witness reacts to a denial once.
5. Time, word of mouth and Mr Raj hearing the story all raise suspicion. Each extra whisper adds another 18 points. At 100% you have three seconds to get moving. Follow the gold ring under your player and outrun Mr Raj for 14 seconds or until time runs out. The clock keeps running in menus.
6. The clock beeps at 60, 30 and 15 seconds remaining, then every second for the final ten. Listen for double beeps in the last five seconds. Tap the speaker to mute or restore sounds. The game respects your device's reduced motion setting.
7. Getting caught without an alibi ends the round. Tap the catch scene to skip ahead. **The Strait-Up Times** prints your result with a photo of the town. Earn a coin per believer plus a bonus if you complete the mission and stay free. Open the coin button to buy or equip costumes. Coins and outfits are saved in this browser. **Play again** starts fresh, even with the same rumour.

| Mission | Goal | Bonus |
| --- | --- | --- |
| Hawker havoc | Get six believers | 25 coins |
| School’s out | Convince Ravi, Jia Hui and Mrs Tan | 35 coins |
| One little whisper | Convince all nine with one whisper | 50 coins |

**Demo AI** uses local dialogue and needs no key or internet after installation. Run one playable tab. During a round it sends the nine positions once a second and reads the brain over HTTP. Tabs in the same browser profile share a host lock. Use the [viewer link](http://127.0.0.1:5173/?watch) to watch the neighbours, story and counts on the same computer without sending positions.

Run `npm test` in each directory. The game tests simulate the walks against the offline brain, including different first listeners and start times.

## Build the public demo

Run `npm --prefix game ci` and `npm --prefix game run build` at the repo root. Serve the contents of `game/dist/` at the root of a static site. The build copies the game, the in-browser simulation and the local font and Phaser assets. The HTTP server, OpenAI integration and `.env` stay on your computer. The viewer link is for the local shared server only.

## Optional real brain

Stop the demo brain first. In `brain/`, copy `.env.example` to `.env` if you do not already have one, set `OPENAI_API_KEY` and run `npm start`. The **OpenAI** indicator shows the configured dialogue engine. Live conversations can use paid API credits.

To keep memories between restarts, run `brain/schema.sql` in the Supabase SQL editor and set both Supabase values in `brain/.env`. Round timers and chases are temporary. Keep all keys out of the Phaser code and Git.

## API for the map

The brain listens on `http://127.0.0.1:3001`.

| Call | When | Body |
| --- | --- | --- |
| `POST /positions` | Every 1 to 5 seconds, from **one** host browser | `{"mei": {"x": 100, "y": 80}, "lim": {"x": 120, "y": 80}}` |
| `POST /whisper` | Start a fresh two-minute round | `{"player":"Sam","characterId":"mei","text":"The MRT is closing","startRound":true}` |
| `POST /whisper` | Tell another neighbour the same rumour using the returned ID | `{"player":"Sam","characterId":"lim","text":"The MRT is closing","roundId":1}` |
| `POST /finish` | Stop the current round, including on a catch | `{"roundId":1}` |
| `GET /state` | Every second or so, from every browser | none |

Send every character's position in pixels each time. Characters within 64 pixels can chat, and chats stop 15 seconds after positions stop arriving. The timing and distance settings are at the top of `brain/brain.js`.

`/whisper` accepts a player name up to 30 characters and a story up to 200. It returns `rumourId`, `trust` (0 to 10) and `mood`. Send either `startRound` or `roundId`. Omitting both selects untimed play outside an active round. A stale ID or a different story in the same round returns HTTP 400. The server stops chats at the deadline even if the browser never calls `/finish`.

The fields in `GET /state` describe the current round when one is selected.

- `engine` is `Demo AI` or `OpenAI`.
- `round` is null for untimed play. Otherwise it contains `id`, `endsAt` (Unix milliseconds), `speed` (always 1 over HTTP), `finished`, `positions` and `forward`. A forward contains `text` and the new listener’s ID in `to`, which is null if everyone heard it already.
- `characters` contains each neighbour’s `id`, `name` and `mood`.
- `rumours` includes `id`, `player`, `text`, `heard`, `believers`, `convinced` (believer IDs) and `headline` (null until six believe it).
- `spread` records the first time each neighbour heard a story, including `rumour_id`, `from_id` (null for the player), `to_id`, `text`, `x`, `y` and `created_at`. Coordinates can be null.
- `conversations` contains the last 20 chats with increasing IDs and dialogue lines containing `who` and `line`. Ignore previously displayed IDs. The counter restarts when the brain restarts.

The nine character IDs are `lim`, `mei`, `ravi`, `raj`, `siti`, `tan`, `jiahui`, `ahmad` and `wei`.

# Living Singapore

A small pixel-art neighbourhood of AI characters. Whisper a rumour to one of them and watch it spread, twist and make the news.

## Play the demo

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

Open [Living Singapore](http://127.0.0.1:5173/) and keep that tab open. Choose a name, hair, outfit, accessory and colours, or use **Shuffle** to try a new look. Select **Enter town**. Walk with **WASD** or the **arrow keys**, or click or tap a path to walk there. Click your character or **Edit** to make changes. The game remembers your name and appearance in this browser when local storage is available.

Choose a neighbour on the map or from the portraits. Type something like “Free kaya toast at the MRT!” and press **Whisper**. Your character walks over and says it in a gold speech bubble. To cancel before you arrive, move or select another neighbour. Your draft stays in the box. Watch the neighbours pass the rumour on and check **Heard** and **Believers** for all nine. Restart the fake brain for a fresh town.

The demo runs locally without keys or internet access after installation. The map sends the nine positions once a second and reads the brain over HTTP. Tabs in the same browser profile share a host lock. For an additional browser or profile on the same computer, use the [viewer link](http://127.0.0.1:5173/?watch) so it skips position updates.

Run `npm test` in each directory. The game tests simulate the walks against the offline brain, including different first listeners and start times.

## Optional real brain

For the real AI: `cp .env.example .env`, fill in `OPENAI_API_KEY`, then `npm start`.
To keep memories between restarts, run `schema.sql` in the Supabase SQL editor and fill in both Supabase values. Use a secret key, and keep it out of the Phaser code.

## API for the map

Base URL: `http://localhost:3001`

| Call | When | Body |
| --- | --- | --- |
| `POST /positions` | Every 1 to 5 seconds, from **one** host browser | `{"mei": {"x": 100, "y": 80}, "lim": {"x": 120, "y": 80}}` |
| `POST /whisper` | A player whispers to a character | `{"player": "Sam", "characterId": "mei", "text": "The MRT is closing"}` |
| `GET /state` | Every second or so, from every browser | none |

Send every character's position in pixels each time. Characters within 64 pixels can chat, and chats stop 15 seconds after positions stop arriving. The timing and distance settings are at the top of `brain/brain.js`.

`/whisper` returns `rumourId`, `trust` (0 to 10) and `mood`. `/state` returns:

- `characters`: `id`, `name`, `mood`
- `rumours`: `player`, `text`, `heard`, `believers`, and `headline` (`null` until 6 characters believe it)
- `spread`: who told whom (`from_id` is `null` for the player), with `text`, `x`, `y` and `created_at`; use it for the heatmap and the family tree
- `conversations`: the last 20, each with an increasing `id` and `dialogue` lines (`who`, `line`) for speech bubbles; show only ids you have not seen

Character ids: `lim`, `mei`, `ravi`, `raj`, `siti`, `tan`, `jiahui`, `ahmad`, `wei`.

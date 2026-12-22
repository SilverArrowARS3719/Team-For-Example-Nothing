# Kaypoh Town

Whisper one rumour and watch it spread. The first page lets you pick between two versions of the game:

- **2D** takes you to a 30-second demo with nine neighbours in pixel-art Boon Lay. Open `/2d/index.html` directly for two-minute rounds. Code in `game/` and `brain/`.
- **3D:** walk around Boon Lay, Lakeside and Chinese Garden with a hundred neighbours. Code in `src/` and `3d/`.

```bash
npm install     # also installs the 2D game
npm run dev     # play at http://localhost:5173 (starts the AI server for 3D too)
npm run brain   # only if you play the built 3D version: the AI server on its own
npm test        # checks the 3D people, rumours and fallback
npm run build   # makes dist/ with the first page and both games
npm run map     # downloads the 3D map again (not needed to play)
```

The 2D game is copied into `public/2d` each time you run `dev` or `build`. If you change it while `dev` is running, run `npm run 2d`. Here it uses its built-in Demo AI, so it needs no key. See [2D.md](2D.md) for its rules, tests, 30-second demo and running it on its own.

## The 3D version

**Controls:** WASD walk, Shift sprint, Space jump, mouse look, E talk or go through the MRT gates, P phone, V first/third person, H heatmap, T who told whom, N the 100, M quests, C wardrobe and shop, L night or day.

**The brain:** `src/brain/real.ts` decides who believes, who tells whom and how a rumour changes. Paste an OpenAI key after `OPENAI_API_KEY=` in `.env` (copy `.env.example`) and the AI writes the words, including ordinary chat. No restart needed, and the key never reaches the browser. Without a key, the same logic uses its own built-in lines. See [BRAIN.md](BRAIN.md).

Street layouts and building outlines © OpenStreetMap contributors (ODbL). Landmarks, interiors, people, shops and news are made up.

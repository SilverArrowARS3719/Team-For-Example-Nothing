# Kaypoh Town

Whisper one rumour. A hundred neighbours will do the rest. A 3D browser game set in Boon Lay, Lakeside and Chinese Garden.

```bash
npm install
npm run dev     # play at http://localhost:5173
npm run brain   # only if you play the built version: the AI server on its own (npm run dev starts it for you)
npm test        # checks the people, the rumour spread and the fallback
npm run build   # makes dist/, which any static host can serve
npm run map     # downloads the map again (not needed to play)
```

**Controls:** WASD walk, Shift sprint, Space jump, mouse look, E talk or go through the MRT gates, P phone, V first/third person, H heatmap, T who told whom, N the 100, M quests, C wardrobe and shop, L night or day.

**The brain:** `src/brain/real.ts` decides who believes, who tells whom and how a rumour changes. Paste an OpenAI key after `OPENAI_API_KEY=` in `.env` (copy `.env.example`) and the AI writes the words, including ordinary chat. No restart needed, and the key never reaches the browser. Without a key, the same logic uses its own built-in lines. See [BRAIN.md](BRAIN.md).

Street layouts and building outlines © OpenStreetMap contributors (ODbL). Landmarks, interiors, people, shops and news are made up.

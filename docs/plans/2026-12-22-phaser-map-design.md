# Living Singapore map

A player can choose any of nine neighbours, whisper a rumour and see it travel through the town in two minutes.

## Design

Use a single 960 × 600 Phaser scene. The hawker centre, MRT, school and void deck frame two horizontal walkways and a central crossing. Residents stand out against light pavement. A gold marker identifies the selected recipient, and the same portraits appear in the keyboard-accessible form. Speech bubbles sit above the speakers. The map is the quiet background (tier 4) and the controls and conversations are the foreground (tier 3).

The browser computes paths from wall time so another tab can follow the same walk. One local host sends positions. Every tab polls the brain for dialogue and counts, resets its conversation cursor when the server restarts, and keeps an unsent draft on failure. The brain remains responsible for meetings and beliefs. No API changes, stored credentials, heatmap, family tree or newspaper.

## Implementation and checks

1. In `game/game.test.js`, exercise the real offline brain with positions sampled from `game/town.js`. Run `npm test` in `game/` before and after implementing routes and conversation deduplication. Check all nine starting residents, walkable positions and a server restart.
2. In `game/index.html`, `game/style.css` and `game/main.js`, connect the scene, resident picker, form and speech to the HTTP API. Use local artwork and locally installed Phaser. Serve only game files from `game/server.js`.
3. Run `npm run fake` in `brain/` and `npm start` in `game/`. In Chromium, test a map click, sending a whisper, new bubbles, a second tab, recovery and phone layouts. Document both commands in `README.md`. Run both test suites before opening the PR.

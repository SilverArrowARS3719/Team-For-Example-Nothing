import { createBrain, emptyData } from './brain.js';
import { characters } from './characters.js';
import { askFake } from './fake.js';

// Public games run in their own tab. No shared town, API key or external requests.
export const shared = false;
const brain = createBrain({ data: emptyData(characters), ask: askFake });
let nextTick, interval;

export async function request(path, data) {
  switch (path) {
    case 'state':
      return { ...brain.state(), engine: 'Demo AI' };
    case 'whisper':
      if (data.startRound) {
        interval = 5000 / (data.speed ?? 1);
        nextTick = Date.now() + interval;
      }
      return brain.whisper(data);
    case 'positions':
      brain.setPositions(data);
      if (Date.now() >= nextTick) {
        nextTick = Date.now() + interval;
        await brain.tick();
      }
      return;
    case 'finish':
      return brain.finish(data.roundId);
    default:
      throw new Error('Unknown game action');
  }
}

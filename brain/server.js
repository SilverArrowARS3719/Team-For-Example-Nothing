import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { askFake, askOpenAI } from './ai.js';
import { createBrain, emptyData } from './brain.js';
import { characters } from './characters.js';

const TICK = 5_000;

class BadRequest extends Error {}

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw new BadRequest('body too large');
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new BadRequest('body must be JSON');
  }
}

function text(value, name, max) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > max) throw new BadRequest(`${name} must be 1 to ${max} characters`);
  return trimmed;
}

export function createServer(brain) {
  const routes = {
    'GET /state': () => brain.state(),
    'POST /positions': (body) => {
      const entries = Object.entries(body ?? {});
      for (const [id, p] of entries) {
        if (!brain.hasCharacter(id)) throw new BadRequest(`unknown character: ${id}`);
        if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) throw new BadRequest(`${id} needs numeric x and y`);
      }
      brain.setPositions(Object.fromEntries(entries.map(([id, { x, y }]) => [id, { x, y }])));
      return { ok: true };
    },
    'POST /whisper': (body) => {
      if (!brain.hasCharacter(body?.characterId)) throw new BadRequest('unknown characterId');
      return brain.whisper({
        player: text(body.player, 'player', 30),
        characterId: body.characterId,
        text: text(body.text, 'text', 200),
      });
    },
  };

  return http.createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end(value && JSON.stringify(value));
    };
    if (req.method === 'OPTIONS') return send(204);
    const route = routes[`${req.method} ${req.url.split('?')[0]}`];
    if (!route) return send(404, { error: 'not found' });
    try {
      send(200, route(req.method === 'POST' ? await readJson(req) : undefined));
    } catch (err) {
      if (err instanceof BadRequest) return send(400, { error: err.message });
      console.error(err);
      send(500, { error: 'server error' });
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, OPENAI_API_KEY, FAKE_AI, PORT = 3001, HOST = '127.0.0.1' } = process.env;
  if (!FAKE_AI && !OPENAI_API_KEY) throw new Error('Set OPENAI_API_KEY in brain/.env, or use: npm run fake');
  if (Boolean(SUPABASE_URL) !== Boolean(SUPABASE_SECRET_KEY)) throw new Error('Set both SUPABASE_URL and SUPABASE_SECRET_KEY, or neither');

  const store = SUPABASE_URL && !FAKE_AI
    ? await (await import('./store.js')).openStore(SUPABASE_URL, SUPABASE_SECRET_KEY, characters)
    : { data: emptyData(characters) };
  const brain = createBrain({ ...store, ask: FAKE_AI ? askFake : askOpenAI });
  setInterval(() => brain.tick(), TICK);
  createServer(brain).listen(PORT, HOST, () => {
    console.log(`Brain on http://${HOST}:${PORT} (AI: ${FAKE_AI ? 'fake' : 'OpenAI'}, storage: ${store.save ? 'Supabase' : 'memory only'})`);
  });
}

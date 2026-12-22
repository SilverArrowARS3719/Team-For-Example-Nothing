const NEAR = 64; // pixels
const PAIR_COOLDOWN = 30_000;
const POSITIONS_FRESH = 15_000; // no game open = no AI spending
const MAX_CHATS_PER_TICK = 3;
const BELIEVES = 6; // out of 10
const HEADLINE_AT = 6; // believers
const START_TRUST = 7;

const clamp = (n) => Math.max(0, Math.min(10, Math.round(Number(n) || 0)));
const pairKey = (a, b) => [a, b].sort().join('|');

export const emptyData = (characters) => ({
  characters: structuredClone(characters), rumours: [], memories: [], spread: [], player_trust: [],
});

// ask(a, b, memoriesA, memoriesB) is the AI call. save(table, row) persists a row.
export function createBrain({ data, ask, save = () => {}, now = Date.now }) {
  let positions = {};
  let positionsAt = -Infinity;
  let conversationId = 0;
  const conversations = [];
  const lastChat = new Map();
  const busy = new Set();
  let round = null;
  const finished = () => round && now() >= round.endsAt;
  const current = m => !round || m.rumour_id === round.id;

  const character = (id) => data.characters.find((c) => c.id === id);
  const latest = (who, rumourId) => data.memories.findLast((m) => m.character_id === who && m.rumour_id === rumourId);
  const knownRumours = (who) => new Set(data.memories.filter((m) => current(m) && m.character_id === who && m.rumour_id).map((m) => m.rumour_id));
  const believers = (rumourId) => data.characters.filter((c) => latest(c.id, rumourId)?.believe >= BELIEVES);

  function add(table, row) {
    const full = { id: (data[table].at(-1)?.id ?? 0) + 1, ...row, created_at: new Date(now()).toISOString() };
    data[table].push(full);
    save(table, full);
    return full;
  }

  function setMood(who, mood) {
    const c = character(who);
    c.mood = mood;
    save('characters', c);
  }

  function trustRow(player, who) {
    let row = data.player_trust.find((t) => t.player === player && t.character_id === who);
    if (!row) data.player_trust.push((row = { player, character_id: who, trust: START_TRUST }));
    return row;
  }

  function remember(who, rumour, text, fromName, believe) {
    const before = rumour && latest(who, rumour.id);
    add('memories', { character_id: who, rumour_id: rumour?.id ?? null, text, from_name: fromName, believe });
    if (!rumour) return;

    // They stopped believing something the player told them directly: the player lied.
    const toldByPlayer = data.spread.some((s) => s.rumour_id === rumour.id && s.to_id === who && s.from_id === null);
    if (toldByPlayer && before?.believe > 2 && believe <= 2) {
      const row = trustRow(rumour.player, who);
      row.trust = clamp(row.trust - 3);
      save('player_trust', row);
      setMood(who, 'annoyed');
    }
    if (!rumour.headline && believers(rumour.id).length >= HEADLINE_AT) {
      rumour.headline = text;
      save('rumours', rumour);
    }
  }

  // Three newest plus the two most believed of the rest, using only the newest version of each rumour.
  function memoriesFor(who) {
    const mine = data.memories.filter((m) => current(m) && m.character_id === who && (!m.rumour_id || latest(who, m.rumour_id) === m)).reverse();
    return [...mine.slice(0, 3), ...mine.slice(3).sort((a, b) => b.believe - a.believe).slice(0, 2)];
  }

  function whisper({ player, characterId, text, startRound, roundId, speed = 1 }) {
    if (round && !roundId && !startRound) {
      if (!finished()) return null;
      round = null;
    }
    if (roundId && (round?.id !== roundId || finished())) return null;
    const same = (r) => r.player === player && r.text.toLowerCase() === text.toLowerCase();
    const previous = roundId ? data.rumours.find(r => r.id === roundId) : data.rumours.find(same);
    if (roundId && !same(previous)) return null;
    const rumour = !startRound && previous ? previous : add('rumours', { player, text, headline: null });
    if (startRound) {
      round = { id: rumour.id, endsAt: now() + 120_000 / speed, speed, forward: null };
      positionsAt = -Infinity; // Wait for the new host positions before pairing.
      conversations.length = 0;
      lastChat.clear();
      for (const c of data.characters) if (c.mood !== 'calm') setMood(c.id, 'calm');
    }
    const { trust } = trustRow(player, characterId);
    if (!latest(characterId, rumour.id)) {
      const { x = null, y = null } = positions[characterId] ?? {};
      add('spread', { rumour_id: rumour.id, from_id: null, to_id: characterId, text, x, y });
      remember(characterId, rumour, text, `${player} (player)`, trust);
    }
    if (trust <= 3) setMood(characterId, 'annoyed');
    return { rumourId: rumour.id, trust, mood: character(characterId).mood };
  }

  // One in-game group forward per round. Keep Ravi as the source for the rumour trail.
  function forward() {
    const memory = latest('ravi', round.id);
    if (round.forward || !memory || memory.believe < BELIEVES) return;
    const to = ['jiahui', 'tan', 'wei', 'siti', 'mei', 'lim', 'ahmad', 'raj']
      .find(id => character(id) && !latest(id, round.id));
    const text = memory.text;
    round.forward = { to: to ?? null, text };
    if (!to) return;
    const rumour = data.rumours.find(r => r.id === round.id);
    add('spread', { rumour_id: round.id, from_id: 'ravi', to_id: to, text, x: null, y: null });
    remember(to, rumour, text, character('ravi').name, 7);
    setMood(to, 'surprised');
  }

  function pickPairs() {
    const ids = Object.keys(positions).filter((id) => character(id) && !busy.has(id));
    const pairs = [];
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
      const close = Math.hypot(positions[a].x - positions[b].x, positions[a].y - positions[b].y) <= NEAR;
      const rested = now() - (lastChat.get(pairKey(a, b)) ?? -Infinity) >= PAIR_COOLDOWN / (round?.speed ?? 1);
      if (close && rested) pairs.push({ a, b, news: knownRumours(a).symmetricDifference(knownRumours(b)).size });
    }));
    pairs.sort((p, q) => q.news - p.news); // pairs with news to share go first
    const used = new Set();
    return pairs.filter(({ a, b }) => {
      if (used.size >= MAX_CHATS_PER_TICK * 2 || used.has(a) || used.has(b)) return false;
      return used.add(a).add(b);
    });
  }

  async function talk(a, b) {
    const startedIn = round;
    const { x, y } = positions[a];
    busy.add(a).add(b);
    lastChat.set(pairKey(a, b), now()); // set before the call so a failing API is not hammered
    try {
      const sent = { [a]: memoriesFor(a), [b]: memoriesFor(b) };
      const reply = await ask(character(a), character(b), sent[a], sent[b]);
      if (round !== startedIn || finished()) return;
      // Moods first, so catching a player's lie can override them with 'annoyed'.
      for (const { who, mood } of reply.mood_change) if (who === a || who === b) setMood(who, mood);
      const knewBefore = { [a]: knownRumours(a), [b]: knownRumours(b) };
      for (const m of reply.new_memories) {
        if (m.who !== a && m.who !== b) continue;
        const other = m.who === a ? b : a;
        const rumour = data.rumours.find((r) => r.id === m.rumour_id);
        if (rumour && !knownRumours(m.who).has(rumour.id)) {
          if (!knewBefore[other].has(rumour.id)) continue; // the AI invented a source
          add('spread', { rumour_id: rumour.id, from_id: other, to_id: m.who, text: m.memory, x, y });
        }
        remember(m.who, rumour, m.memory, character(other).name, clamp(m.believe));
      }
      conversations.push({ id: ++conversationId, between: [a, b], dialogue: reply.dialogue, x, y });
      if (conversations.length > 20) conversations.shift();
    } catch (err) {
      console.error(`Chat ${a}/${b} failed:`, err.message);
    } finally {
      busy.delete(a);
      busy.delete(b);
    }
  }

  return {
    whisper,
    finish(id) {
      if (!round || id !== round.id) return false;
      round.endsAt = now();
      return true;
    },
    hasCharacter: (id) => Boolean(character(id)),
    setPositions(p) {
      positions = p;
      positionsAt = now();
    },
    async tick() {
      if (now() - positionsAt > POSITIONS_FRESH || finished()) return;
      if (round) forward();
      await Promise.all(pickPairs().map(({ a, b }) => talk(a, b)));
    },
    state: () => ({
      round: round && { ...round, finished: finished(), positions },
      characters: data.characters.map(({ id, name, mood }) => ({ id, name, mood })),
      rumours: data.rumours.filter(r => !round || r.id === round.id).map((r) => {
        const convinced = believers(r.id).map(c => c.id);
        const heard = data.characters.filter((c) => latest(c.id, r.id)).length;
        return { ...r, heard, believers: convinced.length, convinced };
      }),
      spread: data.spread.filter(current),
      conversations,
    }),
  };
}

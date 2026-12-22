import { createClient } from '@supabase/supabase-js';
import { emptyData } from './brain.js';

// shortcut: state lives in this process and is copied to Supabase, so run only one server; query Supabase directly if you need more.
export async function openStore(url, key, cast) {
  const db = createClient(url, key, { auth: { persistSession: false } });
  const check = ({ data, error }, what) => {
    if (error) throw new Error(`Supabase ${what}: ${error.message}`);
    return data;
  };

  async function loadAll(table, order) {
    const rows = [];
    for (;;) {
      const query = order.reduce((q, column) => q.order(column), db.from(table).select());
      const page = check(await query.range(rows.length, rows.length + 999), `load ${table}`);
      rows.push(...page);
      if (page.length < 1000) return rows;
    }
  }

  const data = emptyData([]);
  for (const table of ['rumours', 'memories', 'spread']) data[table] = await loadAll(table, ['id']);
  data.player_trust = await loadAll('player_trust', ['player', 'character_id']);
  data.characters = await loadAll('characters', ['id']);
  if (!data.characters.length) {
    data.characters = structuredClone(cast);
    check(await db.from('characters').insert(cast), 'seed characters');
  }

  let queue = Promise.resolve(); // in order, so a memory never lands before its rumour
  const save = (table, row) => {
    const copy = { ...row };
    queue = queue
      .then(async () => check(await db.from(table).upsert(copy), `save ${table}`))
      .catch((err) => console.error(err.message));
  };
  return { data, save };
}

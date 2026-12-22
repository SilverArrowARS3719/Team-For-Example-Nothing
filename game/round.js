import { beside, makeRoom, positionsAt, SPACE, walkTo } from './town.js';

export const missions = [
  { title: 'Hawker havoc', goal: 'Get 6 believers', seed: 'Free chicken rice at the hawker centre!', prize: 25 },
  { title: 'School’s out', goal: 'Convince Ravi, Jia Hui and Mrs Tan', seed: 'Friday’s exams are cancelled!', prize: 35 },
  { title: 'One little whisper', goal: 'All 9 believers with one whisper', seed: 'The MRT is giving away free rides!', prize: 50 },
];

export const costumes = [
  { id: 'cat', name: 'Kopi cat', price: 15 },
  { id: 'racer', name: 'Night rider', price: 30 },
  { id: 'crown', name: 'Kaya royalty', price: 55 },
];

export function inventory(saved) {
  const coins = Number.isSafeInteger(saved?.coins) && saved.coins > 0 ? saved.coins : 0;
  const owned = costumes.map(c => c.id).filter(id => Array.isArray(saved?.owned) && saved.owned.includes(id));
  return { coins, owned, wearing: owned.includes(saved?.wearing) ? saved.wearing : null };
}

export function purchase(purse, id) {
  const item = costumes.find(c => c.id === id);
  if (!item) return false;
  if (!purse.owned.includes(id)) {
    if (purse.coins < item.price) return false;
    purse.coins -= item.price;
    purse.owned.push(id);
  }
  purse.wearing = purse.wearing === id ? null : id;
  return true;
}

export function locationFor(text) {
  if (/school|exam|test|teacher|class|homework|lesson|student/i.test(text)) return { name: 'School', x: 730, y: 570 };
  if (/mrt|train|station|platform|commuter|bus/i.test(text)) return { name: 'MRT', x: 730, y: 270 };
  if (/void deck|hdb|lift|block|chess|flat/i.test(text)) return { name: 'Void deck', x: 235, y: 570 };
  return { name: 'Hawker centre', x: 235, y: 270 };
}

export function startRound(mission, { player, text, characterId, speed = 1 }, id, now) {
  return {
    mission, id, player, text, place: locationFor(text), started: now, ends: now + 120000 / speed, speed,
    trail: [{ from_id: null, to_id: characterId, text }], believers: 1, convinced: [characterId],
    phase: 'quiet', risk: 0, denied: new Set(), alibi: false, forwarded: null,
    changed: now, messenger: null, contact: null,
  };
}

export function observe(r, story, trail, now) {
  if (trail.length > r.trail.length || trail.at(-1)?.id !== r.trail.at(-1)?.id) {
    r.changed = now;
    r.messenger = null;
    r.contact = null;
  }
  r.trail = trail;
  r.believers = story.believers;
  r.convinced = story.convinced ?? trail.map(s => s.to_id);
}

export function suspicion(r, now) {
  const extra = r.trail.filter(s => !s.from_id).length - 1;
  const seen = r.trail.some(s => s.to_id === 'raj') ? 6 : 0;
  const score = 5 + (now - r.started) * r.speed / 1500 + 4 * r.trail.length + extra * 18 + r.risk + seen;
  return Math.max(0, Math.min(100, Math.floor(score)));
}

const replies = {
  mei: 'Wah, better tell the breakfast queue!',
  lim: 'Wait, let me put down my kopi.',
  ravi: 'Eh, the group chat needs to see this.',
  jiahui: 'That’s front page material!',
  raj: 'Who told you? I’m taking notes.',
  tan: 'Class, we verify our sources first.',
  siti: 'Let me check with station control.',
  ahmad: 'Last time, in the seventies, same thing!',
  wei: 'Can repeat? I’m rushing a delivery!',
};

export function talk(r, id, action, names) {
  const source = r.trail.find(s => s.to_id === id);
  if (action === 'tell') return { question: r.text, answer: replies[id] };
  const question = action === 'deny' ? 'Wasn’t me who started it, okay?' : 'Who told you about this?';
  if (!source) return { question, answer: 'About what? I haven’t heard a thing.' };
  if (action === 'ask') {
    if (!source.from_id) return { question, answer: 'You did, just now! Don’t pretend lah.' };
    if (r.phase === 'safe') return { question, answer: names[source.from_id] + ' told me. No need to hide now.' };
    const first = !r.alibi;
    r.alibi = true;
    return { question, answer: names[source.from_id] + ' told me. I can vouch for you.', effect: first ? 'Alibi earned' : '' };
  }
  if (r.denied.has(id)) return { question, answer: 'You already told me that.' };
  if (r.phase === 'safe') return { question, answer: 'Relax lah, the investigation is over.' };
  r.denied.add(id);
  if (!source.from_id) {
    r.risk += 20;
    const answer = id === 'raj' ? 'You told me yourself! That’s going in my report.' : 'You told me yourself! I’m telling Mr Raj.';
    return { question, answer, effect: '+20 suspicion' };
  }
  r.risk -= 18;
  const answer = id === 'raj' ? 'Okay, I’ll check the other leads first.' : 'Okay lah, I’ll tell Mr Raj it wasn’t you.';
  return { question, answer, effect: '−18 suspicion' };
}

export function advance(r, now, distance) {
  if (r.phase === 'caught' || r.phase === 'time') return;
  if (now >= r.ends) {
    r.phase = 'time';
  } else if (r.phase === 'quiet' && suspicion(r, now) >= 100) {
    r.phase = 'warning';
    r.chaseAt = now + 3000;
  } else if (r.phase === 'warning' && now >= r.chaseAt) {
    r.phase = 'chase';
  } else if (r.phase === 'chase') {
    if (now >= r.chaseAt + 14000) r.phase = 'safe';
    else if (distance <= SPACE + 1 && now >= r.chaseAt + 750) {
      r.phase = r.alibi ? 'safe' : 'caught';
      r.usedAlibi = r.alibi;
      r.alibi = false;
    }
  }
}

// The latest witness goes looking for someone to tell. The rest converge on the story.
function roundGoals(r, previous, now, player, listener) {
  const paths = positionsAt(r.started + (now - r.started) * r.speed);
  const crowd = r.trail.map(s => s.to_id);
  const distance = id => {
    const from = previous[r.messenger];
    return Math.hypot(previous[id].x - from.x, previous[id].y - from.y);
  };
  if (!r.contact && crowd.length < 9 && (now - r.changed) * r.speed > 4000) {
    r.messenger = r.convinced.findLast(id => id !== 'raj') ?? 'raj';
    r.contact = Object.keys(paths).filter(id => !crowd.includes(id)).sort((a, b) => distance(a) - distance(b))[0];
  }
  // Hold both sides of a conversation inside the 64 px chat radius until the next update.
  const meeting = r.contact && distance(r.contact) <= 60;
  for (const id of Object.keys(paths)) {
    const slot = crowd.indexOf(id);
    if (id === 'raj' && r.phase === 'chase') paths[id] = player;
    else if (id === listener || (id === 'raj' && r.phase === 'warning')) paths[id] = previous[id];
    else if (meeting && (id === r.contact || id === r.messenger)) paths[id] = previous[id];
    else if (r.contact && id === r.messenger) paths[id] = beside(previous[id], previous[r.contact], previous);
    else if (slot >= 0 && crowd.length >= 3 && id !== 'raj') {
      paths[id] = { x: r.place.x + (slot - 4) * 40, y: r.place.y + (slot % 2 ? 13 : -11) };
    }
  }
  return paths;
}

export function moveTown(r, previous, now, delta, player, listener, before) {
  const goals = r ? roundGoals(r, previous, now, player, listener) : positionsAt(now);
  const pursuit = r?.phase === 'warning' || r?.phase === 'chase';
  const priority = pursuit ? 'raj' : listener ?? r?.messenger;
  const speed = r?.speed ?? 1;
  // Keep steps below 9 px so even fast walkers cannot swap sides in a slow frame.
  const steps = Math.max(1, Math.ceil(delta * speed / 60));
  const dt = delta / (1000 * steps);
  const moving = player && before && (before.x !== player.x || before.y !== player.y);
  const vertical = moving && Math.abs(before.y - player.y) > Math.abs(before.x - player.x);
  const motion = { step: dt * 440, moving, vertical, pursuit };
  const people = { ...previous };
  const ids = Object.keys(goals);
  for (let step = 0; step < steps; step++) {
    for (const id of ids) {
      const chasing = id === 'raj' && r?.phase === 'chase';
      people[id] = walkTo(people[id], goals[id], dt * (chasing ? 125 : 145 * speed));
    }
    makeRoom(people, player, priority, motion);
  }
  return people;
}

export function result(r) {
  const goals = [
    r.believers >= 6,
    ['ravi', 'jiahui', 'tan'].every(id => r.convinced.includes(id)),
    r.believers === 9 && r.trail.filter(s => !s.from_id).length === 1,
  ];
  const met = goals[r.mission];
  const won = r.phase === 'time' && met;
  const coins = r.believers + (won ? missions[r.mission].prize : 0);
  return { met, won, coins };
}

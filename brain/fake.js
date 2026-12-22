const twists = {
  mei: 'The whole block is coming!',
  lim: 'Even the kopi queue is talking about it.',
  ravi: 'Someone made a meme already!',
  raj: 'I want to see proof first.',
  siti: 'Please wait for the announcement.',
  tan: 'Who checked the facts?',
  jiahui: 'Tomorrow’s front page, confirm!',
  ahmad: 'Same thing happened in 1975!',
  wei: 'Hurry, only five minutes left!',
};

const reactions = {
  lim: 'My kopi went cold waiting for the truth.',
  mei: 'Why all looking at me? I only told one person!',
  ravi: 'Haha, my mum just forwarded it back to me!',
  raj: 'Nobody move. Who started this?',
  siti: 'Please keep the platform clear, can?',
  tan: 'Whoever started this owes me a 500-word essay.',
  jiahui: 'Wait, say that again. On the record?',
  ahmad: 'Aiyoh, I left my chess game for this?',
  wei: 'My customer is in this queue somewhere!',
};

// Free offline stand-in with the same answer format (npm run fake).
export async function askFake(a, b, memoriesA, memoriesB) {
  const tell = (from, to, theirs, known) => theirs
    .filter((m) => m.rumour_id && !known.some((k) => k.rumour_id === m.rumour_id))
    .map((m) => {
      const story = m.text.split(' — ')[0].slice(0, 150);
      return { who: to.id, rumour_id: m.rumour_id, memory: story + ' — ' + twists[from.id], believe: 7, from };
    });
  const news = [...tell(a, b, memoriesA, memoriesB), ...tell(b, a, memoriesB, memoriesA)];
  const heard = memoriesA.some(m => m.rumour_id && memoriesB.some(n => n.rumour_id === m.rumour_id));
  return {
    dialogue: news.length
      ? news.map((n) => ({ who: n.from.id, line: `Eh, you heard? ${n.memory}` }))
      : heard ? [a, b].map(c => ({ who: c.id, line: reactions[c.id] }))
      : [{ who: a.id, line: 'Eh, makan already?' }, { who: b.id, line: 'Not yet lah.' }],
    new_memories: news.map(({ from, ...memory }) => memory),
    mood_change: news.map((n) => ({ who: n.who, mood: 'worried' })),
  };
}

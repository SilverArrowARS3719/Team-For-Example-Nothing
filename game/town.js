// Waypoints are [seconds, x, y] at the resident's feet in a 960 × 600 scene.
const circuit = [
  [0, 233, 277], [6, 233, 277], [10, 430, 250], [12, 530, 250], [16, 727, 277], [22, 727, 277],
  [25, 465, 287], [29, 465, 557], [32, 727, 576], [38, 727, 576],
  [42, 530, 585], [44, 430, 585], [48, 233, 576], [54, 233, 576], [57, 495, 557], [61, 495, 287], [64, 233, 277],
];

function walk(seconds, route) {
  const t = seconds % route.at(-1)[0];
  const i = route.findIndex(point => point[0] > t);
  const [start, x, y] = route[i - 1];
  const [end, toX, toY] = route[i];
  const fraction = (t - start) / (end - start);
  return { x: x + (toX - x) * fraction, y: y + (toY - y) * fraction };
}

// Each local makes short trips between the benches and their workplace.
function local(x, y) {
  const bench = x < 480 ? 96 : 864;
  return [[0, x, y], [8, x, y], [10, bench, y + 12], [11, bench, y + 12], [12.8, x, y]];
}

// Five walkers share the 64-second loop. Locals return before the six-second stops.
const routes = {
  lim: [local(180, 266), 0], mei: [circuit, 0], ravi: [circuit, 38.4],
  raj: [local(180, 566), 3.2], siti: [local(780, 266), 9.6], tan: [local(780, 566), 6.4],
  jiahui: [circuit, 12.8], ahmad: [circuit, 51.2], wei: [circuit, 25.6],
};

export function positionsAt(ms) {
  const positions = {};
  for (const [id, [route, offset]] of Object.entries(routes)) {
    positions[id] = walk(ms / 1000 + offset, route);
  }
  return positions;
}

export function newConversations() {
  let last = 0;
  return conversations => {
    const latest = conversations.at(-1)?.id ?? 0;
    if (latest < last) last = 0;
    const fresh = conversations.slice(-3).filter(c => c.id > last);
    last = latest;
    return fresh;
  };
}

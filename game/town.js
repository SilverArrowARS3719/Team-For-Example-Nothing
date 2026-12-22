// Waypoints are [seconds, x, y] at the resident's feet in a 960 × 600 scene.
const circuit = [
  [0, 233, 277], [6, 233, 277], [10, 430, 248], [12, 530, 248], [16, 727, 277], [22, 727, 277],
  [25, 465, 292], [29, 465, 544], [30, 555, 544], [32, 727, 576], [38, 727, 576],
  [42, 530, 585], [44, 430, 585], [48, 233, 576], [54, 233, 576], [56, 405, 544], [57, 495, 544], [61, 495, 292], [64, 233, 277],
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

// The two horizontal paths connect only at the centre of the map.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const crossing = x => clamp(x, 445, 515);
const row = y => y >= 544 ? 2 : y >= 244 && y <= 293 ? 1 : 0;

export function onPath(x, y) {
  const vertical = { x: crossing(x), y: clamp(y, 144, 586) };
  const horizontal = { x: clamp(x, 48, 912), y: y < 424 ? clamp(y, 244, 293) : clamp(y, 544, 586) };
  return distance({ x, y }, vertical) < distance({ x, y }, horizontal) ? vertical : horizontal;
}

export const SPACE = 41; // Foot spacing leaves neighbours inside the 64 px chat range.

// Keep everyone on the path and give the speaker or pursuer first choice of space.
export function makeRoom(people, player, priority) {
  const points = Object.values(people);
  if (player) points.push(player);
  const held = people[priority];
  for (let pass = 0; pass < 20; pass++) {
    let clear = true;
    for (let i = 1; i < points.length; i++) {
      const a = points[i];
      for (let j = 0; j < i; j++) {
        const b = points[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= SPACE - 0.01) continue;
        clear = false;
        // Let both yield if one gets pinned against a kerb.
        let share = 0.5;
        if (pass < 5 && held) {
          if (a === held) share = 0;
          if (b === held) share = 1;
        }
        // On a head-on course, add a sideways step to break the tie.
        const x = (dx === 0 ? 0.5 : dx / d) * (SPACE - d);
        const y = (dy === 0 ? 0.5 : dy / d) * (SPACE - d);
        if (share) Object.assign(a, onPath(a.x + x * share, a.y + y * share));
        if (share < 1) Object.assign(b, onPath(b.x - x * (1 - share), b.y - y * (1 - share)));
      }
    }
    if (clear) break;
  }
}

export function walkTo(feet, goal, step) {
  let { x, y } = goal;
  if (!row(y) || row(y) !== row(feet.y)) {
    if (feet.x !== crossing(feet.x)) {
      x = 480;
      y = feet.y;
    } else x = crossing(x);
  }
  const d = distance(feet, { x, y });
  if (d <= step) return { x, y };
  return { x: feet.x + (x - feet.x) * step / d, y: feet.y + (y - feet.y) * step / d };
}

export function beside(feet, listener, people) {
  // Prefer the nearer side unless another neighbour is already standing there.
  const { x, y } = listener;
  const sides = [onPath(x - 50, y), onPath(x + 50, y)];
  if (x - sides[0].x < 40) return sides[1];
  if (sides[1].x - x < 40) return sides[0];
  const score = spot => {
    const crowded = Object.values(people).some(p => distance(p, spot) < 40);
    return distance(feet, spot) + (crowded ? 120 : 0);
  };
  return score(sides[0]) < score(sides[1]) ? sides[0] : sides[1];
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

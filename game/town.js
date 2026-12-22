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
// Use both edges of the paving to fit two rows of sprites.
const midline = y => y < 424 ? 266 : 562;
const row = y => Math.abs(y - midline(y)) <= 32 ? midline(y) : 0;

export function onPath(x, y) {
  const vertical = { x: crossing(x), y: clamp(y, 144, 594) };
  const centre = midline(y);
  const horizontal = { x: clamp(x, 48, 912), y: clamp(y, centre - 32, centre + 32) };
  return distance({ x, y }, vertical) < distance({ x, y }, horizontal) ? vertical : horizontal;
}

export const SPACE = 41; // Foot spacing leaves neighbours inside the 64 px chat range.

// Take opposite sides of the pavement as the player approaches.
function passPlayer(player, other, { step, vertical, moving }) {
  const centre = row(player.y);
  // Someone standing beside the junction must leave through traffic alone.
  const entering = other.x === crossing(other.x) && player.x !== crossing(player.x);
  if (!moving && (centre !== row(other.y) || entering)) return;
  if (!centre || (vertical && player.x === crossing(player.x))) {
    if (other.x !== crossing(other.x)) return;
    const away = moving ? Math.sign(other.x - player.x) || 1 : (player.x < 480 ? 1 : -1);
    const space = Math.min(43, 105 - Math.abs(player.y - other.y));
    const shift = clamp(space - away * (other.x - player.x), 0, step * 2);
    other.x = crossing(other.x + away * shift);
    return;
  }
  const gap = Math.min(31, 66 - Math.abs(player.x - other.x));
  if (centre !== row(other.y)) {
    // Let someone waiting just outside the junction back up along the centre path.
    const dy = other.y - player.y;
    other.y += Math.sign(dy) * clamp(2 * gap - Math.abs(dy), 0, step * 2);
    return;
  }
  const side = player.y >= centre ? 1 : -1;
  player.y += side * clamp(gap - side * (player.y - centre), 0, step);
  other.y -= side * clamp(gap + side * (other.y - centre), 0, step * 2);
}

// Keep everyone on the path and give the speaker or pursuer first choice of space.
export function makeRoom(people, player, priority, motion = {}) {
  const points = Object.values(people);
  const held = people[priority];
  const guard = motion.pursuit && people.raj;
  if (player) points.push(player);
  for (let pass = 0; pass < 20; pass++) {
    let clear = true;
    for (let i = 1; i < points.length; i++) {
      const a = points[i];
      for (let j = 0; j < i; j++) {
        const b = points[j];
        const passing = a === player && b !== guard;
        if (passing && pass === 0 && motion.step) {
          const px = b.x, py = b.y;
          passPlayer(a, b, motion);
          if (px !== b.x || py !== b.y) clear = false;
        }
        // Player and neighbour need 42 px side by side and 63 px head to toe.
        // Raj still tags the player's feet during a chase.
        const gap = passing ? 42 : SPACE;
        const dx = a.x - b.x;
        let dy = a.y - b.y;
        if (passing) dy -= clamp(dy, -21, 21);
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= gap - 0.01) continue;
        clear = false;
        // On a straight street neighbours yield first. At the junction both can sidestep.
        let share = 0.5;
        if (passing && Math.abs(a.x - 480) > 80) share = pass < 5 ? 0 : 0.1;
        else if (pass < 5) {
          if (a === held || (passing && motion.moving)) share = 0;
          else if (b === held) share = 1;
        }
        // On a head-on course, add a sideways step to break the tie.
        const x = (dx === 0 ? 0.5 : dx / d) * (gap - d);
        const y = (dy === 0 ? 0.5 : dy / d) * (gap - d);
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
    } else x = row(y) ? feet.x : crossing(x);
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
    const crowded = Object.values(people).some(p => p !== feet && distance(p, spot) < 40);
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

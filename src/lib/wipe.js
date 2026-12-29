// The changes from one Wrapped slide to the next, a different move each time. The story on the page and the video both
// ask look() where the two slides are at a moment, so they're the same in both.
export const COLS = 9, ROWS = 16, WIPE = 1.35; // seconds
const GROW = .48, COVERED = WIPE * .7;

const ease = (x) => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), part = (k, from, to) => Math.min(1, Math.max(0, (k - from) / (to - from)));

// Each gets how far along it is, already eased, and the raw 0 to 1. It says how both slides look: x and y in slide widths
// and heights, `turn` in degrees, `size`, `dim` (0 to 1), `round` for card corners, and what's visible of it: `circle` (0 to 1,
// the whole slide) or `shape` (a polygon, 0 to 1 each way). `top` is the one in front. `d` is -1 when going back.
const MOVES = {
  // The next card slides in over this one, like the two in the logo.
  card: (t, raw, d) => ({ top: "new", new: { x: d * 1.25 * (1 - t), y: .06 * (1 - t), turn: d * 14 * (1 - t), round: 1 - t }, old: { x: -d * .12 * t, size: 1 - .1 * t, turn: -d * 4 * t, dim: .6 * t, round: t } }),
  circle: (t) => ({ top: "new", new: { circle: t }, old: { size: 1 + .06 * t, dim: .35 * t } }),
  // Slanted stripes that widen until they meet. One outline goes through all of them, along the top edge.
  stripes: (t, raw, d) => {
    const n = 6, points = [];
    for (let i = 0; i < n + 2; i++) { const w = Math.min(1, Math.max(0, raw * 1.7 - (d > 0 ? i : n + 1 - i) * .1)) ** 2 * (1.02 / n), x = (i - 2) / n; points.push([x + .33, 0], [x, 1], [x + w, 1], [x + w + .33, 0]); }
    return { top: "new", new: { shape: points }, old: {} };
  },
  // The old slide opens down the middle.
  doors: (t) => ({ top: "new", new: { size: .9 + .1 * t, dim: .35 * (1 - t), shape: [[.5 - .5 * t, 0], [.5 + .5 * t, 0], [.5 + .5 * t, 1], [.5 - .5 * t, 1]] }, old: {} }),
  squares: () => null, // drawn on its own, see squareAt
  push: (t, raw, d) => ({ top: "new", new: { y: d * (1 - t) }, old: { y: -d * t } }),
  // This card is flicked away, and the next was under it.
  flick: (t, raw, d) => ({ top: "old", old: { x: -d * 1.3 * t, y: -.1 * t, turn: -d * 18 * t, round: Math.min(1, t * 6) }, new: { size: .88 + .12 * t, dim: .55 * (1 - t), round: 1 - t } }),
};
const NAMES = Object.keys(MOVES);
/** The move that brings in slide number `i`. */
export const moveTo = (i) => NAMES[(((i - 1) % NAMES.length) + NAMES.length) % NAMES.length];
/** When what's on the new slide can start to move, so it isn't missed. */
export const waitFor = (i) => ({ card: .75, circle: .65, stripes: .8, push: .7, squares: COVERED, doors: .6, flick: .6 })[moveTo(i)];
export const look = (i, k, d = 1) => { const raw = part(k, 0, WIPE); return MOVES[moveTo(i)](ease(raw), raw, d); };

/** For the squares: how much of its place the one at x, y fills after `k` seconds, 0 to 1, from the bottom left corner. */
export const squareAt = (x, y, k) => { const from = ((x + (ROWS - 1 - y)) / (COLS + ROWS - 2)) * (COVERED - GROW); return 1 - (1 - part(k, from, from + GROW)) ** 2; };
/** For the squares: how far the new slide has come up over its own color. */
export const shownAt = (k) => part(k, COVERED, WIPE);

// The change from one Wrapped slide to the next: squares in the new slide's color grow over the old one, like the
// activity calendar filling up, in a different order each time. Used by the story on the page and by the video.
export const COLS = 9, ROWS = 16, WIPE = 1.35, GROW = .48; // seconds
/** When the squares cover everything and the new slide starts to show. */
export const COVERED = WIPE * .7;

/** Always the same "random" number from 0 to 1 for a square. */
const speck = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const MX = (COLS - 1) / 2, MY = (ROWS - 1) / 2;
// Each gives the order the squares grow in, from 0 (first) to 1 (last).
const ORDERS = [
  (x, y) => (x + (ROWS - 1 - y)) / (COLS + ROWS - 2),                       // from the bottom left corner
  (x, y) => Math.hypot(x - MX, y - MY) / Math.hypot(MX, MY),                // from the middle outward
  (x, y) => (y / (ROWS - 1)) * .65 + speck(x, 1) * .35,                     // falling, each column at its own pace
  (x, y) => speck(x + 3, y + 5),                                            // here and there
  (x, y) => 1 - (Math.abs(x - MX) / MX) * .75 - (Math.abs(y - MY) / MY) * .25, // from the sides inward
];
/** How much of its place the square at x, y fills `k` seconds into the change to slide number `i`: 0 to 1. */
export function wipeAt(i, x, y, k) {
  const start = ORDERS[(((i - 1) % ORDERS.length) + ORDERS.length) % ORDERS.length](x, y) * (COVERED - GROW), e = Math.min(1, Math.max(0, (k - start) / GROW));
  return 1 - (1 - e) ** 2;
}

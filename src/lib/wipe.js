// The change from one Wrapped slide to the next: squares in the new slide's color grow over the old one, corner to corner,
// like the activity calendar filling up. Used by the story on the page and by the video.
export const COLS = 9, ROWS = 16, WIPE = .95, GROW = .34; // seconds

/** When the square at x, y starts to grow. */
export const wipeStart = (x, y) => ((x + (ROWS - 1 - y)) / (COLS + ROWS - 2)) * (WIPE * .7 - GROW);
/** How much of its place it fills after `k` seconds, from 0 to 1. */
export const wipeAt = (x, y, k) => { const e = Math.min(1, Math.max(0, (k - wipeStart(x, y)) / GROW)); return 1 - (1 - e) ** 2; };

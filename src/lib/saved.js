// The followers and following lists from each export, kept in localStorage so the next export can be compared.
import { sameLists } from "./export-lib.js";

const KEY = "igfstats.exports.v1";
const MAX_SAVED = 24;
export const savedDate = (s) => new Date(s.exportedAt || s.addedAt);

export function loadSaved() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; }
  catch { return []; }
}

/** Writes the list, dropping the oldest exports until it fits. Returns {saved, stored: false if nothing fits}. */
export function storeSaved(saved) {
  if (!saved.length) { try { localStorage.removeItem(KEY); } catch { /* storage is blocked, so nothing was saved */ } return { saved, stored: true }; }
  for (let list = saved; ; list = list.slice(1)) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return { saved: list, stored: true }; }
    catch { if (list.length <= 1) return { saved, stored: false }; }
  }
}

/** An export's lists as they're saved. */
export const snapshotOf = (connections, exportedAt) => ({
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  exportedAt: exportedAt ? exportedAt.toISOString() : null, addedAt: new Date().toISOString(), ...connections,
});

/** Adds an export's lists. Returns {saved, id, stored}; the same lists twice are kept once. */
export function addSaved(saved, connections, exportedAt) {
  const snap = snapshotOf(connections, exportedAt);
  const same = saved.find((s) => sameLists(s, snap));
  if (same) return { saved, id: same.id, stored: true };
  const next = [...saved, snap].sort((a, b) => savedDate(a) - savedDate(b)).slice(-MAX_SAVED);
  return { ...storeSaved(next), id: snap.id };
}

// Searching, sorting and filtering, shared by every list on the export page.
import { accountOf, headline, kindOf, loadDataset, loadThread, messageRecord, monthOf } from "./archive.js";

/** Lowercase, without accents or fancy letters, so "zoe" finds "Zoë", "𝓩𝓸𝓮" and "ᴢᴏᴇ". */
const SMALL = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ", PLAIN = "abcdefghijklmnoprstuvwyz";
export const fold = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[ᴀ-ᴢɢɪɴʀʏʙʜʟꜰꜱ]/g, (c) => PLAIN[SMALL.indexOf(c)] ?? c).toLowerCase();

/** What was typed, as parts that must all be found. "Quoted words" stay together. */
export const terms = (query) => [...fold(query).matchAll(/"([^"]+)"|[^\s"]+/g)].map((m) => (m[1] ?? m[0]).trim()).filter(Boolean);
export const hits = (text, parts) => parts.every((p) => text.includes(p));

/** Text a record or message is searched by, worked out the first time it's needed. */
const texts = new WeakMap();
const cached = (x, make) => { let t = texts.get(x); if (t === undefined) texts.set(x, t = fold(make())); return t; };
export const recordText = (r) => cached(r, () => [r.title, r.group, ...r.fields.flatMap((f) => [f.of, f.label, f.value]), ...r.media.map((m) => m.title)].join("\n"));
export const messageText = (m) => cached(m, () => [m.text, m.from, m.share?.text, m.share?.owner, m.share?.href].filter(Boolean).join("\n"));

/** Splits text into [part, isMatch] pieces for highlighting. */
export function highlight(text, parts) {
  if (!parts.length || !text) return [[text, false]];
  // Folding can change lengths, so matches are found on a copy where each character keeps its place.
  const plain = [...text].map((c) => { const f = fold(c); return f.length === c.length ? f : f.padEnd(c.length, "\0").slice(0, c.length); }).join("");
  const marks = [];
  for (const p of parts) for (let i = plain.indexOf(p); i >= 0; i = plain.indexOf(p, i + p.length)) marks.push([i, i + p.length]);
  marks.sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0;
  for (const [a, b] of marks) {
    if (b <= at) continue;
    if (a > at) out.push([text.slice(at, a), false]);
    out.push([text.slice(Math.max(a, at), b), true]);
    at = b;
  }
  if (at < text.length) out.push([text.slice(at), false]);
  return out;
}

const yearOf = (r) => (r.when ? new Date(r.when * 1000).getFullYear() : null);
export const typeOf = (r) => (!r.media.length ? "text" : r.media.some((m) => kindOf(m.uri) === "video") ? "video" : r.media.some((m) => kindOf(m.uri) === "image") ? "image" : "other");

/** What a list can be narrowed by: {years, types, accounts: [[name, count], ...] with the most frequent first}. */
export function facets(records) {
  const years = new Set(), types = new Map(), accounts = new Map();
  for (const r of records) {
    const y = yearOf(r), t = typeOf(r), a = accountOf(r);
    if (y) years.add(y);
    types.set(t, (types.get(t) || 0) + 1);
    if (a) accounts.set(a, (accounts.get(a) || 0) + 1);
  }
  return { years: [...years].sort((a, b) => b - a), types, accounts: [...accounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
}

/** Months of one year that have something, as year * 12 + month. */
export const monthsIn = (records, year) => [...new Set(records.filter((r) => yearOf(r) === year).map((r) => monthOf(r.when)))].sort((a, b) => b - a);

const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare;
/** `records` arrive newest first. */
export function narrow(records, { query = "", year, month, type, account, sort = "new" }) {
  const parts = terms(query);
  const list = records.filter((r) => (!year || yearOf(r) === year) && (!month || (r.when && monthOf(r.when) === month)) && (!type || typeOf(r) === type)
    && (!account || accountOf(r) === account) && (!parts.length || hits(recordText(r), parts)));
  if (sort === "old") return [...list.filter((r) => r.when).reverse(), ...list.filter((r) => !r.when)];
  if (sort === "name") return list.map((r) => [headline(r).text, r]).sort((a, b) => byName(a[0], b[0])).map((x) => x[1]);
  if (sort === "account") {
    const n = new Map();
    for (const r of list) { const a = accountOf(r); if (a) n.set(a, (n.get(a) || 0) + 1); }
    return list.map((r) => [accountOf(r) || "", r]).sort((a, b) => (n.get(b[0]) || 0) - (n.get(a[0]) || 0) || byName(a[0], b[0])).map((x) => x[1]);
  }
  return list;
}

/**
 * Looks through every list and conversation. Calls onFound([{ds} or {thread}, record, when}, ...]) as it goes and
 * onProgress(done, total). Files are read one after another, so memory stays flat. Stops once stopped() is true.
 */
export async function searchAll(archive, query, { onFound, onProgress = () => {}, stopped = () => false }) {
  const parts = terms(query), jobs = [...archive.datasets.filter((d) => d.count).map((ds) => ({ ds })), ...archive.threads.map((thread) => ({ thread }))];
  if (!parts.length) return;
  for (const [i, { ds, thread }] of jobs.entries()) {
    if (stopped()) return;
    onProgress(i, jobs.length);
    try {
      const found = ds ? (await loadDataset(archive, ds)).filter((r) => hits(recordText(r), parts)).map((record) => ({ ds, record, when: record.when }))
        : (await loadThread(archive, thread)).filter((m) => hits(messageText(m), parts)).map((m) => ({ thread, record: messageRecord(m), when: m.when, from: m.from }));
      if (stopped()) return;
      if (found.length) onFound(found);
    } catch { /* unreadable files are listed under All files */ }
    if (i % 8 === 7) await new Promise((r) => setTimeout(r));
  }
  onProgress(jobs.length, jobs.length);
}

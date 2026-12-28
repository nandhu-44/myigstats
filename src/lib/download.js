// Saving things from an export: single files, ZIPs of media, and lists as CSV or JSON.
import { findMedia } from "./archive.js";
import { makeZip } from "./zip.js";

export function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  // The browser needs the address until it has finished writing, which can take a while for a large ZIP.
  setTimeout(() => URL.revokeObjectURL(a.href), 10 * 60e3);
}

export const fileName = (path) => path.slice(path.lastIndexOf("/") + 1);
export const slug = (s) => s.normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60) || "export";
export const saveEntry = async (entry) => save(await entry.blob(), fileName(entry.path));
export const saveZip = async (entries, name) => save(await makeZip(entries), `${slug(name)}.zip`);

/** The files that records point to and this download includes, each once. */
export function mediaEntries(archive, records) {
  const out = new Set();
  for (const r of records) for (const m of r.media) { const e = findMedia(archive, m.uri); if (e) out.add(e); }
  return [...out];
}

/** One CSV cell. A leading = + - or @ is defused, since spreadsheets run those as formulas. */
export function cell(v) {
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (rows) => rows.map((r) => r.map(cell).join(",")).join("\r\n");
const iso = (sec) => (sec ? new Date(sec * 1000).toISOString() : "");

/** Records as a table: the title, date and link, then a column per field label. */
export function recordsCsv(records) {
  const labels = [...new Set(records.flatMap((r) => r.fields.map((f) => f.label || "Value")))];
  return toCsv([["Title", "Date (UTC)", "Link", "Media files", ...labels], ...records.map((r) => [
    r.title, iso(r.when), r.href, r.media.map((m) => m.uri).join(" "),
    ...labels.map((l) => r.fields.filter((f) => (f.label || "Value") === l).map((f) => f.value || iso(f.when)).join("; ")),
  ])]);
}

export const saveCsv = (csv, name) => save(new Blob(["\ufeff", csv], { type: "text/csv" }), `${slug(name)}.csv`);
export const saveJson = (records, name) => save(new Blob([JSON.stringify(records.map(({ raw, ...r }) => ({ ...r, date: iso(r.when) || null })), null, 2)], { type: "application/json" }), `${slug(name)}.json`);
export const saveText = (text, name) => save(new Blob([text], { type: "text/plain" }), `${slug(name)}.txt`);

/** A conversation as plain text, one message per line. */
export const threadText = (messages) => messages.map((m) => {
  const d = m.when ? new Date(m.when * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" }) : "No date";
  const parts = [m.text, m.share?.href, ...m.media.map((x) => `[${fileName(x.uri)}]`)].filter(Boolean);
  return `[${d}] ${m.from}: ${parts.join(" ") || (m.unsent ? "(unsent)" : "(empty)")}`;
}).join("\n");

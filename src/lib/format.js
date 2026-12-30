// Number, date and size formatting shared by the pages.
const nf = new Intl.NumberFormat("en-US");
export const fmt = (n) => (n == null ? "–" : nf.format(n));
export const signed = (n) => (n == null ? "–" : n > 0 ? `+${nf.format(n)}` : n < 0 ? `−${nf.format(Math.abs(n))}` : "0");
export const tone = (n) => (n == null || n === 0 ? "flat" : n > 0 ? "up" : "down");
export const compact = (n) => (Math.abs(n) >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : nf.format(n));
/** A name with "fancy" letters (𝓐, 🄰, Ａ, 🅰) as ordinary ones, since many devices can only draw those as boxes. */
export const plain = (s) => String(s).replace(/[\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}]/gu, (c) => String.fromCharCode(65 + ((c.codePointAt(0) - 0x1f150) % 32))).normalize("NFKC");
export const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

export function bytes(n) {
  if (n < 1000) return `${n} B`;
  const units = ["kB", "MB", "GB", "TB"];
  let i = -1;
  do { n /= 1000; i++; } while (n >= 1000 && i < units.length - 1);
  return `${n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0)} ${units[i]}`;
}

/** A stored day ("2026-12-04"), which is a UTC date. */
export const dayLabel = (d, opts = { month: "short", day: "numeric" }) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

// Dates inside an export are moments, shown in the viewer's own time zone.
const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });
const time = new Intl.DateTimeFormat("en-US", { timeStyle: "short" });
const longDay = new Intl.DateTimeFormat("en-US", { dateStyle: "full" });
const month = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });
const full = new Intl.DateTimeFormat("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short" });
const at = (f) => (sec) => (sec ? f.format(new Date(sec * 1000)) : "");
export const fmtDate = at(date), fmtDateTime = at(dateTime), fmtTime = at(time), fmtDay = at(longDay), fmtFull = at(full);
/** Months are counted as year * 12 + month. */
export const fmtMonth = (m) => month.format(new Date(Math.floor(m / 12), m % 12, 1));
/** A day counted from 1970 (see dayOf in archive.js). */
export const fmtDayNumber = (d) => new Date(d * 86400e3).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
/** "3 years ago". */
export function ago(sec, now = Date.now() / 1000) {
  const d = sec - now;
  for (const [unit, size] of [["year", 31557600], ["month", 2629800], ["day", 86400], ["hour", 3600], ["minute", 60]]) if (Math.abs(d) >= size) return relative.format(Math.trunc(d / size), unit);
  return "just now";
}

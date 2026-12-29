// Who the people in a followers list are, from Wikidata: well-known people and organizations by Instagram username,
// which of them are verified, and the last follower count recorded. Asked only when the visitor presses the button.
// An account is {wiki, wikiAt}. `wiki` is null when Wikidata has nothing.
const KEY = "igfstats.accounts.v1", MAX_AGE = 30 * 86400e3, VERIFIED = "Q28378282";
const NAME = /^[a-z0-9._]{1,30}$/;
const WIKI_BATCH = 250;

const fresh = (at) => at && Date.now() - at < MAX_AGE;
export const hasWiki = (i) => Boolean(i && fresh(i.wikiAt));

export function loadAccounts() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
/** Keeps the answers for next time. If they don't fit, they still work until the page closes. */
export function storeAccounts(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* storage is full or blocked */ } }
export function clearAccounts() {
  try { localStorage.removeItem(KEY); } catch { /* storage is blocked, so nothing was saved */ }
  dispatchEvent(new Event("igfstats:accounts-cleared"));
}

export const wikiQuery = (names) => `SELECT ?u ?item ?itemLabel ?itemDescription ?links ?human ?mark ?article ?n ?when WHERE {
  VALUES ?u { ${names.map((u) => `"${u}"`).join(" ")} }
  ?item p:P2003 ?s . ?s ps:P2003 ?u ; wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank)
  FILTER NOT EXISTS { ?s pq:P582 ?ended }
  ?item wikibase:sitelinks ?links .
  BIND(EXISTS { ?item wdt:P31 wd:Q5 } AS ?human)
  OPTIONAL { ?s pq:P1552 ?mark }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
  OPTIONAL { ?item p:P8687 ?c . ?c ps:P8687 ?n ; pq:P2003 ?u . OPTIONAL { ?c pq:P585 ?when } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" . }
}`;

/** Wikidata's rows to {username: {name, about, links, human, verified, url, followers, asOf}}. */
export function readWiki(rows) {
  const out = {};
  for (const r of rows) {
    const v = (k) => r[k]?.value, u = v("u"), id = v("item")?.split("/").pop(), links = Number(v("links")) || 0;
    if (!u || !/^Q\d+$/.test(id)) continue;
    const article = /^https:\/\//i.test(v("article") || "") ? v("article") : null; // it becomes a link, so nothing but https
    let e = out[u];
    // Two entries can name one account (a person and their company). The better-known one wins.
    if (e && e.id !== id) { if (e.links >= links) continue; e = null; }
    e ??= out[u] = { id, name: v("itemLabel") === id ? `@${u}` : v("itemLabel") || `@${u}`, about: v("itemDescription") || "", links, human: v("human") === "true", verified: false, url: article || `https://www.wikidata.org/wiki/${id}` };
    if (v("mark")?.endsWith(`/${VERIFIED}`)) e.verified = true;
    const n = Number(v("n")), when = v("when")?.slice(0, 10) || "";
    if (n > 0 && (!e.followers || when > (e.asOf || ""))) { e.followers = n; e.asOf = when; }
  }
  return out;
}

async function askWiki(names) {
  const res = await fetch("https://query.wikidata.org/sparql", {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer", headers: { accept: "application/sparql-results+json" },
    body: new URLSearchParams({ query: wikiQuery(names) }), signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return readWiki((await res.json()).results.bindings);
}

const batches = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * Looks up `names`, skipping what's already known. Calls onFound({username: account}) as answers arrive and
 * onStep(text). Returns what went wrong, or "". Stops early once stopped() is true.
 */
export async function lookUp(names, { known, onFound, onStep, stopped }) {
  const list = names.filter((u) => NAME.test(u) && !hasWiki(known[u]));
  let done = 0;
  for (const b of batches(list, WIKI_BATCH)) {
    if (stopped()) return "";
    onStep(`Checked ${done} of ${list.length}`);
    try {
      const found = await askWiki(b), at = Date.now();
      onFound(Object.fromEntries(b.map((u) => [u, { wiki: found[u] || null, wikiAt: at }])));
    } catch { return "Wikidata didn't answer, so some well-known people may be missing. Try again in a minute."; }
    done += b.length;
  }
  return "";
}

/** The last follower count recorded on Wikidata, if any. */
export const audience = (i) => i?.wiki?.followers ?? null;

const CELEBRITY = 25; // Wikipedia languages
/** How well known an account is: {label, why}, or null if nothing says so. */
export function fame(i) {
  const w = i?.wiki, n = audience(i);
  if (!w) return null;
  const why = w.links ? `On ${w.links} Wikipedia ${w.links === 1 ? "or sister site" : "and sister sites"}` : "Listed on Wikidata";
  return { label: w.human ? (w.links >= CELEBRITY || n >= 5e6 ? "Celebrity" : "Public figure") : "Well-known name", why };
}

const DATES = [["date", "Newest first"], ["old", "Oldest first"], ["name", "A to Z"]];
export const sortsFor = (looked) => (looked ? [...DATES, ["fame", "Best known"], ["followers", "Most followers"]] : DATES);
/** `rows` are [username, seconds], newest first. People without a number go last. */
export function sortPeople(rows, known, by) {
  if (by === "date") return rows;
  if (by === "old") return [...rows].reverse();
  if (by === "name") return [...rows].sort((a, b) => a[0].localeCompare(b[0]));
  const big = ([u]) => audience(known[u]) ?? -1, links = ([u]) => known[u]?.wiki?.links ?? -1;
  return [...rows].sort((a, b) => (by === "fame" ? links(b) - links(a) : 0) || big(b) - big(a));
}

const FILTERS = [
  ["known", "Well known", (i) => Boolean(i?.wiki)], ["verified", "Verified", (i) => Boolean(i?.wiki?.verified)],
  ["rest", "Not well known", (i) => hasWiki(i) && !i.wiki],
];
/** Ways to narrow a list of people, leaving out the ones that would show nobody: [{id, label, test, count}]. */
export const personFilters = (rows, known) => [{ id: "all", label: "Everyone", test: () => true, count: rows.length },
  ...FILTERS.map(([id, label, test]) => ({ id, label, test, count: rows.reduce((n, [u]) => n + test(known[u]), 0) })).filter((f) => f.count)];

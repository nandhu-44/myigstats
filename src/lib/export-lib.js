// Followers and following from Instagram's "Export your information" download: reading the lists and
// comparing them. Pure functions only. archive.js reads the rest of the export; export.js does the page.
//
// Followers and following live in
//   connections/followers_and_following/followers_1.json, followers_2.json, ...   (newer exports)
//   followers_and_following/followers.json                                         (older exports)
//   .../following.json
// Each entry looks like {title, string_list_data: [{href, value, timestamp}]}. Which field holds the
// username has changed over time, so all three are tried.

const USERNAME = /^[A-Za-z0-9._]{1,30}$/;

/** A plain Instagram username, or null. Lowercased, since usernames are case-insensitive. */
export function cleanUsername(s) {
  const u = String(s || "").trim().replace(/^@/, "").toLowerCase();
  return USERNAME.test(u) ? u : null;
}

/** The username in an instagram.com profile link, including the newer /_u/name form. */
export function usernameFromHref(href) {
  try {
    const u = new URL(href);
    if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return null;
    const parts = u.pathname.split("/").filter(Boolean);
    const name = parts[0] === "_u" ? parts[1] : parts[0];
    return cleanUsername(name);
  } catch {
    return null;
  }
}

/** Reads entries from one followers or following file. Returns [[username, timestampSeconds|null], ...]. */
export function parseConnections(json) {
  let rows = [];
  if (Array.isArray(json)) rows = json;
  else if (json && typeof json === "object") {
    const key = Object.keys(json).find((k) => /^relationships_(followers|following)$/.test(k));
    if (key && Array.isArray(json[key])) rows = json[key];
  }
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const sd = Array.isArray(r.string_list_data) ? r.string_list_data[0] || {} : {};
    const name = cleanUsername(sd.value) || cleanUsername(r.title) || usernameFromHref(sd.href);
    if (!name) continue;
    const ts = Number(sd.timestamp);
    out.push([name, Number.isFinite(ts) && ts > 0 ? ts : null]);
  }
  return out;
}

const base = (path) => String(path).split("/").pop().toLowerCase();
export const isFollowersFile = (path) => /^followers(_\d+)?\.json$/.test(base(path));
export const isFollowingFile = (path) => base(path) === "following.json";

// --------------------------------------------------------------------------------------- analysis

const byNewest = (a, b) => (b[1] ?? 0) - (a[1] ?? 0) || a[0].localeCompare(b[0]);

/**
 * Who follows whom in one export. Each list is [[username, timestamp|null]] sorted newest first:
 *   notFollowingBack  you follow them, they don't follow you (timestamp: when you followed)
 *   fans              they follow you, you don't follow them (timestamp: when they followed)
 */
export function analyze(snap) {
  const fol = new Map(snap.followers), ing = new Map(snap.following);
  const notFollowingBack = snap.following.filter(([u]) => !fol.has(u)).sort(byNewest);
  const fans = snap.followers.filter(([u]) => !ing.has(u)).sort(byNewest);
  const mutual = snap.followers.filter(([u]) => ing.has(u)).length;
  return {
    followers: snap.followers.length, following: snap.following.length, mutual,
    notFollowingBack, fans,
  };
}

/**
 * What changed between two exports, oldest first: {gained, lost, startedFollowing, stoppedFollowing},
 * each a sorted list of usernames. "lost" also includes accounts that were deactivated, deleted or
 * that blocked you, since the export can't tell those apart from an unfollow.
 */
export function compare(older, newer) {
  const names = (list) => new Set(list.map(([u]) => u));
  const diff = (a, b) => [...a].filter((u) => !b.has(u)).sort();
  const of = names(older.followers), nf = names(newer.followers);
  const oi = names(older.following), ni = names(newer.following);
  return {
    gained: diff(nf, of), lost: diff(of, nf),
    startedFollowing: diff(ni, oi), stoppedFollowing: diff(oi, ni),
  };
}

/** Same people in both lists, so the same export uploaded twice. */
export function sameLists(a, b) {
  const key = (s) => [s.followers, s.following].map((l) => l.map(([u]) => u).sort().join(",")).join("|");
  return key(a) === key(b);
}

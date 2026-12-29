// Reads a whole Instagram export: indexes the files, then works out what's in each one. Runs in the
// browser (and in Node for the tests), and nothing is uploaded.
//
// Meta changes the export's layout often, so nothing here depends on knowing every file. Any JSON file
// becomes a "dataset" of records with a title, a date, a link, labelled fields and media. Known names only
// decide which section it goes in. Messages are the exception and are grouped into conversations.
//
// Scanning keeps counts and dates, not contents. Contents are read again when someone opens them, so an
// export of several gigabytes doesn't have to fit in memory.
import { cleanUsername, isFollowersFile, isFollowingFile, parseConnections } from "./export-lib.js";
import { isZip, listZip, looseRaw, safePath, zipEntryBlob, zipEntryRaw } from "./zip.js";

const TYPES = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", avif: "image/avif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm",
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg",
  json: "application/json", txt: "text/plain", srt: "text/plain",
};
const ext = (path) => (/\.([a-z0-9]+)$/i.exec(path)?.[1] || "").toLowerCase();
export const mimeOf = (path) => TYPES[ext(path)] || "application/octet-stream";
export const kindOf = (path) => /^(image|video|audio)\//.exec(mimeOf(path))?.[1] || "file";
const base = (path) => path.slice(path.lastIndexOf("/") + 1);

// --------------------------------------------------------------------------------------- the index

const TOP = /^(your_instagram_activity|connections|personal_information|ads_information|logged_information|media|messages|content|preferences|security_and_login_information|apps_and_websites_off_of_instagram|followers_and_following|likes|comments|saved|story_sticker_interactions|login_and_account_creation|information_about_you|your_topics|recent_searches|threads)$/;

/** Drops any wrapper folder ("instagram-me-2026-12-04/"), so paths match the ones written inside the JSON. Also makes the path safe (see zip.js). */
export function normalizePath(path) {
  const parts = safePath(path).split("/");
  const i = parts.slice(0, -1).findIndex((p) => TOP.test(p));
  return (i > 0 ? parts.slice(i) : parts).join("/");
}

/** Indexes the chosen files: ZIPs (an export can come in several parts), loose files, or an unzipped folder. */
export async function openArchive(files) {
  const entries = new Map();
  const add = (e) => {
    if (!e.path || /(^|\/)(__MACOSX|\.DS_Store)/.test(e.path)) return;
    const old = entries.get(e.path);
    if (!old || (e.modified && old.modified && e.modified > old.modified)) entries.set(e.path, e);
  };
  for (const file of files) {
    const name = file.path || file.webkitRelativePath || file.name;
    if (/\.zip$/i.test(name) || (!ext(name) && await isZip(file))) {
      for (const f of await listZip(file)) {
        if (f.name.endsWith("/")) continue;
        const path = normalizePath(f.name);
        add({ path, size: f.size, modified: f.modified, blob: () => zipEntryBlob(file, f, mimeOf(path)), raw: () => zipEntryRaw(file, f) });
      }
    } else {
      const path = normalizePath(name);
      add({ path, size: file.size, modified: file.lastModified ? new Date(file.lastModified) : null,
        blob: async () => file.slice(0, file.size, mimeOf(path)), raw: () => looseRaw(file) });
    }
  }
  const paths = [...entries.keys()];
  if (!paths.some((p) => ext(p) === "json")) {
    throw new Error(paths.some((p) => ext(p) === "html")
      ? "This export is in HTML format. Request a new one and choose JSON as the format."
      : "There's no Instagram data in this file. If your export came in several ZIPs, choose all of them together.");
  }
  return entries;
}

async function readJson(entry) {
  const text = await (await entry.blob()).text();
  try { return JSON.parse(text); }
  catch { throw new Error(`${base(entry.path)} isn't valid JSON.`); }
}

// ----------------------------------------------------------------------------------------- records

const BYTES = /[\xc2-\xdf][\x80-\xbf]|[\xe0-\xef][\x80-\xbf]{2}|[\xf0-\xf4][\x80-\xbf]{3}/g;
const MASK = [0, 0, 0x1f, 0x0f, 0x07];
const CUT = /(?:[\xe0-\xef][\x80-\xbf]|[\xf0-\xf4][\x80-\xbf]{1,2})$/;
/**
 * Meta writes UTF-8 bytes as if each were a character, so "é" arrives as "Ã©". This puts the text back, one character
 * at a time, so text that's only partly broken is repaired too. A last character Meta cut in half is dropped.
 */
export function fixText(s) {
  if (!/[\x80-\xbf]/.test(s)) return s;
  return s.replace(BYTES, (b) => {
    let code = b.charCodeAt(0) & MASK[b.length];
    for (let i = 1; i < b.length; i++) code = (code << 6) | (b.charCodeAt(i) & 0x3f);
    const least = [0, 0, 0x80, 0x800, 0x10000][b.length];
    // Halves of an emoji written separately come out next to each other, which joins them again.
    return code < least || code > 0x10ffff ? b : code > 0xffff ? String.fromCodePoint(code) : String.fromCharCode(code);
  }).replace(CUT, "");
}

// Real exports go about ten levels deep. A file nested thousands deep would run the browser out of stack, so stop well before.
const MAX_DEPTH = 64;

/** The same data with every text and name in it repaired. Anything nested too deep becomes "…". */
export function fixAll(v, depth = 0) {
  if (typeof v === "string") return fixText(v);
  if (depth > MAX_DEPTH && v !== null && typeof v === "object") return "…";
  if (Array.isArray(v)) return v.map((x) => fixAll(x, depth + 1));
  return isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [fixText(k), fixAll(x, depth + 1)])) : v;
}

/** Seconds from a timestamp in seconds, milliseconds or microseconds. Null if it isn't a plausible date. */
export function toSeconds(v) {
  let n = typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  if (n > 1e14) n /= 1e6; else if (n > 1e11) n /= 1e3;
  return n > 9e8 && n < 5e9 ? n : null;
}

/** "liked_posts" or "likedPosts" as "Liked posts". */
export function pretty(key) {
  const s = fixText(String(key)).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\s]+/g, " ").trim();
  return s && s === s.toLowerCase() ? s[0].toUpperCase() + s.slice(1) : s;
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const SKIP = new Set(["fbid", "ent_field_name", "media_list_attachments", "cross_post_source"]);
const DATE_KEY = /timestamp|(^|_)(time|date|at)$/i;
const RECORD_KEYS = ["string_list_data", "string_map_data", "media_map_data", "label_values", "uri", "title", "timestamp", "timestamp_ms", "creation_timestamp"];
const link = (v) => (typeof v === "string" && /^https?:\/\//i.test(v) ? v : null);

const LEAF = new Set(["label", "value", "href", "timestamp", "timestamp_value", "title"]);

/** Puts everything inside `node` into `rec` as fields and media, down to MAX_DEPTH. */
export function walk(node, label, rec, depth = 0) {
  if (node === null || node === undefined || node === "" || depth > MAX_DEPTH) return;
  if (Array.isArray(node)) { for (const x of node) walk(x, label, rec, depth + 1); return; }
  if (typeof node !== "object") {
    const when = DATE_KEY.test(label.replace(/\s/g, "_")) ? toSeconds(node) : null;
    if (when) rec.fields.push({ label, value: "", when });
    else if (typeof node === "boolean") rec.fields.push({ label, value: node ? "Yes" : "No" });
    else { const value = fixText(String(node)); rec.fields.push({ label, value, href: link(value) }); }
    return;
  }
  if (typeof node.uri === "string") {
    if (!node.uri) return;
    if (link(node.uri)) rec.fields.push({ label: label || "Link", value: node.uri, href: node.uri });
    else rec.media.push({ uri: node.uri, title: fixText(node.title || ""), when: toSeconds(node.creation_timestamp) });
    for (const [k, v] of Object.entries(node)) if (!["uri", "title", "creation_timestamp"].includes(k) && !SKIP.has(k)) walk(v, pretty(k), rec, depth + 1);
    return;
  }
  const own = typeof node.label === "string" ? fixText(node.label) : "";
  if (own || "value" in node || "href" in node) {
    // A leaf: {value, href, timestamp} under a label, or {label, value, timestamp_value}.
    const value = typeof node.value === "string" || typeof node.value === "number" ? fixText(String(node.value)) : typeof node.value === "boolean" ? (node.value ? "Yes" : "No") : "";
    const when = toSeconds(node.timestamp ?? node.timestamp_value), href = link(node.href) || link(value);
    if (value || when || href) rec.fields.push({ label: own || label, value: value || href || "", when, href });
    for (const [k, v] of Object.entries(node)) {
      if (v && typeof v === "object") walk(v, own || label, rec, depth + 1);
      else if (!LEAF.has(k) && !SKIP.has(k)) walk(v, pretty(k), rec, depth + 1);
    }
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (SKIP.has(k)) continue;
    if (k === "dict" || k === "vec") {
      const title = fixText(node.title || ""), from = rec.fields.length;
      walk(v, title || label, rec, depth + 1);
      // "Name" alone doesn't say whose, so fields remember the heading they were under.
      if (title) for (const f of rec.fields.slice(from)) if (f.label !== title) f.of ??= title;
    }
    else if (k === "title" && "dict" in node) continue;
    else if (["string_map_data", "media_map_data"].includes(k) && isObj(v)) for (const [name, x] of Object.entries(v)) walk(x, fixText(name), rec, depth + 1);
    else if (k === "label_values" || k === "media") walk(v, "", rec, depth + 1);
    else walk(v, pretty(k), rec, depth + 1);
  }
}

function toRecord(item, group = "") {
  const rec = { title: "", when: null, href: null, fields: [], media: [], group, raw: item };
  if (Array.isArray(item) && item.every((x) => !x || typeof x !== "object")) {
    // Very old exports: ["2018-01-01T10:00:00", "username"].
    for (const x of item) {
      const t = typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) ? Date.parse(x) / 1000 : null;
      if (t) rec.when ??= t; else if (!rec.title) rec.title = fixText(String(x ?? "")); else walk(x, "", rec);
    }
    return rec;
  }
  if (!item || typeof item !== "object") { rec.title = fixText(String(item ?? "")); rec.href = link(rec.title); return rec; }
  let rest = item;
  if (isObj(item)) {
    const { title, timestamp, creation_timestamp, timestamp_ms, ...others } = item;
    if (typeof title === "string") rec.title = fixText(title);
    rec.when = toSeconds(timestamp) ?? toSeconds(creation_timestamp) ?? toSeconds(timestamp_ms);
    rest = others;
    if (typeof item.uri === "string") rest = { media: [{ uri: item.uri, creation_timestamp, media_metadata: item.media_metadata }],
      ...Object.fromEntries(Object.entries(others).filter(([k]) => k !== "uri" && k !== "media_metadata")) };
  }
  walk(rest, "", rec);
  if (!rec.title && rec.media.length === 1) rec.title = rec.media[0].title;
  rec.when ??= rec.fields.find((f) => f.when)?.when ?? rec.media.find((m) => m.when)?.when ?? null;
  rec.href = rec.fields.find((f) => f.href)?.href ?? null;
  // The date is shown with the record, so a field that only repeats it is noise.
  rec.fields = rec.fields.filter((f) => f.value || f.when !== rec.when);
  return rec;
}

/** Any export JSON as records: [{title, when, href, fields: [{label, value, when, href}], media: [{uri, title, when}], group}]. */
export function toRecords(json) {
  const out = [];
  const item = (x, group) => {
    const list = isObj(x) && Array.isArray(x.string_list_data) ? x.string_list_data : null;
    if (list?.length) {
      const { string_list_data, title: rawTitle, ...others } = x;
      const title = fixText(rawTitle || "");
      for (const s of list) {
        const value = fixText(String(s.value ?? ""));
        const r = toRecord(others, group);
        r.title = title || value || link(s.href) || "";
        r.href = link(s.href);
        r.when = toSeconds(s.timestamp) ?? r.when;
        r.raw = x;
        if (title && value && value !== title) r.fields.unshift({ label: "", value });
        out.push(r);
      }
    } else out.push(toRecord(x, group));
  };
  if (Array.isArray(json)) json.forEach((x) => item(x, ""));
  else if (!isObj(json)) { if (json != null && json !== "") item(json, ""); }
  else if (RECORD_KEYS.some((k) => k in json) || (Array.isArray(json.media) && Object.keys(json).length === 1)) item(json, "");
  else {
    const keys = Object.keys(json), rest = {};
    for (const k of keys) {
      const v = json[k], group = keys.length > 1 ? pretty(k) : "";
      if (Array.isArray(v)) v.forEach((x) => item(x, group));
      else if (isObj(v) && RECORD_KEYS.some((r) => r in v)) item(v, group);
      else rest[k] = v;
    }
    if (Object.keys(rest).length) { const r = toRecord(rest); if (r.fields.length || r.media.length) out.push(r); }
  }
  return out;
}

const MAIN = [/^(note|note (text|content)|text|content|message|caption|comment)$/i, /^search$/i, /^(hashtag )?name$/i, /^username$/i, /^(author|media owner|owner)$/i, /^(title|url)$/i];
/** The line that identifies a record, and the fields left to show under it. */
export function headline(rec) {
  if (rec.title) return { text: rec.title, fields: rec.fields };
  const f = MAIN.map((re) => rec.fields.find((x) => re.test(x.label) && x.value)).find(Boolean) || rec.fields.find((x) => x.value);
  return f ? { text: f.value, fields: rec.fields.filter((x) => x !== f) } : { text: rec.group || (rec.media.length ? "" : "No details"), fields: rec.fields };
}

const ACCOUNT = /^(username|media owner|owner|author)$/i;
/** Every Instagram account named in a record, the likeliest one first. */
export const accountsOf = (rec) => [...new Set([...rec.fields.filter((f) => ACCOUNT.test(f.label)).map((f) => cleanUsername(f.value)), cleanUsername(rec.title)].filter(Boolean))];
/** The account a record is about. Records can name you as well (`own`), so anyone else comes first. */
const pickAccount = (all, own) => all.find((u) => u !== own) || all[0] || null;
export const accountOf = (rec) => (rec.account !== undefined ? rec.account : pickAccount(accountsOf(rec)));

// ---------------------------------------------------------------------------------------- sections

export const SECTIONS = {
  content: "Posts and stories", messages: "Messages", followers: "Followers", activity: "Likes and comments",
  searches: "Searches and links", ads: "Ads and interests", account: "Account and security", other: "Everything else",
};

/** Which section a JSON file belongs in, from its folder or, for loose files, its name. */
export function sectionOf(path) {
  const p = path.toLowerCase(), b = base(p);
  if (/(^|\/)messages\//.test(p) || /^message_\d+\.json$/.test(b)) return "messages";
  if (/off_of_instagram|off_meta|ads_|(^|\/)ads|advertisers|topics/.test(p)) return "ads";
  if (/followers_and_following|(^|\/)contacts\/|synced_contacts|^connections\//.test(p) || isFollowersFile(p) || isFollowingFile(p)) return "followers";
  if (/search|link_history/.test(b) || /recent_searches|link_history/.test(p)) return "searches";
  if (/^logged_information|personal_information|security_and_login|login_|information_about_you|device|preferences|settings/.test(p)) return "account";
  if (/(^|\/)(media|content)\/[^/]+\.json$/.test(p) || /^(posts|stories|reels|archived_posts|profile_photos|igtv_videos|other_content|recently_deleted_content)(_\d+)?\.json$/.test(b)) return "content";
  if (/your_instagram_activity|likes\/|comments|saved|story_|liked_/.test(p)) return "activity";
  return "other";
}

const FOLLOWER_LISTS = (path) => isFollowersFile(path) || isFollowingFile(path);

// -------------------------------------------------------------------------------------------- scan

/** Local calendar days are counted from 1970, so consecutive days differ by one whatever the clocks do. */
const dayNumber = (y, m, d) => Date.UTC(y, m, d) / 86400e3;
export const dayOf = (sec) => { const d = new Date(sec * 1000); return dayNumber(d.getFullYear(), d.getMonth(), d.getDate()); };
export const monthOf = (sec) => { const d = new Date(sec * 1000); return d.getFullYear() * 12 + d.getMonth(); };
const bump = (map, k, n = 1) => map.set(k, (map.get(k) || 0) + n);
const newStats = () => ({ count: 0, from: null, to: null, months: new Map(), days: new Map(), hours: new Uint32Array(168) });
function note(s, when) {
  s.count++;
  if (!when) return;
  if (s.from === null || when < s.from) s.from = when;
  if (s.to === null || when > s.to) s.to = when;
  const d = new Date(when * 1000), y = d.getFullYear(), m = d.getMonth();
  bump(s.months, y * 12 + m);
  bump(s.days, dayNumber(y, m, d.getDate()));
  s.hours[d.getDay() * 24 + d.getHours()]++;
}

const isThread = (j) => isObj(j) && Array.isArray(j.messages) && Array.isArray(j.participants);

const jsonsOf = (entries) => [...entries.values()].filter((e) => ext(e.path) === "json");

/** Splits the files into `n` lists of about the same size. Files that are added up together stay together. */
export function shareOut(entries, n) {
  const groups = new Map();
  for (const e of jsonsOf(entries)) {
    const dir = e.path.slice(0, -base(e.path).length), key = /(^|\/)messages\/.+\//.test(dir) ? dir : e.path.replace(/(_\d+)?\.json$/i, "");
    let g = groups.get(key);
    if (!g) groups.set(key, g = { size: 0, paths: [] });
    g.size += e.size; g.paths.push(e.path);
  }
  const lists = Array.from({ length: n }, () => ({ size: 0, paths: [] }));
  for (const g of [...groups.values()].sort((a, b) => b.size - a.size)) { const l = lists.reduce((a, b) => (b.size < a.size ? b : a)); l.size += g.size; l.paths.push(...g.paths); }
  return lists.map((l) => l.paths).filter((l) => l.length);
}

/**
 * Reads every JSON file once and summarizes it. Returns {entries, datasets, threads, profile, me, connections,
 * likedAccounts, likedCommentAccounts, commentedAccounts, self, problems, exportedAt, media, size}. `onProgress(done, total)` is called as it goes.
 */
export async function scanArchive(entries, onProgress) { return finishScan(entries, [await scanFiles(entries, jsonsOf(entries).map((e) => e.path), onProgress)]); }

/** The reading half of scanArchive, for some of the files. What it returns can be sent between threads. */
export async function scanFiles(entries, paths, onProgress = () => {}) {
  const jsons = paths.map((p) => entries.get(p));
  const datasets = new Map(), threads = new Map(), problems = [];
  const followers = new Map(), following = new Map();
  let hasFollowers = false, hasFollowing = false, done = 0, listDate = null, anyDate = null;
  const profile = { username: null, name: null, bio: null, photo: null };
  const named = { likedAccounts: [], likedCommentAccounts: [], commentedAccounts: [] };

  async function scanFile(e) {
    if (e.modified && (!anyDate || e.modified > anyDate)) anyDate = e.modified;
    const json = await readJson(e);
    const file = base(e.path), dir = e.path.slice(0, -file.length);

    if (isThread(json)) {
      const key = dir || json.thread_path || fixText(json.title || file);
      let t = threads.get(key);
      if (!t) {
        t = { key, title: fixText(json.title || ""), folder: /(?:^|\/)messages\/([^/]+)\//.exec(e.path)?.[1] || "inbox", files: [], people: new Set(), senders: new Map(), kinds: { photos: 0, videos: 0, audio: 0, calls: 0, callSeconds: 0, shares: 0, reactions: 0 }, ...newStats() };
        threads.set(key, t);
      }
      t.files.push(e.path);
      for (const p of json.participants) t.people.add(fixText(p?.name || ""));
      const by = new Map();
      const k = t.kinds, len = (x) => (Array.isArray(x) ? x.length : 0);
      for (const m of json.messages) {
        note(t, toSeconds(m.timestamp_ms)); bump(by, m.sender_name || "");
        k.photos += len(m.photos); k.videos += len(m.videos); k.audio += len(m.audio_files); k.reactions += len(m.reactions);
        if (m.share) k.shares++;
        if (typeof m.call_duration === "number") { k.calls++; k.callSeconds += m.call_duration; }
      }
      for (const [name, n] of by) bump(t.senders, fixText(name), n);
      return;
    }

    if (FOLLOWER_LISTS(e.path)) {
      const fol = isFollowersFile(e.path), target = fol ? followers : following;
      for (const [u, ts] of parseConnections(json)) if (!target.has(u)) target.set(u, ts);
      if (fol) hasFollowers = true; else hasFollowing = true;
      if (e.modified && (!listDate || e.modified > listDate)) listDate = e.modified;
    }

    const stem = file.replace(/\.json$/i, "").replace(/_\d+$/, ""), key = dir + stem;
    let ds = datasets.get(key);
    if (!ds) { ds = { key, name: pretty(stem), section: sectionOf(e.path), files: [], ...newStats() }; datasets.set(key, ds); }
    ds.files.push(e.path);
    const tally = ds.section !== "activity" ? null : /^liked_comments/.test(stem) ? named.likedCommentAccounts : /^liked_/.test(stem) ? named.likedAccounts : /comments$/.test(stem) ? named.commentedAccounts : null;
    for (const r of toRecords(json)) {
      note(ds, r.when);
      if (tally) { const all = accountsOf(r); if (all.length) tally.push(all); }
      if (/^(personal_information|profile_information|instagram_profile_information|account_information)$/.test(stem)) {
        const get = (re) => r.fields.find((f) => re.test(f.label) && f.value)?.value;
        profile.username ||= cleanUsername(get(/^username$/i));
        profile.name ||= get(/^name$/i) || null;
        profile.bio ||= get(/^bio$/i) || null;
        profile.photo ||= r.media[0]?.uri || null;
      }
    }
  }

  // A few at a time: enough to keep the disk and decompressor busy without holding many files in memory.
  let next = 0;
  onProgress(0, jsons.length);
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jsons.length) {
      const e = jsons[next++];
      try { await scanFile(e); }
      catch (err) {
        if (err?.name === "NotReadableError" || err?.name === "NotFoundError") throw new Error("The browser lost access to the file. If you moved or renamed it, choose it again.");
        problems.push({ path: e.path, message: err.message });
      }
      onProgress(++done, jsons.length);
      if (done % 20 === 0) await new Promise((r) => setTimeout(r));
    }
  }));

  return { datasets, threads, problems, followers, following, hasFollowers, hasFollowing, listDate, anyDate, profile, named };
}

/** The adding-up half: puts what scanFiles returned back together. */
export function finishScan(entries, parts) {
  const order = new Map([...entries.keys()].map((p, i) => [p, i])), first = (x) => Math.min(...x.files.map((p) => order.get(p)));
  const together = (k) => new Map(parts.flatMap((p) => [...p[k]])), latest = (k) => parts.reduce((a, p) => (p[k] && (!a || p[k] > a) ? p[k] : a), null);
  const datasets = new Map([...together("datasets")].sort((a, b) => first(a[1]) - first(b[1]))), threads = together("threads"), followers = together("followers"), following = together("following");
  const problems = parts.flatMap((p) => p.problems), hasFollowers = parts.some((p) => p.hasFollowers), hasFollowing = parts.some((p) => p.hasFollowing), listDate = latest("listDate"), anyDate = latest("anyDate");
  const profile = Object.fromEntries(["username", "name", "bio", "photo"].map((k) => [k, parts.find((p) => p.profile[k])?.profile[k] ?? null]));
  const named = Object.fromEntries(["likedAccounts", "likedCommentAccounts", "commentedAccounts"].map((k) => [k, parts.flatMap((p) => p.named[k])]));

  const list = [...threads.values()].map((t) => ({ ...t, people: [...t.people].filter(Boolean), files: byNumber(t.files) })).sort((a, b) => (b.to ?? 0) - (a.to ?? 0));
  const me = findMe(list, profile.name);
  for (const t of list) t.title ||= t.people.filter((p) => p !== me).join(", ") || "Unnamed conversation";
  nameDeleted(list, me);
  let media = 0, size = 0;
  const storage = { image: { count: 0, size: 0 }, video: { count: 0, size: 0 }, audio: { count: 0, size: 0 }, file: { count: 0, size: 0 } };
  for (const e of entries.values()) { const k = kindOf(e.path), s = storage[k]; size += e.size; s.count++; s.size += e.size; if (k !== "file") media++; }
  // Your username is only certain once every file is read. You're counted apart, not ranked among the others.
  const top = {}, self = {};
  for (const [k, records] of Object.entries(named)) {
    const count = new Map();
    for (const all of records) bump(count, pickAccount(all, profile.username));
    self[k] = count.get(profile.username) || 0;
    count.delete(profile.username);
    top[k] = [...count].sort((a, b) => b[1] - a[1]).slice(0, 100);
  }

  return {
    entries, datasets: [...datasets.values()].map((d) => ({ ...d, files: byNumber(d.files) })), threads: list, me, profile,
    ...top, self, problems, exportedAt: listDate || anyDate, media, size, storage,
    connections: hasFollowers || hasFollowing ? { followers: [...followers], following: [...following], hasFollowers, hasFollowing } : null,
  };
}

const byNumber = (paths) => [...paths].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

/** Instagram gives everyone who deleted their account this same name. */
export const isPlaceholder = (name) => /^(instagram|facebook) user$/i.test(name || "");

/**
 * Tells deleted accounts apart. Their conversation's folder often still has the old name ("zoemarin_1234"); the rest
 * are numbered. Sets `gone` on conversations whose person can't be named.
 */
function nameDeleted(threads, me) {
  let n = 0;
  for (const t of threads) {
    if (t.people.length > 2 || !isPlaceholder(t.title) || !t.people.every((p) => p === me || isPlaceholder(p))) continue;
    const old = t.key.replace(/\/$/, "").split("/").pop().replace(/_\d+$/, "");
    if (old && !/^\d*$/.test(old) && !/^(instagram|facebook)_?user$/i.test(old)) t.title = old;
    else { t.title = `Deleted account ${++n}`; t.gone = true; }
  }
}

/** Your display name in messages: the person who is in the most conversations, unless your profile name settles it. */
function findMe(threads, profileName) {
  const seen = new Map();
  for (const t of threads) for (const p of new Set(t.people)) bump(seen, p);
  if (profileName && seen.has(profileName)) return profileName;
  const [a, b] = [...seen].sort((x, y) => y[1] - x[1]);
  return a && (!b || a[1] > b[1]) ? a[0] : null;
}

// --------------------------------------------------------------------------------- opening contents

/** Every record in a dataset, newest first. Records without a date keep the file's order, at the end. */
export async function loadDataset(archive, ds) {
  const out = [];
  for (const path of ds.files) {
    try { for (const r of toRecords(await readJson(archive.entries.get(path)))) { r.account = pickAccount(accountsOf(r), archive.profile.username); out.push(r); } }
    catch (e) { if (ds.files.length === 1) throw e; }
  }
  return out.sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
}

const KNOWN_MESSAGE = new Set(["sender_name", "timestamp_ms", "content", "photos", "videos", "audio_files", "gifs", "files", "sticker", "share", "reactions",
  "call_duration", "is_geoblocked_for_viewer", "is_geoblocked_for_viewer_new", "is_unsent_image_by_messenger_kid_parent", "is_unsent", "type"]);

/** One message, cleaned up: {from, when, text, media, share, reactions, call, extra}. */
export function toMessage(m) {
  const media = [];
  for (const k of ["photos", "videos", "audio_files", "gifs", "files"]) for (const x of Array.isArray(m[k]) ? m[k] : []) if (x?.uri) media.push({ uri: x.uri });
  if (m.sticker?.uri) media.push({ uri: m.sticker.uri });
  const extra = { title: "", fields: [], media };
  for (const [k, v] of Object.entries(m)) if (!KNOWN_MESSAGE.has(k)) walk(v, pretty(k), extra);
  const s = isObj(m.share) ? m.share : null;
  return {
    from: fixText(m.sender_name || ""), when: toSeconds(m.timestamp_ms), text: fixText(m.content || ""), media,
    share: s && { href: link(s.link), text: fixText(s.share_text || ""), owner: fixText(s.original_content_owner || "") },
    reactions: (Array.isArray(m.reactions) ? m.reactions : []).map((r) => ({ emoji: fixText(r.reaction || ""), by: fixText(r.actor || ""), when: toSeconds(r.timestamp) })),
    call: typeof m.call_duration === "number" ? m.call_duration : null, unsent: m.is_unsent === true, extra: extra.fields, raw: m,
  };
}

/** A conversation's messages, oldest first. */
export async function loadThread(archive, thread) {
  const out = [];
  for (const path of thread.files) for (const m of (await readJson(archive.entries.get(path))).messages) out.push(toMessage(m));
  return out.reverse().sort((a, b) => (a.when ?? 0) - (b.when ?? 0));
}

/** The archive file a `uri` in the JSON points to, or null if this download doesn't include it. */
export function findMedia(archive, uri) {
  return archive.entries.get(normalizePath(uri)) || archive.entries.get(normalizePath(fixText(uri))) || null;
}

// ------------------------------------------------------------------------------------ closer looks

/** Totals over several datasets or conversations: {count, from, to, days, hours, busiest: [day, n], streak: {days, end}}. */
export function combine(list) {
  const days = new Map(), hours = new Uint32Array(168);
  let count = 0, from = null, to = null;
  for (const s of list) {
    count += s.count;
    if (s.from !== null && (from === null || s.from < from)) from = s.from;
    if (s.to !== null && (to === null || s.to > to)) to = s.to;
    for (const [d, n] of s.days) bump(days, d, n);
    s.hours.forEach((n, i) => { hours[i] += n; });
  }
  let busiest = null, streak = { days: 0, end: null }, run = 0, prev = null;
  for (const d of [...days.keys()].sort((a, b) => a - b)) {
    if (!busiest || days.get(d) > busiest[1]) busiest = [d, days.get(d)];
    run = prev !== null && d === prev + 1 ? run + 1 : 1;
    if (run > streak.days) streak = { days: run, end: d };
    prev = d;
  }
  return { count, from, to, days, hours, busiest, streak };
}

/** What a loaded conversation adds up to, beyond the counts from the scan. */
export function threadDetails(messages) {
  const people = new Map(), emoji = new Map(), media = [], links = [];
  for (const m of messages) {
    let p = people.get(m.from);
    if (!p) people.set(m.from, p = { name: m.from, messages: 0, words: 0, media: 0, reactions: 0 });
    p.messages++; p.media += m.media.length;
    if (m.text) p.words += m.text.trim().split(/\s+/).length;
    for (const r of m.reactions) { bump(emoji, r.emoji); const by = people.get(r.by); if (by) by.reactions++; }
    for (const x of m.media) media.push({ ...messageRecord(m), media: [{ ...x, when: m.when, title: "" }] });
    const found = m.share?.href ? [m.share.href] : m.text.match(/https?:\/\/[^\s<>"]+/g) || [];
    for (const href of found) links.push({ title: m.share?.text || href, when: m.when, href, group: "", media: [], raw: m.raw,
      fields: [{ label: "Sent by", value: m.from }, ...(m.share?.owner ? [{ label: "Posted by", value: m.share.owner }] : []), { label: "Link", value: href, href }] });
  }
  return { people: [...people.values()].sort((a, b) => b.messages - a.messages), emoji: [...emoji].sort((a, b) => b[1] - a[1]), media: media.reverse(), links: links.reverse() };
}

/** A message as a record, so it can be shown and downloaded like anything else. */
export const messageRecord = (m) => ({
  title: m.text, when: m.when, href: m.share?.href || null, group: "", media: m.media, raw: m.raw,
  fields: [{ label: "From", value: m.from }, ...(m.share?.owner ? [{ label: "Shared from", value: m.share.owner }] : []), ...(m.share?.text ? [{ label: "Shared text", value: m.share.text }] : []),
    ...(m.share?.href ? [{ label: "Link", value: m.share.href, href: m.share.href }] : []), ...(m.call !== null ? [{ label: "Call length", value: duration(m.call) }] : []),
    ...m.reactions.map((r) => ({ label: "Reaction", value: `${r.emoji} ${r.by}`, when: r.when })), ...m.extra],
});

/** "1 h 5 min", "42 s". */
export function duration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
  return h ? `${h.toLocaleString("en-US")} h ${m} min` : m ? `${m} min${s ? ` ${s} s` : ""}` : `${s} s`;
}

/** Everything dated in one month (year * 12 + month), newest first: [{when, ds, record}], leaving messages to their day counts. */
export async function loadMonth(archive, month) {
  const sets = archive.datasets.filter((d) => d.months.has(month)), out = [];
  for (const ds of sets) for (const record of await loadDataset(archive, ds)) if (record.when && monthOf(record.when) === month) out.push({ when: record.when, ds, record });
  return out.sort((a, b) => b.when - a.when);
}

/** Everything in the export that names an account, except messages: [{ds, record}, ...], newest first. */
export async function loadAccount(archive, username) {
  const out = [];
  for (const ds of archive.datasets) {
    if (!ds.count) continue;
    try { for (const record of await loadDataset(archive, ds)) if (accountsOf(record).includes(username)) out.push({ ds, record }); }
    catch { /* unreadable files are listed under All files */ }
  }
  return out.sort((a, b) => (b.record.when ?? 0) - (a.record.when ?? 0));
}

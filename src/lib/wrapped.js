// Wrapped: what each year (and all of them together) added up to. gather() reads the export once and sorts everything
// into years; slides() turns one of them into the story that's played and shared.
import { accountOf, dayOf, headline, isPlaceholder, loadDataset, loadThread, monthOf } from "./archive.js";
import { awards } from "./awards.js";
import { HIDDEN } from "./slide.js";
import { compact, fmt, fmtDayNumber, fmtMonth, plain, plural } from "./format.js";

export { HIDDEN, pieces, trim } from "./slide.js";

const LAUNCH = 2010;
const bump = (map, k, n = 1) => map.set(k, (map.get(k) || 0) + n);
const top = (map, n = 10) => [...map].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])) || (String(a[0]) < String(b[0]) ? -1 : 1)) /* some emoji compare as equal */.slice(0, n);

/** What a list in the export counts as, or null if it isn't something you did. */
export function kindOfList(ds) {
  const stem = ds.key.slice(ds.key.lastIndexOf("/") + 1);
  if (/deleted/.test(stem)) return null;
  if (/^liked_posts/.test(stem)) return "likes";
  if (/^liked_comments/.test(stem)) return "commentLikes";
  if (/^saved_(posts|media)/.test(stem)) return "saves";
  if (/story_(sticker_)?interactions\//.test(ds.key) || /^(story_likes|stories_likes|polls|quizzes|questions|emoji_sliders|emoji_story_reactions|countdowns)$/.test(stem)) return "stories";
  if (ds.section === "activity" && /comments$/.test(stem)) return "comments";
  if (ds.section === "searches" && /search/.test(stem)) return "searches";
  if (ds.section === "content") return /^reels/.test(stem) ? "madeReels" : /^stories/.test(stem) ? "madeStories" : /^(posts|igtv_videos)/.test(stem) ? "madePosts" : null;
  if (/^followers$/.test(stem)) return "followers";
  if (/^following$/.test(stem)) return "following";
  return null;
}
// What Instagram and its advertisers have decided someone likes. None of it is dated.
const INTERESTS = /(ads?_interests|your_(reels_)?topics|other_categories_used_to_reach_you|inferred_interests)$/;
const SUPPORT = new Set(["likes", "commentLikes", "comments", "stories", "saves"]);
// Lists of people aren't things you did on a day, apart from following someone.
const PASSIVE = new Set(["followers"]);

const blank = (year) => ({
  year, counts: { sent: 0, received: 0 }, days: new Map(), months: new Map(), hours: new Uint32Array(168), given: new Map(), people: new Map(), groups: new Map(),
  emoji: new Map(), tags: new Map(), searches: new Map(), looked: new Map(), words: new Map(), reels: 0, posts: 0,
});

// Lines Instagram writes itself, which nobody typed.
const AUTOMATIC = /sent an attachment\.?$|^liked a message$|^reacted .+ to your message|started an? (audio|video) call|missed an? (audio|video) call|(audio|video) call ended|sent a (photo|video|voice message|live location)/i;
const EMOJI = /\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\ufe0f)?(?:\u200d\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\ufe0f)?)*|\p{Regional_Indicator}{2}/gu;

// English words that hold a sentence together and say nothing about the person typing them.
const FILLER = new Set(`a about after all also am an and any are aren't as at be because been but by can can't could did didn't do does doesn't doing don't done for from get got had has have haven't he her here him his how i i'll i'm i've if in into is isn't it it's its just me my no not now of off on one only or our out over she so some than that that's the their them then there there's these they they're this those to too up us was wasn't we we're were what what's when where which who why will with won't would wouldn't yes you you're your yours im dont cant thats ill ive ur ok okay yeah yea yep nah nope oh uh um hm hmm like know think really good well right going want very much even still back come make take see say said gonna wanna gotta youre didnt doesnt isnt wasnt werent theyre heres theres whats lets wouldnt couldnt shouldnt havent hasnt wont ya ye`.split(" "));
/** The words in a message, without links, numbers, single letters or filler. */
export const wordsIn = (text) => (text.normalize("NFKC").replace(/https?:\/\/\S+|@[\w.]+/g, " ").toLowerCase().replace(/’/g, "'").match(/\p{L}[\p{L}\p{M}']*/gu) || []).map((w) => w.replace(/'+$/, "")).filter((w) => w.length > 1 && w.length <= 30 && !FILLER.has(w));

/** What there is to read, as lists of about the same amount of work: [{ds}] or [{t}]. */
export function shareJobs(archive, n) {
  const jobs = [...archive.datasets.filter((d) => d.count).map((ds) => ({ ds, count: ds.count })), ...archive.threads.map((t) => ({ t, count: t.count }))];
  const lists = Array.from({ length: n }, () => ({ size: 0, jobs: [] }));
  for (const job of jobs.sort((x, y) => y.count - x.count)) { const l = lists.reduce((x, y) => (y.size < x.size ? y : x)); l.size += job.count; l.jobs.push(job); }
  return lists.map((l) => l.jobs).filter((l) => l.length);
}

/** Reads everything once. Returns {years: [newest, ...], of: Map(year or "all" -> totals)}. */
export async function gather(archive, options) { const part = await gatherPart(archive, shareJobs(archive, 1)[0] || [], options); return part && finishGather([part]); }

/** The reading half of gather, for some of the jobs. What it returns can be sent between threads. */
export async function gatherPart(archive, jobs, { onProgress = () => {}, stopped = () => false } = {}) {
  const of = new Map([["all", blank("all")]]);
  const buckets = (when) => {
    const y = new Date(when * 1000).getFullYear();
    if (y < LAUNCH) return [];
    if (!of.has(y)) of.set(y, blank(y));
    return [of.get(y), of.get("all")];
  };
  const act = (b, when) => { bump(b.days, dayOf(when)); bump(b.months, monthOf(when)); const d = new Date(when * 1000); b.hours[d.getDay() * 24 + d.getHours()]++; };
  const { me } = archive, own = archive.profile.username;

  // People are told apart by their conversation with you, since names can repeat. A name seen elsewhere, such as on a
  // reaction in a group, only counts for someone if exactly one conversation has it.
  const direct = new Map();
  for (const t of archive.threads) if (t.people.length <= 2) for (const p of t.people) if (p !== me) direct.set(p, direct.has(p) ? null : t);

  const interests = new Set(), blocked = new Set();
  let signup = null;
  async function list(ds) {
    if (INTERESTS.test(ds.key)) { for (const r of await loadDataset(archive, ds)) for (const x of [r.title, ...r.fields.map((f) => f.value)]) if (x && x.length > 2 && x.length < 60 && !/^https?:/.test(x)) interests.add(x.trim()); return; }
    if (/(signup|registration)[^/]*$/.test(ds.key)) { for (const r of await loadDataset(archive, ds)) if (r.when && (!signup || r.when < signup)) signup = r.when; return; }
    const stem = ds.key.slice(ds.key.lastIndexOf("/") + 1);
    if (/^(blocked|restricted)_/.test(stem)) { for (const r of await loadDataset(archive, ds)) { const u = accountOf(r); if (u) blocked.add(u); } return; }
    const kind = kindOfList(ds);
    if (!kind) return;
    const profiles = kind === "searches" && /profile|user/.test(stem);
    for (const r of await loadDataset(archive, ds)) {
      if (!r.when) continue;
      const who = SUPPORT.has(kind) ? accountOf(r) : null;
      const term = kind === "searches" ? headline(r).text.trim().slice(0, 60) : "";
      const tags = kind === "likes" || kind === "saves" ? new Set() : null;
      if (tags) {
        for (const text of [r.title, ...r.fields.map((f) => f.value)]) for (const [, t] of String(text || "").matchAll(/#([\p{L}\p{N}_]{2,40})/gu)) tags.add(t.toLowerCase());
        for (const f of r.fields) if (/hashtag/i.test(`${f.of || ""} ${f.label}`) && /^[\p{L}\p{N}_]{2,40}$/u.test(f.value)) tags.add(f.value.toLowerCase());
      }
      for (const b of buckets(r.when)) {
        b.counts[kind] = (b.counts[kind] || 0) + 1;
        if (!PASSIVE.has(kind)) act(b, r.when);
        if (kind === "likes") b[/\/reels?\//.test(r.href || "") ? "reels" : "posts"]++;
        if (who && who !== own) { let g = b.given.get(who); if (!g) b.given.set(who, g = { total: 0 }); g.total++; g[kind] = (g[kind] || 0) + 1; }
        if (tags) for (const t of tags) bump(b.tags, t);
        if (term && !/^https?:|^no details$/i.test(term)) bump(b.searches, term);
        if (profiles) { const u = accountOf(r); if (u && u !== own) bump(b.looked, u); }
      }
    }
  }

  async function chat(t) {
    const group = t.people.length > 2;
    let last = null;
    for (const m of await loadThread(archive, t)) {
      if (!m.when) continue;
      const mine = me !== null && m.from === me;
      // Six quiet hours end a conversation, so the next message starts one. Otherwise, a change of sender is a reply.
      const gap = last ? m.when - last.when : Infinity, starts = gap > 6 * 3600, reply = !starts && last.mine !== mine, again = !starts && mine && last.mine && gap > 300, late = new Date(m.when * 1000).getHours() < 5;
      last = { when: m.when, mine };
      for (const b of buckets(m.when)) {
        const person = (chat, name) => { const id = chat?.key ?? `name:${name}`; let p = b.people.get(id); if (!p) b.people.set(id, p = { name: chat?.title ?? name, gone: Boolean(chat?.gone), key: chat?.key ?? null, sent: 0, received: 0, reactions: 0, shares: 0, calls: 0, longest: 0, reels: 0, late: 0, iStart: 0, theyStart: 0, myReplies: 0, myQuick: 0, theirReplies: 0, theirQuick: 0, double: 0, days: new Map() }); return p; };
        if (mine) { b.counts.sent++; act(b, m.when); } else b.counts.received++;
        if (group) { let g = b.groups.get(t.key); if (!g) b.groups.set(t.key, g = { key: t.key, title: t.title, total: 0, mine: 0, people: t.people.length }); g.total++; if (mine) g.mine++; }
        else if (me !== null) {
          if (t.people.some((x) => x !== me)) {
            const p = person(t);
            bump(p.days, dayOf(m.when)); p[mine ? "sent" : "received"]++;
            if (!mine && m.share) p.shares++;
            if (m.call) { p.calls += m.call; p.longest = Math.max(p.longest, m.call); }
            if (!mine && /\/reels?\//.test(m.share?.href || "")) p.reels++;
            if (late) p.late++;
            if (starts) p[mine ? "iStart" : "theyStart"]++;
            if (reply) { p[mine ? "myReplies" : "theirReplies"]++; if (gap <= 300) p[mine ? "myQuick" : "theirQuick"]++; }
            if (again) p.double++;
          }
        }
        for (const r of m.reactions) {
          if (r.by === me && me !== null) bump(b.emoji, r.emoji);
          else if (mine && r.by) { const chat = group ? direct.get(r.by) : t; if (chat || !isPlaceholder(r.by)) person(chat, r.by).reactions++; }
        }
        if (mine && m.text && !AUTOMATIC.test(m.text)) {
          for (const e of m.text.match(EMOJI) || []) bump(b.emoji, e);
          if (!m.call) for (const w of wordsIn(m.text)) bump(b.words, w);
        }
      }
    }
  }

  for (const [i, { ds, t }] of jobs.entries()) {
    if (stopped()) return null;
    onProgress(i, jobs.length);
    try { await (ds ? list(ds) : chat(t)); } catch { /* unreadable files are listed under All files */ }
    if (i % 8 === 7) await new Promise((r) => setTimeout(r));
  }
  return { of, interests, signup, blocked };
}

const addMaps = (into, from, add = (x, y) => (x || 0) + y) => { for (const [k, v] of from) into.set(k, into.has(k) ? add(into.get(k), v) : v); return into; };
const addNumbers = (x, y) => { for (const k in y) if (typeof y[k] === "number") x[k] = (x[k] || 0) + y[k]; return x; };
function addYear(a, b) {
  addNumbers(a.counts, b.counts); a.reels += b.reels; a.posts += b.posts; b.hours.forEach((n, i) => { a.hours[i] += n; });
  for (const k of ["days", "months", "emoji", "tags", "searches", "looked", "words"]) addMaps(a[k], b[k]);
  addMaps(a.given, b.given, addNumbers);
  addMaps(a.people, b.people, (x, y) => { addMaps(x.days, y.days); const longest = Math.max(x.longest || 0, y.longest || 0); return Object.assign(addNumbers(x, y), { longest }); });
  addMaps(a.groups, b.groups);
  return a;
}

/** The adding-up half: puts what gatherPart returned back together. */
export function finishGather(parts) {
  const of = new Map(), interests = new Set(parts.flatMap((p) => [...p.interests])), signup = parts.reduce((a, p) => (p.signup && (!a || p.signup < a) ? p.signup : a), null);
  for (const p of parts) addMaps(of, p.of, addYear);
  // A year with only a stray record or two has no story to tell.
  const years = [...of.keys()].filter((y) => y !== "all" && [...of.get(y).days.values()].reduce((a, b) => a + b, 0) + of.get(y).counts.received >= 20).sort((a, b) => b - a);
  const all = summarize(of.get("all")), first = Math.min(...of.get("all").days.keys());
  // In how many different years you really talked to each person, for "Ride or die".
  const summed = new Map(years.map((y) => [y, summarize(of.get(y))])), seen = new Map();
  for (const y of summed.values()) for (const p of y.closest) if (p.key && p.both >= 20) bump(seen, p.key);
  for (const p of all.closest) p.years = seen.get(p.key) || 0;
  return { years, blocked: [...new Set(parts.flatMap((p) => [...p.blocked]))], interests: [...interests], signup, since: signup ?? (Number.isFinite(first) ? first * 86400 : null), of: new Map([["all", all], ...summed]) };
}

function longestRun(days) {
  let best = { days: 0, end: null }, run = 0, prev = null;
  for (const d of [...days].sort((a, b) => a - b)) { run = prev !== null && d === prev + 1 ? run + 1 : 1; if (run > best.days) best = { days: run, end: d }; prev = d; }
  return best;
}

/** The longest silence of three months or more with someone, and how many messages came after it. */
function comeback(days) {
  const list = [...days.keys()].sort((a, b) => a - b);
  let silence = 0, at = 0;
  for (let i = 1; i < list.length; i++) if (list[i] - list[i - 1] >= 90 && list[i] - list[i - 1] > silence) { silence = list[i] - list[i - 1]; at = i; }
  return { silence, back: silence ? list.slice(at).reduce((t, d) => t + days.get(d), 0) : 0 };
}

function summarize(b) {
  const c = b.counts, n = (k) => c[k] || 0;
  const people = [...b.people.values()].map((p) => ({ ...p, ...comeback(p.days), days: p.days.size, peak: top(p.days, 1)[0] || null, streak: longestRun(p.days.keys()).days, support: p.received + p.reactions, both: p.sent + p.received }));
  const made = n("madePosts") + n("madeReels") + n("madeStories"), given = n("likes") + n("commentLikes") + n("comments") + n("stories");
  const total = [...b.days.values()].reduce((x, y) => x + y, 0), clock = Array.from({ length: 24 }, (_, h) => [0, 1, 2, 3, 4, 5, 6].reduce((s, d) => s + b.hours[d * 24 + h], 0));
  const between = (a, z) => (total ? clock.slice(a, z).reduce((x, y) => x + y, 0) / total : 0), week = [0, 1, 2, 3, 4, 5, 6].map((d) => b.hours.slice(d * 24, d * 24 + 24).reduce((x, y) => x + y, 0));
  const [busiest] = top(b.days, 1), hour = clock.indexOf(Math.max(...clock)), groups = [...b.groups.values()].filter((g) => g.mine).sort((x, y) => y.total - x.total);
  return {
    year: b.year, counts: c, total, made, given, days: b.days, months: b.months, hours: b.hours, hour, weekday: week.indexOf(Math.max(...week)), night: between(0, 5), morning: between(5, 9), binge: top(b.months, 1)[0] || null, active: b.days.size,
    busiest: busiest || null, streak: longestRun(b.days.keys()), reels: b.reels, posts: b.posts, searches: top(b.searches, 8), looked: top(b.looked, 200), groupShare: n("sent") ? groups.reduce((x, g) => x + g.mine, 0) / n("sent") : 0,
    supporters: people.filter((p) => p.support > 0).sort((x, y) => y.support - x.support), closest: people.filter((p) => p.sent && p.received).sort((x, y) => y.both - x.both),
    supported: [...b.given].map(([name, g]) => ({ name, ...g })).sort((x, y) => y.total - x.total),
    groups, emoji: top(b.emoji), tags: top(b.tags, 12), words: top(b.words, 100).filter(([, n]) => n >= 5),
  };
}

const pct = (x) => `${Math.round(x * 100)}%`;
/**
 * The archetypes, most particular first: [name, line, test(ratios), evidence(ratios), 8 by 8 badge]. The first one that
 * fits is it, so the same export always gets the same one. Badge digits are shades, from none (0) to most (4).
 */
const ARCHETYPES = [
  ["Silent Lurker", "Always watching. Rarely typing. We see you too.", (r) => r.total < 100 || (r.made + r.comments + r.talk) < .06, (r) => `Only ${pct(r.made + r.comments + r.talk)} of what you did was posting, commenting or messaging.`, "0000000001111110122222211224422112244221122222210111111000000000"],
  ["3 AM Reel Goblin", "Sleep is a suggestion. The next reel is a promise.", (r) => r.night > .22 && r.reels > .5, (r) => `${pct(r.night)} of your activity was between midnight and 5 AM, and ${pct(r.reels)} of your likes were reels.`, "3000000333033033333333333443344333333333034444300334433000333300"],
  ["Night Shift Scroller", "The moon knows your password.", (r) => r.night > .25, (r) => `${pct(r.night)} of your activity was between midnight and 5 AM.`, "0033330003344000334000003340000033400004033400440033444000033300"],
  ["Group Chat Mayor", "Nothing happens in this town without you.", (r) => r.groups > .4 && r.talk > .15, (r) => `${pct(r.groups)} of the messages you sent went to group chats.`, "0400400404444440444444440333333003133130033333300033330003333330"],
  ["Main Character", "The camera loves you. You also own the camera.", (r) => r.made > .08, (r) => `${pct(r.made)} of what you did was posting. Most people never get near that.`, "0004400000044000444444440444444000444400044444400440044044000044"],
  ["Early Bird Scroller", "Up before the sun, and before your notifications.", (r) => r.morning > .25, (r) => `${pct(r.morning)} of your activity was between 5 and 9 AM.`, "4004400404044040004444004444444433333333022222200000000001111110"],
  ["DM Novelist", "Instagram has photos? You're here to talk.", (r) => r.talk > .55, (r) => `${pct(r.talk)} of what you did was sending messages.`, "0333333033333333343434333333333303333330000330000030000000000000"],
  ["Comment Section Regular", "First, second and also third.", (r) => r.comments > .12, (r) => `${pct(r.comments)} of what you did was commenting.`, "0444444044444444411111144444444441111444444444440440000004000000"],
  ["Museum of Saved Posts", "Beautifully kept. Never visited again.", (r) => r.saves > .15, (r) => `${pct(r.saves)} of what you did was saving things for later.`, "0444444004444440044444400444444004444440044004400400004000000000"],
  ["Search Bar Detective", "You had questions. The app had reels.", (r) => r.searches > .1, (r) => `${pct(r.searches)} of what you did was searching.`, "0033300003000300300400303004003003000300003334000000044000000044"],
  ["Double-Tap Machine", "Your thumb deserves a holiday.", (r) => r.likes > .5, (r) => `${pct(r.likes)} of what you did was liking things.`, "0330033033444433344444433444444303444430003443000003300000000000"],
  ["Certified All-Rounder", "A bit of everything, too much of nothing. Suspiciously balanced.", () => true, (r) => `Your biggest habit was only ${pct(Math.max(r.likes, r.talk))} of what you did.`, "0004400000444400044444404444444404444440044444400440044004000040"],
];
/** The kind of Instagram user someone was: {name, line, why, badge}. */
export function archetype(s) {
  const n = (k) => (s.total ? (s.counts[k] || 0) / s.total : 0);
  const r = { total: s.total, night: s.night, morning: s.morning, groups: s.groupShare, talk: n("sent"), likes: n("likes") + n("commentLikes"), comments: n("comments"), saves: n("saves"), searches: n("searches"),
    made: s.total ? s.made / s.total : 0, reels: s.reels / Math.max(1, s.reels + s.posts) };
  const [name, line, , why, badge] = ARCHETYPES.find((a) => a[2](r));
  return { name, line, why: why(r), badge: [...badge].map(Number) };
}

// Kept off a card that's made to be shared, whatever Instagram has guessed.
const PRIVATE = /health|disease|cancer|diabet|pregnan|fertil|baby|matern|addict|alcohol|gambl|depress|anxiety|mental|therap|disab|weight loss|relig|christian|muslim|islam|hindu|jewish|catholic|church|politic|liberal|conservative|election|democrat|republican|lgbt|gay|lesbian|transgend|queer|dating|sexual|adult|lingerie|income|debt|loan|credit|ethnic|immigra|expat|refugee|race\b|relationship|single|married|engaged \(|newlywed|divorc|widow|education|college|degree|school|employ|job title|parent|birthday|anniversary|away from|close friends of|hometown/i;
// True, but about someone's phone, not about them.
const TECHNICAL = /facebook access|mobile|network|\bdevices?\b|android|\bios\b|iphone|ipad|samsung|xiaomi|huawei|oppo|vivo|browser|chrome|safari|firefox|operating system|wi-?fi|\b[2-5]g\b|page admins|account (age|creation)|technology (early|late) adopters/i;
/** The interests that say the most: longer and odder ones first. Always in the same order. */
export function oddest(interests) {
  const score = (x) => { const words = x.split(/\s+/).length; return Math.min(words, 6) * 3 + Math.min(x.length, 42) / 7 + (/\b(who|for|of|that|exactly|own|owners|people|frequent)\b/i.test(x) ? 6 : 0) - (words > 7 ? 9 : 0); };
  return interests.filter((x) => !PRIVATE.test(x) && !TECHNICAL.test(x) && !/^\d+$/.test(x)).sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

export const hourName = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const some = (parts) => parts.filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many));
const join = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
export const givenText = (g) => join(some([[g.likes, "like"], [g.comments, "comment"], [g.stories, "story reply", "story replies"], [g.commentLikes, "comment like"], [g.saves, "save"]]));
export const supportText = (p) => join(some([[p.received, "message"], [p.reactions, "reaction"]]));

/**
 * A hidden name. The real one is dropped here, before anything is drawn, and always replaced by the same six blocks,
 * so neither the picture nor its length gives anything away. The blocks are drawn as a blur.
 */
export const hideName = (name) => (name.startsWith("@") ? `@${HIDDEN}` : HIDDEN);

function age(since, now) {
  const months = Math.max(1, Math.floor((now / 1000 - since) / 2629800));
  return months >= 24 ? plural(Math.floor(months / 12), "year") : plural(months, "month");
}

/**
 * The story, in eight chapters: [{id, tone, title, big, text, badge, stats: [[label, value]], heat, cells, tags: {label, list},
 * list: [[name, value, share?]], bento: [[label, value]], note}]. Chapters without anything to say are left out.
 *   before: the year before, to compare with    data: what gather() returned    social: follower numbers (see Wrapped.jsx)
 *   skip: people left out of the awards    reveal: show the names on the crush slide, which is marked `secret`
 */
export function slides(s, { before, data = {}, social = null, hide = false, skip, reveal = false, now = Date.now() } = {}) {
  const all = s.year === "all", n = (k) => s.counts[k] || 0, nm = (x) => (hide ? hideName(x) : plain(x));
  // A word is only covered if it's part of someone's name. The rest say nothing about who.
  const names = new Set((hide ? [...s.closest, ...s.supporters, ...s.groups, ...s.supported] : []).flatMap((p) => plain(p.name ?? p.title).toLowerCase().match(/\p{L}[\p{L}\p{M}']*/gu) || []));
  const out = [], day = (d) => (all ? fmtDayNumber(d) : fmtDayNumber(d).replace(/, \d{4}$/, "")), month = (m) => (all ? fmtMonth(m) : new Date(2000, m % 12, 1).toLocaleDateString("en-US", { month: "long" }));
  // Someone who can still be named leads. A deleted account ahead of them is mentioned, not hidden.
  const lead = (list) => { const p = list.find((x) => !x.gone) || list[0], i = list.indexOf(p); return [p, i > 0 ? `Not counting ${plural(i, "deleted account")} with more messages.` : ""]; };
  const cells = () => {
    if (all) {
      const keys = [...s.months.keys()], a = Math.floor(Math.min(...keys) / 12) * 12, z = Math.floor(Math.max(...keys) / 12) * 12 + 11;
      return { cols: 24, counts: Array.from({ length: z - a + 1 }, (_, i) => s.months.get(a + i) || 0) };
    }
    const first = Date.UTC(s.year, 0, 1) / 86400e3, end = Date.UTC(s.year + 1, 0, 1) / 86400e3;
    return { cols: 31, counts: Array.from({ length: end - first }, (_, i) => s.days.get(first + i) || 0) };
  };
  if (!s.total && !s.counts.received) return out;

  // 1. Footprint
  const change = !all && before?.total >= 50 && s.total ? Math.round((s.total / before.total - 1) * 100) : 0;
  const nth = data.since ? s.year - new Date(data.since * 1000).getFullYear() + 1 : 0;
  out.push({ id: "footprint", tone: "ink", title: all ? "Your Instagram footprint" : `Your ${s.year} on Instagram`, big: all ? (data.since ? age(data.since, now) : fmt(s.total)) : nth > 0 ? `Year ${nth}` : String(s.year),
    text: all ? (data.signup ? `You joined on ${fmtDayNumber(Math.floor(data.signup / 86400))}. This is what you've left behind.` : "Since the first thing in your export.") : change ? `${plural(s.total, "interaction")}, ${Math.abs(change)}% ${change > 0 ? "more" : "less"} than in ${before.year}.` : `${plural(s.total, "interaction")} on ${plural(s.active, "day")}.`,
    stats: [["Messages", n("sent") + n("received")], ["Likes", n("likes") + n("commentLikes")], ["Posts and stories", s.made], ["Searches", n("searches")], ["Comments", n("comments")], ["Saves", n("saves")], ["Story replies", n("stories")], ["Active days", s.active]].filter(([, v]) => v).slice(0, 4).map(([k, v]) => [k, fmt(v)]),
    cells: s.months.size ? cells() : null, note: all ? "One square a month. Brighter means more." : "One square a day. Brighter means more." });

  // 2. Inner circle
  const g = s.groups[0];
  if (s.closest.length || g) {
    const [p, skipped] = s.closest.length ? lead(s.closest) : [null, ""], fan = s.supporters.length ? lead(s.supporters)[0] : null;
    out.push({ id: "circle", tone: "rose", title: "Your inner circle", big: nm(p ? p.name : g.title), text: p ? `${plural(p.both, "message")} back and forth, on ${plural(p.days, "day")}.` : `${plural(g.total, "message")} in your busiest group.`,
      list: [p && ["You sent", fmt(p.sent), p.sent / Math.max(p.sent, p.received)], p && ["They sent", fmt(p.received), p.received / Math.max(p.sent, p.received)],
        p?.peak && ["Peak day", `${day(p.peak[0])}, ${plural(p.peak[1], "message")}`], p?.streak > 1 && ["Longest streak", plural(p.streak, "day")], fan && fan !== p && ["Biggest supporter", nm(fan.name)], p && g && ["Loudest group", nm(g.title)]].filter(Boolean), note: skipped });
  }

  // Who's who, how you text, and a guess that's kept covered until asked for.
  const a = awards(s, { before, mutual: social?.mutual, blocked: data.blocked, skip });
  const lead1 = a.best || a.list[0];
  if (lead1) out.push({ id: "people", tone: "cobalt", title: a.best ? "Your best friend" : lead1.title, big: nm(lead1.name), text: lead1.why, list: a.list.filter((x) => x !== lead1).slice(0, 5).map((x) => [x.title, nm(x.name)]), note: "From your 1-on-1 DMs." });
  if (a.style) out.push({ id: "texting", tone: "paper", title: "How you text", big: pct(a.style.quick), text: "of your replies went out within 5 minutes.",
    list: [["Conversations you started", pct(a.style.started)], a.style.doubles > 0 && ["Double texts", fmt(a.style.doubles)], a.style.fastest && ["Fastest replies go to", nm(a.style.fastest.name)]].filter(Boolean),
    tags: s.words.length ? { label: "Your most used words", list: s.words.slice(0, 8).map(([w]) => (names.has(w) ? HIDDEN : w)) } : null });
  if (a.crush || a.peek) {
    const who = (x) => (hide || !reveal ? hideName(x) : plain(x)), c = a.crush;
    out.push({ id: "crush", tone: "plum", secret: true, title: c ? "Secret crush" : "Living rent-free", big: who(c ? c.name : `@${a.peek.name}`), text: c ? c.why : a.peek.why,
      list: c ? [["Chats you started", pct(c.began), c.began], ["Messages you sent", pct(c.sent), c.sent], a.peek && ["Living rent-free", who(`@${a.peek.name}`)]].filter(Boolean) : [], note: "Just the numbers talking." });
  }

  // 3. Clock
  if (s.total) {
    const kind = s.night > .2 ? ["Night Owl", `${pct(s.night)} of it happened between midnight and 5 AM.`] : s.morning > .2 ? ["Early Bird", `${pct(s.morning)} of it happened between 5 and 9 AM.`] : s.hour >= 17 ? ["Evening Regular", "Evenings are for scrolling."] : ["Daytime Scroller", "In broad daylight. Bold."];
    out.push({ id: "clock", tone: "cobalt", title: "Your clock", big: hourName(s.hour), text: `That's your peak hour. Certified ${kind[0]}: ${kind[1][0].toLowerCase() + kind[1].slice(1)}`, heat: [...s.hours],
      list: [["Favorite day", WEEKDAYS[s.weekday]], s.busiest && ["Biggest day", `${day(s.busiest[0])}, ${plural(s.busiest[1], "interaction")}`], s.streak.days > 1 && ["Longest streak", plural(s.streak.days, "day")]].filter(Boolean) });
  }

  // 4. Rabbit holes
  if (s.binge && (s.searches.length || s.supported.length)) out.push({ id: "holes", tone: "paper", title: "Your rabbit holes", big: month(s.binge[0]), text: `Your biggest binge: ${plural(s.binge[1], "interaction")} in one month.`,
    list: s.supported.slice(0, 3).map((x) => [nm(`@${x.name}`), fmt(x.total), x.total / s.supported[0].total]),
    tags: s.searches.length ? { label: "You kept searching for", list: s.searches.slice(0, 4).map(([t]) => nm(t)) } : null, note: s.supported.length ? "Accounts are ranked by your likes, comments, story replies and saves." : "" });

  // 5. What Instagram thinks, for all time only: none of it is dated, so every year would say the same. A year has what
  // that year was about instead.
  const odd = all ? oddest(data.interests || []) : [], tag = s.tags[0], emoji = s.emoji[0];
  if (odd.length > 2) out.push({ id: "ads", tone: "rose", title: "What Instagram thinks you are", big: odd[0], text: "Someone is paying to reach you because of this.", tags: { label: "Also on file", list: odd.slice(1).filter((x) => x.length < 40).slice(0, 7) },
    note: "From the interests in your export, without the technical and personal ones." });
  else if (s.tags.length > 2) out.push({ id: "into", tone: "rose", title: all ? "What you're into" : `What you were into in ${s.year}`, big: `#${tag[0]}`, text: `On ${plural(tag[1], "post")} you liked or saved.`, list: s.tags.slice(1, 6).map(([x, c]) => [`#${x}`, fmt(c), c / tag[1]]), note: "" });
  else if (s.emoji.length > 2) out.push({ id: "emoji", tone: "rose", title: all ? "Your emoji" : `Your emoji of ${s.year}`, big: emoji[0], text: `Used ${plural(emoji[1], "time")} in your messages and reactions.`, list: s.emoji.slice(1, 6).map(([x, c]) => [x, fmt(c), c / emoji[1]]), note: "" });

  // 6. Reality check: the full counts, and on a year's slide what that year added to them. An export lists who follows
  // you today and when each of them started, so a year's numbers are those who arrived then and are still here.
  if (social?.rows && !all) {
    const { followers, following } = social.rows, inYear = (rows) => (rows || []).filter(([, t]) => t && new Date(t * 1000).getFullYear() === s.year);
    const gained = inYear(followers), followed = inYear(following), back = followers && new Set(followers.map(([u]) => u));
    const notBack = back && following ? followed.filter(([u]) => !back.has(u)).length : null;
    out.push({ id: "reality", tone: "ink", title: `Reality check, ${s.year}`, big: followers ? `+${fmt(gained.length)}` : `+${fmt(followed.length)}`,
      text: followers ? `${gained.length === 1 ? "follower" : "followers"} from ${s.year} still with you.` : `${followed.length === 1 ? "account" : "accounts"} you followed in ${s.year} and still do.`,
      stats: [followers && ["Followers", fmt(followers.length)], following && ["Following", fmt(following.length)], social.notBack !== null && ["Not following back", fmt(social.notBack)], social.lost !== null && ["Unfollowed you", fmt(social.lost)]].filter(Boolean),
      list: [following && [`You followed in ${s.year}`, fmt(followed.length)], notBack !== null && ["Of those, not following back", fmt(notBack)]].filter(Boolean),
      note: social.lost !== null ? `Unfollows are counted since your export of ${social.since}.` : "" });
  } else if (social) {
    const { followers, following, notBack, lost, since } = social;
    const joke = notBack === null ? "" : notBack === 0 ? "Everyone you follow follows you back. Suspicious, honestly." : `${plural(notBack, "account")} you follow ${notBack === 1 ? "doesn't" : "don't"} follow you back. Not that anyone's counting.`;
    const ratio = followers && following ? followers / following : null;
    out.push({ id: "reality", tone: "ink", title: "Reality check", big: ratio === null ? fmt(followers ?? following) : ratio >= 1 ? "In demand" : ratio >= .75 ? "Well balanced" : "Generous follower", text: joke,
      stats: [followers !== null && ["Followers", fmt(followers)], following !== null && ["Following", fmt(following)], notBack !== null && ["Not following back", fmt(notBack)], lost !== null ? ["Unfollowed you", fmt(lost)] : n("followers") > 0 && !all ? [`Joined in ${s.year}`, fmt(n("followers"))] : null].filter(Boolean),
      note: lost > 0 ? `${lost === 1 ? "That one" : `Those ${fmt(lost)}`} left since ${since}. Their loss.` : lost === 0 ? `Nobody left since ${since}. Loyal crowd.` : "Open another export later to see who leaves." });
  }

  // 7 and 8. Archetype and summary
  if (s.total) {
    const a = archetype(s), who = s.closest.length ? lead(s.closest)[0].name : g?.title;
    out.push({ id: "archetype", tone: "plum", title: "Your Instagram archetype", big: a.name, text: a.line, badge: a.badge, note: a.why });
    // Two tiles a row: an odd one out gets a neighbor, unless its text needs the whole row.
    const even = (tiles) => { const last = tiles[tiles.length - 1]; if (tiles.length % 2 === 0 && [...String(last[1])].length <= 16 && s.streak.days > 1) tiles.push(["Longest streak", plural(s.streak.days, "day")]); return tiles; };
    out.push({ id: "end", tone: "ink", title: all ? "My Instagram, all time" : `My ${s.year} on Instagram`, badge: a.badge, bento: even([["Archetype", a.name], ["Interactions", compact(s.total)], ["Peak hour", hourName(s.hour)],
      who && ["Inner circle", nm(who)], s.supported[0] && ["Top account", nm(`@${s.supported[0].name}`)], s.binge && ["Biggest binge", month(s.binge[0])], social?.followers ? ["Followers", !all && n("followers") > 0 ? `${fmt(social.followers)} (+${fmt(n("followers"))})` : fmt(social.followers)] : ["Active days", fmt(s.active)], odd.length > 2 ? ["Instagram thinks", odd[0]] : s.tags.length > 2 ? ["Into", `#${tag[0]}`] : emoji && ["Top emoji", emoji[0]]].filter(Boolean)) });
  }
  return out;
}

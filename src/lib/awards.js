// Who's who in your chats: a best friend, a few awards, how you text, and a guess at a crush. Worked out from what you
// and the other person actually did, and only when there's enough of it to mean something.

const share = (a, b) => (b ? a / b : 0);
const best = (list, score, ok = () => true) => list.filter(ok).map((p) => [p, score(p)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || String(a[0].key).localeCompare(String(b[0].key)))[0]?.[0] || null;
const percent = (x) => `${Math.round(x * 100)}%`;
const n = (x) => x.toLocaleString("en-US");
const hours = (s) => (s >= 3600 ? `${n(Math.round(s / 3600))} hours` : `${Math.round(s / 60)} minutes`);

/** How much of the effort in a chat was yours: {score, why}, or null if it doesn't lean your way. */
function leaning(p) {
  const starts = p.iStart + p.theyStart;
  if (p.both < 100 || p.days < 14 || starts < 8) return null;
  const began = p.iStart / starts, sent = p.sent / p.both, quicker = p.myReplies >= 10 && p.theirReplies >= 10 ? p.myQuick / p.myReplies - p.theirQuick / p.theirReplies : 0;
  const score = (began - .5) * 2 + (sent - .5) * 2 + quicker + share(p.late, p.both) * .5;
  if (began <= .5 || score < .25) return null;
  const why = [`Started ${percent(began)} of chats`, sent > .5 && `sent ${percent(sent)} of messages`, quicker > .1 && "replied faster"].filter(Boolean);
  return { score: score * Math.log10(p.both), why: `${why.length > 1 ? `${why.slice(0, -1).join(", ")} and ${why.at(-1)}` : why[0]}.`, began, sent };
}

/**
 * From one period's totals: {best, list, crush, peek, style}. Each person is {id, title, key, name, why}.
 *   before: the year before    mutual: usernames that follow you and are followed    blocked: usernames you blocked
 *   skip: keys and usernames the visitor left out
 */
export function awards(s, { before = null, mutual = null, blocked = [], skip = new Set() } = {}) {
  const people = s.closest.filter((p) => !p.gone && p.key && !skip.has(p.key)), all = s.year === "all";
  // One award each, so the list isn't the same name over and over.
  const taken = new Set();
  const give = (id, title, score, ok, why) => { const p = best(people, score, (x) => !taken.has(x.key) && ok(x)); if (!p) return null; taken.add(p.key); return { id, title, key: p.key, name: p.name, why: why(p) }; };

  const friend = give("best", "Best friend", (p) => p.days * share(Math.min(p.sent, p.received), Math.max(p.sent, p.received)) + p.reactions * .1 + p.calls / 600, (p) => p.both >= 30 && p.days >= 10,
    (p) => `You talked on ${n(p.days)} days: ${n(p.sent)} messages from you, ${n(p.received)} from them.`);
  const known = before && new Set(before.closest.map((p) => p.key));
  const list = [
    give("reels", "Reel dealer", (p) => p.reels, (p) => p.reels >= 10, (p) => `Sent you ${n(p.reels)} reels.`),
    give("night", "3 AM friend", (p) => p.late, (p) => p.late >= 30, (p) => `${n(p.late)} messages between midnight and 5 AM.`),
    give("calls", "Call buddy", (p) => p.calls, (p) => p.calls >= 600, (p) => `${hours(p.calls)} on calls, the longest ${hours(p.longest)}.`),
    all && give("ride", "Ride or die", (p) => p.both, (p) => p.years >= 3, (p) => `Talking in ${p.years} different years.`),
    !all && known && give("new", "New this year", (p) => p.both, (p) => p.both >= 50 && !known.has(p.key), (p) => `${n(p.both)} messages, and none the year before.`),
    give("comeback", "Comeback", (p) => p.back, (p) => p.silence >= 90 && p.back >= 20, (p) => `Quiet for ${p.silence} days, then ${n(p.back)} more messages.`),
  ].filter(Boolean);

  const lean = new Map(people.map((p) => [p.key, leaning(p)]));
  const crush = best(people, (p) => lean.get(p.key)?.score || 0, (p) => p.key !== friend?.key);

  // The export names chats by display name and searches by username, so this is kept apart from the chats. Only people
  // who follow you back count, which leaves out the creators and celebrities everyone looks up.
  const given = new Map(s.supported.map((g) => [g.name, g])), no = new Set(blocked);
  const seen = s.looked.filter(([u, times]) => times >= 3 && mutual?.has(u) && !no.has(u) && !skip.has(u))
    .map(([u, times]) => ({ name: u, times, score: times * 3 + (given.get(u)?.total || 0) * .2 })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))[0];

  const sum = (k) => people.reduce((t, p) => t + p[k], 0), replies = sum("myReplies"), starts = sum("iStart") + sum("theyStart");
  const fastest = best(people, (p) => share(p.myQuick, p.myReplies), (p) => p.myReplies >= 20);
  const style = replies >= 50 && starts >= 10 ? { quick: sum("myQuick") / replies, started: sum("iStart") / starts, doubles: sum("double"), fastest: fastest && { key: fastest.key, name: fastest.name } } : null;

  return {
    best: friend, list, crush: crush && { id: "crush", title: "Secret crush", key: crush.key, name: crush.name, why: lean.get(crush.key).why, began: lean.get(crush.key).began, sent: lean.get(crush.key).sent },
    peek: seen ? { name: seen.name, why: `Searched ${n(seen.times)} times.` } : null, style,
  };
}

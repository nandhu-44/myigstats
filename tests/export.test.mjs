// Tests for reading Instagram data exports (src/lib/archive.js, zip.js and export-lib.js), which run in the browser.
import assert from "node:assert";
import { crc32, deflateRawSync } from "node:zlib";
import { test } from "node:test";
import { accountOf, combine, duration, fixAll, fixText, headline, loadAccount, loadDataset, loadMonth, loadThread, finishScan, normalizePath, openArchive, scanArchive, scanFiles, shareOut, sectionOf, threadDetails, toRecords, toSeconds, walk } from "../src/lib/archive.js";
import { analyze, compare, parseConnections, sameLists, usernameFromHref } from "../src/lib/export-lib.js";
import { createHandlers } from "../api/visit.mjs";
import { pageOnly } from "../src/lib/analytics.js";
import { demoExport } from "../src/lib/demo.js";
import { archetype, finishGather, gather, gatherPart, wordsIn, HIDDEN, hideName, kindOfList, oddest, pieces, shareJobs, slides, trim } from "../src/lib/wrapped.js";
import { awards } from "../src/lib/awards.js";
import { plain } from "../src/lib/format.js";
import { shades } from "../src/lib/shades.js";
import { facets, highlight, monthsIn, narrow, searchAll, terms } from "../src/lib/search.js";
import { audience, fame, personFilters, readWiki, sortPeople } from "../src/lib/accounts.js";
import { cell, recordsCsv, threadText } from "../src/lib/download.js";
import { listZip, makeZip, safePath } from "../src/lib/zip.js";

const file = (name, data) => new File([data], name);
const scan = async (...files) => scanArchive(await openArchive(files));
/** Text the way Meta writes it: each UTF-8 byte as its own character. */
const mangled = (s) => Buffer.from(s, "utf8").toString("latin1");

/** Builds a ZIP with the given {name: string} files, deflated, the way Meta's export is packed. */
function zip(files, date = new Date(2026, 11, 4, 10, 30, 0)) {
  const enc = new TextEncoder();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), raw = enc.encode(text), data = deflateRawSync(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(n.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, data);
    centrals.push(ch, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

const entry = (value, ts, extra = {}) => ({ title: "", media_list_attachments: [],
  string_list_data: [{ href: `https://www.instagram.com/${value}`, value, timestamp: ts }], ...extra });

const FOLLOWERS = JSON.stringify([entry("alice", 1700000300), entry("Bob", 1700000200), entry("carol", 1700000100)]);
// Newer following.json: the username is in title and the href uses /_u/.
const FOLLOWING = JSON.stringify({ relationships_following: [
  { title: "bob", string_list_data: [{ href: "https://www.instagram.com/_u/bob", timestamp: 1690000000 }] },
  { title: "dave", string_list_data: [{ href: "https://www.instagram.com/_u/dave", timestamp: 1695000000 }] },
  { title: "erin", string_list_data: [{ href: "https://www.instagram.com/_u/erin", timestamp: 1699000000 }] },
] });

test("usernames come from value, title or the profile link", () => {
  assert.strictEqual(usernameFromHref("https://www.instagram.com/_u/some.one"), "some.one");
  assert.strictEqual(usernameFromHref("https://www.instagram.com/Some_One/"), "some_one");
  assert.strictEqual(usernameFromHref("https://evil.example/someone"), null);
  const rows = parseConnections({ relationships_followers: [
    { string_list_data: [{ href: "https://www.instagram.com/from.href", timestamp: 5 }] },
    { title: "<script>", string_list_data: [{ value: "not a name!" }] },
  ] });
  assert.deepStrictEqual(rows, [["from.href", 5]]);
});

test("a ZIP export is read: followers across files, following, and the export date", async () => {
  const bytes = zip({
    "connections/followers_and_following/followers_1.json": FOLLOWERS,
    "connections/followers_and_following/followers_2.json": JSON.stringify([entry("frank", 1700000400)]),
    "connections/followers_and_following/following.json": FOLLOWING,
    "connections/followers_and_following/following_hashtags.json": "[]",
    "your_instagram_activity/media/posts_1.json": "not json at all",
  });
  assert.strictEqual((await listZip(new Blob([bytes]))).length, 5);
  const a = await scan(file("instagram-me.zip", bytes)), r = a.connections;
  assert.deepStrictEqual(r.followers.map(([u]) => u).sort(), ["alice", "bob", "carol", "frank"]);
  assert.deepStrictEqual(r.following.map(([u]) => u), ["bob", "dave", "erin"]);
  assert.strictEqual(a.exportedAt.getFullYear(), 2026);
  assert.ok(r.hasFollowers && r.hasFollowing);
  // One unreadable file is reported and doesn't stop the rest.
  assert.deepStrictEqual(a.problems.map((p) => p.path), ["your_instagram_activity/media/posts_1.json"]);
});

test("loose files work, and HTML, unrelated or cut-off files get a clear message", async () => {
  const a = await scan(file("followers_1.json", FOLLOWERS));
  assert.strictEqual(a.connections.followers.length, 3);
  assert.strictEqual(a.connections.hasFollowing, false);
  await assert.rejects(scan(file("x.zip", zip({ "connections/followers_and_following/followers_1.html": "<html>" }))), /HTML format/);
  await assert.rejects(scan(file("x.zip", zip({ "notes.txt": "hi" }))), /no Instagram data/);
  const whole = zip({ "followers_1.json": FOLLOWERS });
  await assert.rejects(scan(file("x.zip", whole.subarray(0, whole.length - 30))), /incomplete/);
});

test("ZIP64 archives are listed and read without loading them whole", async () => {
  // A ZIP64 file with its data 5 GB in, served by a stand-in for a File that records what is read.
  const GB = 2 ** 30, name = Buffer.from("your_instagram_activity/likes/liked_posts.json"), body = Buffer.from("[]"), at = 5 * GB;
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46 + name.length + 12);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt32LE(2, 20); cd.writeUInt32LE(2, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt16LE(12, 30); cd.writeUInt32LE(0xffffffff, 42);
  name.copy(cd, 46); cd.writeUInt16LE(1, 46 + name.length); cd.writeUInt16LE(8, 48 + name.length); cd.writeBigUInt64LE(BigInt(at), 50 + name.length);
  const cdAt = at + 30 + name.length + body.length, end64At = cdAt + cd.length;
  const end64 = Buffer.alloc(56); end64.writeUInt32LE(0x06064b50, 0); end64.writeBigUInt64LE(1n, 32); end64.writeBigUInt64LE(BigInt(cd.length), 40); end64.writeBigUInt64LE(BigInt(cdAt), 48);
  const loc = Buffer.alloc(20); loc.writeUInt32LE(0x07064b50, 0); loc.writeBigUInt64LE(BigInt(end64At), 8);
  const end = Buffer.alloc(22, 0xff); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 20);
  const tail = Buffer.concat([local, name, body, cd, end64, loc, end]);
  let read = 0;
  const big = { name: "big.zip", size: at + tail.length, slice(s, e) {
    const n = e - s; read += n;
    const out = Buffer.alloc(n);
    if (e > at) tail.copy(out, Math.max(0, at - s), Math.max(0, s - at), e - at);
    return new Blob([out]);
  } };
  const [e] = (await openArchive([big])).values();
  assert.strictEqual(await (await e.blob()).text(), "[]");
  assert.ok(read < 100_000, `read ${read} bytes`);
});

test("text, dates and paths are cleaned up", () => {
  assert.strictEqual(fixText(mangled("café 😀")), "café 😀");
  assert.strictEqual(fixText("already café 😀"), "already café 😀");
  assert.strictEqual(fixText("caf\xe9"), "caf\xe9");
  assert.deepStrictEqual([1700000000, 1700000000000, 1700000000000000, 0, "x", 42].map(toSeconds), [1700000000, 1700000000, 1700000000, null, null, null]);
  assert.strictEqual(normalizePath("instagram-me-2026/your_instagram_activity/media/posts_1.json"), "your_instagram_activity/media/posts_1.json");
  assert.strictEqual(normalizePath("media/posts/202401/1.jpg"), "media/posts/202401/1.jpg");
});

test("every JSON shape Meta uses becomes a record", () => {
  const [like] = toRecords({ likes_media_likes: [{ title: "alice", string_list_data: [{ href: "https://www.instagram.com/p/1/", value: mangled("👍"), timestamp: 1700000000 }] }] });
  assert.deepStrictEqual([like.title, like.when, like.href, like.fields[0].value], ["alice", 1700000000, "https://www.instagram.com/p/1/", "👍"]);

  const [comment] = toRecords([{ media_list_data: [], string_map_data: { Comment: { value: "nice" }, "Media Owner": { value: "bob" }, Time: { timestamp: 1700000001 } } }]);
  assert.strictEqual(comment.when, 1700000001);
  assert.deepStrictEqual([headline(comment).text, headline(comment).fields.map((f) => `${f.label}=${f.value}`)], ["nice", ["Media Owner=bob"]]);

  const [labelled] = toRecords([{ timestamp: 1700000002, media: [], fbid: "9", label_values: [
    { label: "URL", value: "https://www.instagram.com/p/2/", href: "https://www.instagram.com/p/2/" },
    { title: "Owner", dict: [{ title: "", dict: [{ label: "Name", value: "Carol C" }, { label: "Username", value: "carol" }] }] }] }]);
  assert.strictEqual(labelled.when, 1700000002);
  assert.deepStrictEqual(labelled.fields.map((f) => f.label), ["URL", "Name", "Username"]);

  const [post] = toRecords([{ title: "Trip", creation_timestamp: 1700000003, media: [{ uri: "media/posts/1.jpg", creation_timestamp: 1700000003, title: "" }, { uri: "media/posts/2.mp4", title: "" }] }]);
  assert.deepStrictEqual([post.title, post.media.length], ["Trip", 2]);
  const [story] = toRecords({ ig_stories: [{ uri: "media/stories/1.jpg", creation_timestamp: 1700000004, title: "Hi", media_metadata: { photo_metadata: { exif_data: [{ iso: 100 }] } } }] });
  assert.deepStrictEqual([story.title, story.media.length, story.when, story.fields[0].value], ["Hi", 1, 1700000004, "100"]);

  // Unknown layouts still show up, and unsafe links are never turned into links.
  const [odd] = toRecords({ something_new: { nested: { favorite_color: "teal", link: "javascript:alert(1)" } } });
  assert.deepStrictEqual(odd.fields.map((f) => [f.label, f.value, f.href]), [["Favorite color", "teal", null], ["Link", "javascript:alert(1)", null]]);
});

test("files go to the right section, wherever they are", () => {
  const cases = { "your_instagram_activity/messages/secret_conversations.json": "messages", "your_instagram_activity/media/stories.json": "content", "your_instagram_activity/likes/liked_posts.json": "activity",
    "connections/followers_and_following/blocked_profiles.json": "followers", "logged_information/recent_searches/word_or_phrase_searches.json": "searches", "ads_information/ads_and_topics/ads_viewed.json": "ads",
    "preferences/your_topics/your_topics.json": "ads", "security_and_login_information/login_and_profile_creation/login_activity.json": "account", "personal_information/device_information/devices.json": "account",
    "liked_posts.json": "activity", "brand_new/thing.json": "other" };
  for (const [path, section] of Object.entries(cases)) assert.strictEqual(sectionOf(path), section, path);
});

test("a full export: conversations, counts, profile and contents on demand", async () => {
  const msg = (sender_name, sec, content, more = {}) => ({ sender_name, timestamp_ms: sec * 1000, content, ...more });
  const thread = (names, messages) => JSON.stringify({ participants: names.map((name) => ({ name })), messages, title: names[0] });
  const inbox = "instagram-me/your_instagram_activity/messages/inbox";
  const a = await scan(file("part1.zip", zip({
    [`${inbox}/zoe_1/message_1.json`]: thread([mangled("Zoë"), "Me"], [msg("Me", 1700000300, mangled("ok 👍"), { reactions: [{ reaction: mangled("❤"), actor: mangled("Zoë") }] }), msg(mangled("Zoë"), 1700000200, "photo", { photos: [{ uri: "your_instagram_activity/messages/inbox/zoe_1/photos/1.jpg" }] })]),
    [`${inbox}/zoe_1/message_2.json`]: thread([mangled("Zoë"), "Me"], [msg("Me", 1600000000, "first")]),
    [`${inbox}/ann_2/message_1.json`]: thread(["Ann", "Me"], [msg("Ann", 1650000000, "hello")]),
    "instagram-me/personal_information/personal_information/personal_information.json": JSON.stringify({ profile_user: [{ string_map_data: { Username: { value: "me.me" }, Name: { value: "Me" }, "Private Account": { value: "True" } } }] }),
  })), file("part2.zip", zip({
    "instagram-me/your_instagram_activity/messages/inbox/zoe_1/photos/1.jpg": "jpg",
    "instagram-me/your_instagram_activity/likes/liked_posts.json": JSON.stringify([entry("x", 1700000000, { title: "alice" }), entry("x", 1690000000, { title: "alice" }), entry("x", 1700000500, { title: "bob" })]),
  })));
  assert.deepStrictEqual([a.me, a.profile.username, a.media], ["Me", "me.me", 1]);
  assert.deepStrictEqual(a.threads.map((t) => [t.title, t.count]), [["Zoë", 3], ["Ann", 1]]);
  assert.strictEqual(a.threads[0].senders.get("Me"), 2);
  assert.deepStrictEqual(a.likedAccounts, [["alice", 2], ["bob", 1]]);

  const messages = await loadThread(a, a.threads[0]);
  assert.deepStrictEqual(messages.map((m) => m.text), ["first", "photo", "ok 👍"]);
  assert.deepStrictEqual([messages[1].media.length, messages[2].reactions[0].by], [1, "Zoë"]);
  const likes = a.datasets.find((d) => d.name === "Liked posts");
  assert.deepStrictEqual((await loadDataset(a, likes)).map((r) => r.when), [1700000500, 1700000000, 1690000000]);
});

test("analysis finds who doesn't follow back and fans, newest first", async () => {
  const bytes = zip({ "followers_1.json": FOLLOWERS, "following.json": FOLLOWING });
  const a = analyze((await scan(file("e.zip", bytes))).connections);
  assert.strictEqual(a.followers, 3);
  assert.strictEqual(a.mutual, 1);
  assert.deepStrictEqual(a.notFollowingBack.map(([u]) => u), ["erin", "dave"]);
  assert.deepStrictEqual(a.fans.map(([u]) => u), ["alice", "carol"]);
});

test("two exports show who followed and unfollowed in between", () => {
  const older = { followers: [["alice", 1], ["bob", 2], ["carol", 3]], following: [["bob", 1], ["dave", 2]] };
  const newer = { followers: [["bob", 2], ["carol", 3], ["gina", 9]], following: [["bob", 1], ["erin", 5]] };
  assert.deepStrictEqual(compare(older, newer), { gained: ["gina"], lost: ["alice"], startedFollowing: ["erin"], stoppedFollowing: ["dave"] });
  assert.strictEqual(sameLists(older, { followers: [["carol", 0], ["alice", 0], ["bob", 0]], following: [["dave", 0], ["bob", 0]] }), true);
  assert.strictEqual(sameLists(older, newer), false);
});

test("a downloaded ZIP holds the same files, from ZIPs and loose files alike", async () => {
  const text = "hello ".repeat(500);
  const entries = await openArchive([file("e.zip", zip({ "media/posts/1.jpg": text, "followers_1.json": "[]" })), file("notes é.txt", "loose")]);
  const packed = await makeZip([...entries.values()]);
  const again = await openArchive([new File([packed], "again.zip")]);
  assert.deepStrictEqual([...again.keys()], [...entries.keys()]);
  assert.strictEqual(await (await again.get("media/posts/1.jpg").blob()).text(), text);
  const list = await listZip(packed);
  assert.deepStrictEqual(list.map((f) => f.method), [8, 8, 0]);
  assert.strictEqual(list[2].crc, crc32("loose"));
  assert.strictEqual(list[0].modified.getFullYear(), 2026);
});

test("CSV cells are quoted, and can't run as formulas", () => {
  assert.deepStrictEqual(['a"b', "x,y", "=1+1", -5, null].map(cell), ['"a""b"', '"x,y"', "'=1+1", "-5", ""]);
  const csv = recordsCsv(toRecords([{ string_map_data: { Comment: { value: "hi" }, Time: { timestamp: 1700000000 } } }]));
  assert.strictEqual(csv, "Title,Date (UTC),Link,Media files,Comment\r\n,2023-11-14T22:13:20.000Z,,,hi");
});

test("days, streaks, months and conversation details", async () => {
  const at = (d, h = 12) => new Date(2026, 4, d, h).getTime();
  const m = (sender_name, ms, content, more) => ({ sender_name, timestamp_ms: ms, content, ...more });
  const a = await scan(file("e.zip", zip({
    "your_instagram_activity/messages/inbox/x_1/message_1.json": JSON.stringify({ participants: [{ name: "X" }, { name: "Me" }], title: "X", messages: [
      m("X", at(9), "see https://example.com/a", { reactions: [{ reaction: "+", actor: "Me" }] }), m("Me", at(3, 9), "two words", { photos: [{ uri: "p.jpg" }] }), m("X", at(2), "call", { call_duration: 65 }), m("Me", at(1), "hi"), m("X", at(1), "yo")] }),
    "your_instagram_activity/likes/liked_posts.json": JSON.stringify([entry("x", at(2) / 1000, { title: "alice" }), entry("x", new Date(2025, 0, 1).getTime() / 1000, { title: "bob" })]),
  })));
  const c = combine(a.threads);
  assert.deepStrictEqual([c.count, c.days.size, c.streak.days, c.busiest[1], c.hours.reduce((x, y) => x + y)], [5, 4, 3, 2, 5]);
  assert.deepStrictEqual([a.threads[0].kinds.calls, a.threads[0].kinds.callSeconds, duration(65)], [1, 65, "1 min 5 s"]);
  const messages = await loadThread(a, a.threads[0]), d = threadDetails(messages);
  assert.deepStrictEqual([d.media.length, d.links.map((l) => l.href), d.people.find((p) => p.name === "Me").reactions], [1, ["https://example.com/a"], 1]);
  assert.match(threadText(messages).split("\n")[2], /^\[May 2, 2026.*\] X: call$/);
  assert.deepStrictEqual((await loadMonth(a, 2026 * 12 + 4)).map((e) => e.record.title), ["alice"]);
});

test("people lookup: Wikidata rows, fame and sorting", () => {
  const row = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
  const item = (id) => `http://www.wikidata.org/entity/${id}`;
  const base = { u: "star", item: item("Q1"), itemLabel: "A Star", itemDescription: "singer", links: "40", human: "true" };
  const w = readWiki([row({ ...base, n: "100", when: "2020-01-01T00:00:00Z" }), row({ ...base, mark: item("Q28378282"), n: "300", when: "2024-01-01T00:00:00Z" }),
    row({ ...base, item: item("Q2"), itemLabel: "Star Ltd", links: "2", human: "false" }), row({ u: "shop", item: item("Q3"), itemLabel: "Q3", links: "0", human: "false" })]);
  assert.deepStrictEqual([w.star.name, w.star.verified, w.star.followers, w.star.asOf], ["A Star", true, 300, "2024-01-01"]);
  assert.strictEqual(w.shop.name, "@shop");
  const known = { star: { wiki: w.star, wikiAt: Date.now() }, shop: { wiki: w.shop, wikiAt: Date.now() }, small: { wiki: null, wikiAt: Date.now() } };
  assert.deepStrictEqual(["star", "shop", "small", "nobody"].map((u) => fame(known[u])?.label), ["Celebrity", "Well-known name", undefined, undefined]);
  assert.strictEqual(audience(known.star), 300);
  const rows = [["small", 4], ["star", 3], ["nobody", 2], ["shop", 1]], names = (by) => sortPeople(rows, known, by).map(([u]) => u);
  assert.deepStrictEqual(names("fame"), ["star", "shop", "small", "nobody"]);
  assert.deepStrictEqual(names("old"), ["shop", "nobody", "star", "small"]);
  assert.deepStrictEqual(names("name"), ["nobody", "shop", "small", "star"]);
  assert.deepStrictEqual(personFilters(rows, known).map((f) => [f.id, f.count]), [["all", 4], ["known", 2], ["verified", 1], ["rest", 1]]);
});

test("lists: search, filters and order", () => {
  const at = (y, m) => new Date(y, m - 1, 5, 12).getTime() / 1000;
  const r = (title, when, user, uri) => ({ title, when, href: null, group: "", fields: user ? [{ label: "Username", value: user }] : [], media: uri ? [{ uri, title: "" }] : [] });
  const list = [r("Zoë's café", at(2026, 5), "a.one", "x.jpg"), r("beach day", at(2026, 2), "b.two", "y.mp4"), r("Another", at(2020, 1), "b.two"), r("undated", null)];
  const got = (o) => narrow(list, o).map((x) => x.title);
  assert.deepStrictEqual(terms('Zoë "big  day" x'), ["zoe", "big  day", "x"]);
  assert.deepStrictEqual(got({ query: "cafe ZOE" }), ["Zoë's café"]);
  assert.deepStrictEqual(got({ year: 2026 }), ["Zoë's café", "beach day"]);
  assert.deepStrictEqual(got({ year: 2026, month: 2026 * 12 + 1 }), ["beach day"]);
  assert.deepStrictEqual(got({ type: "text" }), ["Another", "undated"]);
  assert.deepStrictEqual(got({ account: "b.two" }), ["beach day", "Another"]);
  assert.deepStrictEqual(got({ sort: "old" }), ["Another", "beach day", "Zoë's café", "undated"]);
  assert.deepStrictEqual(got({ sort: "name" }), ["Another", "beach day", "undated", "Zoë's café"]);
  assert.deepStrictEqual(got({ sort: "account" }).slice(0, 2), ["beach day", "Another"]);
  assert.deepStrictEqual(facets(list).accounts[0], ["b.two", 2]);
  assert.deepStrictEqual(facets(list).years, [2026, 2020]);
  assert.deepStrictEqual(monthsIn(list, 2026), [2026 * 12 + 4, 2026 * 12 + 1]);
  assert.deepStrictEqual(highlight("A Zoë café", ["zoe"]), [["A ", false], ["Zoë", true], [" café", false]]);
});

test("searching everything finds messages and records", async () => {
  const a = await scan(file("messages/inbox/z_1/message_1.json", JSON.stringify({ participants: [{ name: "Z" }], title: "Z", messages: [{ sender_name: "Z", timestamp_ms: 1700000000000, content: "Meet at the Harbour" }, { sender_name: "Z", timestamp_ms: 1700000001000, content: "ok" }] })),
    file("your_instagram_activity/comments/post_comments_1.json", JSON.stringify([{ string_map_data: { Comment: { value: "harbour lights" }, Time: { timestamp: 1700000000 } } }])));
  const found = [];
  await searchAll(a, "harbour", { onFound: (f) => found.push(...f) });
  assert.deepStrictEqual(found.map((f) => (f.thread ? f.thread.title : f.record.fields[0]?.value || f.record.title)).sort(), ["Z", "harbour lights"]);
  const none = [];
  await searchAll(a, "harbour ok", { onFound: (f) => none.push(...f) });
  assert.strictEqual(none.length, 0);
});

test("broken text is repaired piece by piece", () => {
  const name = "ᴄ:/ᴋɪᴛᴇ_ꜱᴛᴜᴅɪᴏ";
  assert.strictEqual(fixText(mangled(name)), name);
  assert.strictEqual(fixText(`${mangled("héllo 😂")} “ok”`), "héllo 😂 “ok”");      // partly broken
  assert.strictEqual(fixText(mangled("so good 😂").slice(0, -1)), "so good ");        // cut in the middle of an emoji
  assert.strictEqual(fixText("\u00ed\u00a0\u00bd\u00ed\u00b8\u0082"), "😂");           // written as two halves
  for (const fine of ["café", "Ünal", "naïve 😂", "മലയാളം", "Ã"]) assert.strictEqual(fixText(fine), fine);
  assert.deepStrictEqual(fixAll({ [mangled("é")]: [mangled("ü"), 1, null] }), { "é": ["ü", 1, null] });
});

test("notes: the text leads, and nothing around it is lost", () => {
  const long = "a long note ".repeat(80).trim();
  const [n] = toRecords([{ timestamp: 1700000000, media: [], label_values: [{ label: "Note", value: mangled(`${long} 🌙`), audience: "Close friends" }, { title: "Owner", dict: [{ title: "", dict: [{ label: "URL", value: "" }, { label: "Name", value: mangled("ᴋɪᴛᴇ") }, { label: "Username", value: "kite" }] }] }] }]);
  assert.strictEqual(headline(n).text, `${long} 🌙`);
  assert.deepStrictEqual(n.fields.map((f) => [f.of, f.label]), [[undefined, "Note"], [undefined, "Audience"], ["Owner", "Name"], ["Owner", "Username"]]);
  assert.strictEqual(narrow([n], { query: "kite" }).length, 1);
});

test("likes on posts and on comments are counted apart, and you aren't ranked", async () => {
  const like = (title) => ({ title, string_list_data: [{ value: "x", href: "https://www.instagram.com/p/1/", timestamp: 1700000000 }] });
  const owner = (label, u) => ({ title: label, dict: [{ title: "", dict: [{ label: "Username", value: u }] }] });
  const a = await scan(
    file("personal_information/personal_information.json", JSON.stringify({ profile_user: [{ string_map_data: { Username: { value: "me.self" } } }] })),
    file("your_instagram_activity/likes/liked_posts.json", JSON.stringify([like("alice"), like("alice"), { timestamp: 1700000001, label_values: [owner("Liked by", "me.self"), owner("Owner", "bob")] }])),
    file("your_instagram_activity/likes/liked_comments.json", JSON.stringify({ likes_comment_likes: [like("me.self"), like("me.self"), like("carol")] })));
  assert.deepStrictEqual([a.likedAccounts, a.likedCommentAccounts], [[["alice", 2], ["bob", 1]], [["carol", 1]]]);
  assert.deepStrictEqual([a.self.likedAccounts, a.self.likedCommentAccounts], [0, 2]);
  const posts = await loadDataset(a, a.datasets.find((d) => d.name === "Liked posts"));
  assert.deepStrictEqual(posts.map(accountOf).sort(), ["alice", "alice", "bob"]);
  assert.strictEqual((await loadAccount(a, "alice")).length, 2);
  assert.strictEqual((await loadAccount(a, "me.self")).filter((f) => f.ds.name === "Liked comments").length, 2);
});

test("wrapped: years, supporters and who you support", async () => {
  const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime(), M = "your_instagram_activity/messages/inbox/";
  const msg = (from, t, more = {}) => ({ sender_name: from, timestamp_ms: t, content: "hi", ...more });
  const chat = (names, messages) => JSON.stringify({ participants: names.map((name) => ({ name })), title: names[0], messages });
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const like = (u, t, link = "p") => ({ title: u, string_list_data: [{ value: "x", href: `https://www.instagram.com/${link}/1/`, timestamp: t / 1000 }] });
  const a = await scan(
    file("personal_information/personal_information.json", JSON.stringify({ profile_user: [{ string_map_data: { Username: { value: "me.self" }, Name: { value: "Me" } } }] })),
    file(`${M}ann_1/message_1.json`, chat(["Ann", "Me"], [...many(30, (i) => msg("Ann", at(2025, 3, 1 + (i % 28)))), ...many(10, (i) => msg("Me", at(2025, 3, 1 + i), { content: "ok 😂😂", reactions: [{ reaction: mangled("❤"), actor: "Ann" }] })), msg("Me", at(2024, 5, 1), { content: "Reacted 😡 to your message" })])),
    file(`${M}bo_1/message_1.json`, chat(["Bo", "Me"], many(5, (i) => msg("Bo", at(2025, 4, 1 + i))))),
    file(`${M}crew_1/message_1.json`, chat(["Crew", "Ann", "Bo", "Me"], [...many(50, () => msg("Bo", at(2025, 6, 1))), msg("Me", at(2025, 6, 1))])),
    file("your_instagram_activity/likes/liked_posts.json", JSON.stringify([...many(25, () => like("zed", at(2025, 7, 2, 23), "reel")), like("me.self", at(2025, 7, 2)), ...many(30, () => like("old.friend", at(2024, 1, 5)))])),
    file("your_instagram_activity/comments/post_comments_1.json", JSON.stringify([{ string_map_data: { Comment: { value: "wow" }, "Media Owner": { value: "zed" }, Time: { timestamp: at(2025, 7, 3) / 1000 } } }])));
  const w = await gather(a), y = w.of.get(2025);
  assert.deepStrictEqual(w.years, [2025, 2024]);
  assert.deepStrictEqual(y.supporters.map((p) => [p.name, p.received, p.reactions]), [["Ann", 30, 10], ["Bo", 5, 0]]);   // group messages aren't to you
  assert.deepStrictEqual(y.supported.map((g) => [g.name, g.total, g.likes, g.comments]), [["zed", 26, 25, 1]]);             // never yourself
  assert.deepStrictEqual(w.of.get(2024).supported.map((g) => g.name), ["old.friend"]);
  assert.strictEqual(w.of.get("all").supported.length, 2);
  assert.deepStrictEqual([y.emoji[0], w.of.get(2024).emoji.length], [["😂", 20], 0]);
  assert.deepStrictEqual([y.counts.sent, y.counts.received, y.hour, y.reels, y.closest[0].name, y.groups[0].title], [11, 85, 23, 25, "Ann", "Crew"]);
  const story = slides(y, { before: w.of.get(2024) }), hidden = JSON.stringify(slides(y, { hide: true }));
  assert.deepStrictEqual(story.map((s) => s.id), ["footprint", "circle", "people", "clock", "holes", "archetype", "end"]);        // no ads or followers in this one
  assert.ok(!/Ann|zed|Crew|Bo\b/.test(hidden));
  assert.deepStrictEqual([hideName("@zed"), hideName("Ann"), hideName("A much longer name")], [`@${HIDDEN}`, HIDDEN, HIDDEN]);
  assert.strictEqual(kindOfList({ key: "x/likes/liked_comments", section: "activity" }), "commentLikes");
  assert.deepStrictEqual([0, 1, 5, 9].map(shades([0, 1, 5, 9])), [0, 1, 2, 4]);
});

test("visitor counts never include anything from an export", () => {
  for (const url of ["https://x.app/#who/some.friend", "https://x.app/?q=name#messages/inbox%2Ffriend_1/170", "https://x.app/"]) assert.strictEqual(pageOnly({ type: "pageview", url }).url, "https://x.app/");
  assert.strictEqual(pageOnly({ type: "pageview", url: "https://x.app/privacy#a" }).url, "https://x.app/privacy");
});

test("saving usernames: only a username is accepted, and deleted ones stay out until allowed again", async () => {
  const seen = [], out = new Map(), log = [];
  let hits = 0;
  const query = async (text, params) => {
    log.push(params);
    if (/insert into igfs_visit_rate/.test(text)) return [{ hits: ++hits }];
    if (/insert into igfs_visitor/.test(text)) seen.push(params);
    if (/select username/.test(text)) return seen.filter((r) => r[1] === params[0]).map((r) => ({ username: r[0] }));
    if (/delete from igfs_visitor where username/.test(text)) for (let i = seen.length; i--;) if (seen[i][0] === params[0]) seen.splice(i, 1);
    if (/insert into igfs_optout/.test(text)) out.set(params[0], { attempts: 0, in: false });
    const o = out.get(params?.[0]);
    if (/set opted_in_at/.test(text) && o) o.in = true;
    if (/set attempts/.test(text)) return o && !o.in ? [{ attempts: ++o.attempts }] : [];
    return [];
  };
  const h = createHandlers(query), id = "0f8fad5b-d9cb-469f-a165-70867728950e", other = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
  const call = async (method, body, origin = "https://x.app") => { const r = await h[method](new Request("https://x.app/api/visit", { method, headers: { origin, "x-real-ip": "203.0.113.9" }, body: JSON.stringify(body) })); return [r.status, await r.json()]; };
  assert.deepStrictEqual(await call("POST", { username: "me.self", id, messages: ["secret"] }), [200, { ok: true }]);
  await call("POST", { username: "me.self", id: other }); await call("POST", { username: "someone", id: other });
  const sent = JSON.stringify(log);
  assert.ok(!sent.includes("secret") && !sent.includes(id) && !sent.includes("203.0.113.9"));
  for (const bad of [{ username: "no spaces", id }, { username: "x".repeat(31), id }, { username: "ok" }, { username: "ok", id: "1" }, null]) assert.strictEqual((await call("POST", bad))[0], 400);
  assert.strictEqual((await call("POST", { username: "me", id }, "https://evil.example"))[0], 403);

  await call("DELETE", { id });
  assert.deepStrictEqual(seen.map((r) => r[0]), ["someone"]);                       // gone from the other browser too
  assert.ok(out.size === 1 && ![...out.keys()][0].includes("me.self"));             // and only a code is left
  assert.deepStrictEqual((await call("POST", { username: "me.self", id: other }))[1], { blocked: true });
  await call("POST", { username: "me.self", id });
  assert.deepStrictEqual([seen.length, [...out.values()][0].attempts], [1, 2]);
  assert.deepStrictEqual((await call("POST", { username: "me.self", id, optIn: true }))[1], { ok: true });
  assert.deepStrictEqual((await call("POST", { username: "me.self", id }))[1], { ok: true });
  hits = 30;
  assert.strictEqual((await call("POST", { username: "me.self", id }))[0], 429);
});

test("wrapped: deleted accounts aren't one person", async () => {
  const M = "your_instagram_activity/messages/inbox/", t = (i) => new Date(2025, 2, 1 + (i % 28)).getTime();
  const chat = (names, from, n) => JSON.stringify({ participants: names.map((name) => ({ name })), title: names[0], messages: [...Array.from({ length: n }, (_, i) => ({ sender_name: from, timestamp_ms: t(i), content: "hi" })), { sender_name: "Me", timestamp_ms: t(0), content: "yo" }] });
  const G = "Instagram User";
  const a = await scan(file(`${M}instagramuser_11/message_1.json`, chat([G, "Me"], G, 40)), file(`${M}instagramuser_22/message_1.json`, chat([G, "Me"], G, 30)), file(`${M}zoemarin_33/message_1.json`, chat([G, "Me"], G, 20)),
    file(`${M}alex_44/message_1.json`, chat(["Alex", "Me"], "Alex", 25)), file(`${M}alex_55/message_1.json`, chat(["Alex", "Me"], "Alex", 5)));
  assert.deepStrictEqual(a.threads.map((x) => x.title).sort(), ["Alex", "Alex", "Deleted account 1", "Deleted account 2", "zoemarin"]);
  const s = (await gather(a)).of.get(2025);
  assert.deepStrictEqual(s.supporters.map((p) => [p.name, p.received]).map(([n, r]) => [n.replace(/\d/, "#"), r]), [["Deleted account #", 40], ["Deleted account #", 30], ["Alex", 25], ["zoemarin", 20], ["Alex", 5]]);
  const circle = slides(s).find((x) => x.id === "circle");
  assert.strictEqual(circle.big, "Alex");
  assert.match(circle.note, /Not counting 2 deleted accounts/);
});

test("the demo fills every section and every chapter, for every year", async () => {
  const now = Date.UTC(2026, 11, 28), d = demoExport(now), at = (path, part) => Object.assign(file("x", part), { path });
  assert.strictEqual(JSON.stringify(d), JSON.stringify(demoExport(now)));                                            // the same every time
  const a = await scan(...Object.entries(d.files).map(([path, data]) => at(path, JSON.stringify(data))), ...d.images.map((path) => at(path, "x")));
  assert.deepStrictEqual(a.problems, []);
  for (const section of ["content", "followers", "activity", "searches", "ads", "account", "other"]) assert.ok(a.datasets.some((x) => x.section === section && x.count), section);
  assert.ok(a.threads.length > 10 && a.threads.some((t) => t.gone));
  const w = await gather(a), social = { followers: 403, following: 410, notBack: 140, lost: 17, since: "Oct 26" }, all = ["footprint", "circle", "people", "texting", "crush", "clock", "holes", "ads", "reality", "archetype", "end"];
  assert.strictEqual(w.years.length, 7);
  const names = [...new Set([...a.threads.flatMap((t) => [t.title, ...t.people]), ...a.likedAccounts.map(([u]) => u), ...w.of.get("all").searches.map(([t]) => t)])].filter((x) => x !== a.me);
  for (const y of ["all", ...w.years]) {
    const o = { data: w, social, now, before: w.of.get(y - 1) }, open = slides(w.of.get(y), o), hidden = JSON.stringify(slides(w.of.get(y), { ...o, hide: true }));
    // The first year has too little for some of the people slides.
    const optional = (ids) => ids.filter((id) => !["people", "texting", "crush"].includes(id));
    assert.deepStrictEqual(optional(open.map((x) => x.id)), optional(all).map((id) => (id === "ads" && y !== "all" ? "emoji" : id)), String(y));   // a year gets something of its own
    if (y === "all" || y === w.years[0]) assert.deepStrictEqual(open.map((x) => x.id).filter((id) => ["people", "texting", "crush"].includes(id)), ["people", "texting", "crush"]);
    for (const x of open) assert.ok(!/undefined|NaN|null|Infinity/.test(JSON.stringify([x.title, x.big, x.text, x.stats, x.list, x.note, x.bento].filter(Boolean))), `${y} ${x.id}`);
    for (const x of names) assert.ok(!hidden.includes(x), `${x} shows up in ${y} with names hidden`);
  }
  assert.strictEqual(slides(w.of.get("all"), { data: w, now })[0].big, "6 years");
});

test("archetypes follow the numbers, and private interests stay off the card", () => {
  const s = (o) => ({ total: 1000, counts: {}, night: 0, morning: 0, groupShare: 0, made: 0, reels: 0, posts: 1, ...o });
  const name = (o) => archetype(s(o)).name;
  assert.strictEqual(name({ night: .3, reels: 9, counts: { likes: 800, sent: 100 } }), "3 AM Reel Goblin");
  assert.strictEqual(name({ groupShare: .8, counts: { likes: 300, sent: 500 } }), "Group Chat Mayor");
  assert.strictEqual(name({ counts: { likes: 990, sent: 10 } }), "Silent Lurker");
  assert.strictEqual(name({ counts: { likes: 200, sent: 800 } }), "DM Novelist");
  assert.strictEqual(name({ total: 40, counts: { sent: 40 } }), "Silent Lurker");
  assert.ok(archetype(s({ counts: { sent: 800 } })).badge.length === 64);
  assert.deepStrictEqual(oddest(["Coffee", "Mental health awareness", "Owners of one good saucepan", "Christianity", "Recently pregnant", "Train travel", "Facebook access (mobile): all mobile devices", "Relationship status: single", "Education level: Some College (No Degree)", "Potential mobile network or device change"]), ["Owners of one good saucepan", "Train travel", "Coffee"]);
  const slide = { list: [1, 2], tags: { label: "x", list: [1, 2] }, note: "n" };
  assert.strictEqual(pieces(slide), 5);
  assert.deepStrictEqual([1, 3, 5].map((n) => { const t = trim(slide, n); return [t.list.length, t.tags?.list.length ?? 0, t.note]; }), [[1, 2, "n"], [0, 1, "n"], [0, 0, ""]]);
});

test("reading an export in parts, as the workers do, gives the same result as in one go", async () => {
  const { files } = demoExport(Date.UTC(2026, 11, 28)), list = Object.entries(files).map(([path, json]) => Object.assign(new File([JSON.stringify(json)], path.split("/").pop(), { lastModified: 1.7e12 }), { path }));
  const entries = await openArchive(list), one = await scanArchive(entries), lists = shareOut(entries, 3);
  assert.equal(lists.length, 3);
  assert.equal(new Set(lists.flat()).size, lists.flat().length);
  const many = finishScan(entries, structuredClone(await Promise.all(lists.map((paths) => scanFiles(entries, paths)))));
  const plain = (a) => ({ ...a, entries: null, threads: [...a.threads].sort((x, y) => x.key.localeCompare(y.key)) });
  const sorted = (rows) => [...rows].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
  for (const k of ["likedAccounts", "likedCommentAccounts", "commentedAccounts"]) { one[k] = sorted(one[k]); many[k] = sorted(many[k]); }
  assert.deepStrictEqual(plain(many), plain(one));

  const whole = await gather(one), parts = finishGather(structuredClone(await Promise.all(shareJobs(one, 3).map((jobs) => gatherPart(one, jobs)))));
  assert.deepStrictEqual(parts.years, whole.years);
  for (const y of ["all", ...whole.years]) assert.deepStrictEqual(slides(parts.of.get(y), { data: { ...parts, interests: [...parts.interests].sort() } }), slides(whole.of.get(y), { data: { ...whole, interests: [...whole.interests].sort() } }), String(y));
});

test("paths can't lead outside the folder they're unpacked to", async () => {
  for (const [bad, good] of [
    ["../../etc/passwd", "etc/passwd"], ["/etc/passwd", "etc/passwd"], ["..\\..\\Windows\\a.json", "Windows/a.json"],
    ["C:\\Users\\a.json", "Users/a.json"], ["../C:/a.json", "a.json"], ["C:C:evil.json", "evil.json"], ["a/./b/../c.json", "a/b/c.json"],
    [".\0./a.json", "a.json"], [".. /a\x1f\n.json", "a.json"], ["me/../../media/posts/1.jpg", "media/posts/1.jpg"], ["../..", ""],
  ]) assert.strictEqual(normalizePath(bad), good, JSON.stringify(bad));
  // Ordinary names are left alone.
  for (const fine of ["media/posts/202401/été 🌻.jpg", "media/..hidden/a...b.jpg", "messages/inbox/a b_12/message_1.json"]) assert.strictEqual(safePath(fine), fine);
  const raw = async () => ({ data: new Blob(["x"]), method: 0, crc: crc32("x"), size: 1 });
  const packed = await listZip(await makeZip(["../../x.txt", "C:\\y.txt", "..", "ok/z.txt"].map((path) => ({ path, raw }))));
  assert.deepStrictEqual(packed.map((f) => f.name), ["x.txt", "y.txt", "file", "ok/z.txt"]);
  const opened = await openArchive([file("crafted.zip", zip({ "../../connections/a.json": "[]", "..": "[]" }))]);
  assert.deepStrictEqual([...opened.keys()], ["connections/a.json"]);
});

test("a ZIP with impossible numbers in it is refused, not read", async () => {
  const good = zip({ "a.json": "[]" }), end = good.length - 22;
  const broken = (edit) => { const b = Buffer.from(good); edit(b); return listZip(new Blob([b])); };
  assert.strictEqual((await broken(() => {})).length, 1);
  for (const [what, edit] of Object.entries({
    "list past the end": (b) => b.writeUInt32LE(good.length, end + 16),
    "list too long": (b) => b.writeUInt32LE(0x7fffffff, end + 12),
    "more files than fit": (b) => b.writeUInt16LE(60000, end + 10),
    "name past the end": (b) => b.writeUInt16LE(0xffff, b.readUInt32LE(end + 16) + 28),
  })) await assert.rejects(broken(edit), /looks damaged/, what);
  // A file that says its size is in the ZIP64 field, which is too short to hold one, or leaves no room for the second.
  for (const [length, both] of [[4, false], [8, true]]) {
    const cd = Buffer.alloc(46 + 1 + 4 + length); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(1, 28); cd.writeUInt16LE(4 + length, 30);
    cd.writeUInt32LE(0xffffffff, 24); if (both) cd.writeUInt32LE(0xffffffff, 20);
    cd.write("a", 46); cd.writeUInt16LE(1, 47); cd.writeUInt16LE(length, 49);
    const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 10); eocd.writeUInt32LE(cd.length, 12);
    await assert.rejects(listZip(new Blob([cd, eocd])), /looks damaged/);
  }
  // The same in a ZIP64 one. It's refused before anything that size is read.
  const v = Buffer.alloc(56 + 20 + 22); v.writeUInt32LE(0x06064b50, 0); v.writeBigUInt64LE(10n ** 15n, 32); v.writeBigUInt64LE(10n ** 17n, 40);
  v.writeUInt32LE(0x07064b50, 56); v.writeUInt32LE(0x06054b50, 76); v.fill(0xff, 86, 96);
  await assert.rejects(listZip(new Blob([v])), /looks damaged/);
});

test("data nested thousands deep doesn't run out of stack", async () => {
  const nest = (n, inner) => { let v = inner; for (let i = 0; i < n; i++) v = i % 2 ? [v] : { deeper: v }; return v; };
  const found = (n) => { const rec = { title: "", fields: [], media: [] }; walk(nest(n, "here"), "", rec); return rec.fields.map((f) => f.value); };
  assert.deepStrictEqual([found(10), found(64), found(65), found(50000)], [["here"], ["here"], [], []]);
  assert.strictEqual(JSON.stringify(fixAll(nest(50000, "here"))).match(/[^{}\[\]":,]*…/g).length, 1);
  const text = '{"a":'.repeat(20000) + "1" + "}".repeat(20000);
  const a = await scan(file("your_instagram_activity.zip", zip({ "your_instagram_activity/likes/liked_posts.json": text, "connections/followers_and_following/followers_1.json": FOLLOWERS })));
  assert.strictEqual(a.connections.followers.length, 3);
});

test("people lookup: only real entries and https links are kept", () => {
  const row = (o) => Object.fromEntries(Object.entries({ u: "nasa", item: "http://www.wikidata.org/entity/Q23548", links: "9", ...o }).filter(([, v]) => v !== null).map(([k, value]) => [k, { value }]));
  assert.strictEqual(readWiki([row({ article: "https://en.wikipedia.org/wiki/NASA" })]).nasa.url, "https://en.wikipedia.org/wiki/NASA");
  for (const article of ["javascript:alert(1)", "http://example.com/", "data:text/html,x", " https://x.example", null]) assert.strictEqual(readWiki([row({ article })]).nasa.url, "https://www.wikidata.org/wiki/Q23548");
  for (const item of ["http://www.wikidata.org/entity/Q1?x", "http://www.wikidata.org/entity/javascript:1", "Q", null]) assert.deepStrictEqual(readWiki([row({ item })]), {});
});

test("saving usernames: other sites, big requests and made-up addresses", async () => {
  const log = [], random = Math.random, h = createHandlers(async (text, params) => { log.push([text, params]); return /insert into igfs_visit_rate/.test(text) ? [{ hits: 99 }] : []; });
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e", ask = (headers, body = JSON.stringify({ username: "me", id })) => h.POST(new Request("https://x.app/api/visit", { method: "POST", headers: { origin: "https://x.app", ...headers }, body, duplex: "half" }));
  const status = async (...a) => (await ask(...a)).status;
  for (const site of ["cross-site", "same-site", "none"]) assert.strictEqual(await status({ "sec-fetch-site": site }), 403);
  assert.strictEqual(await status({}, JSON.stringify({ username: "me", id, x: "x".repeat(1100) })), 413);
  // The same without a length up front.
  let sent = 0;
  const endless = new ReadableStream({ pull(c) { sent++; c.enqueue(new Uint8Array(400).fill(32)); } });
  assert.strictEqual(await status({}, endless), 413);
  assert.ok(sent < 10 && log.length === 0); // and the database was never asked
  const key = async (headers) => { log.length = 0; await ask(headers); return log.find(([t]) => /insert into igfs_visit_rate/.test(t))[1][0]; };
  const real = await key({ "x-vercel-forwarded-for": "203.0.113.9" });
  assert.strictEqual(await key({ "x-vercel-forwarded-for": "203.0.113.9", "x-forwarded-for": "1.1.1.1" }), real);
  assert.strictEqual(await key({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "1.1.1.1" }), real);
  assert.notStrictEqual(await key({ "x-vercel-forwarded-for": "203.0.113.10" }), real);
  // Old counts are cleared even when the answer is no.
  try { Math.random = () => 0; log.length = 0; assert.strictEqual(await status({ "sec-fetch-site": "same-origin" }), 429); } finally { Math.random = random; }
  assert.ok(log.some(([t]) => /delete from igfs_visit_rate/.test(t)));
});

test("people awards: who gets what, and nothing from too little", async () => {
  const M = "your_instagram_activity/messages/inbox/", H = 3600e3, D = 86400e3, base = new Date(2025, 0, 1, 12).getTime();
  const chat = (name, messages) => file(`${M}${name.toLowerCase()}_1/message_1.json`, JSON.stringify({ participants: [{ name }, { name: "Me" }], title: name, messages }));
  const msg = (from, t, more = {}) => ({ sender_name: from, timestamp_ms: t, content: "hi", ...more });
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
  const a = await scan(
    file("personal_information/personal_information.json", JSON.stringify({ profile_user: [{ string_map_data: { Username: { value: "me.self" }, Name: { value: "Me" } } }] })),
    // Even, every day: the best friend. Bo sends reels and calls.
    chat("Ann", many(60, (i) => [msg("Me", base + i * D), msg("Ann", base + i * D + 60e3)])),
    chat("Bo", [...many(12, (i) => msg("Bo", base + i * D, { share: { link: "https://www.instagram.com/reel/x/" } })), msg("Me", base + 20 * D, { call_duration: 4000, content: "" })]),
    // You start every one and answer at once; they take hours.
    chat("Cy", many(60, (i) => [msg("Me", base + i * D), msg("Me", base + i * D + 400e3), msg("Cy", base + i * D + 2 * H), msg("Me", base + i * D + 2 * H + 60e3)])),
    chat("Dee", [...many(25, (i) => msg("Dee", base + i * D)), ...many(25, (i) => msg("Me", base + (200 + i) * D))]),
    chat("Eve", many(3, (i) => [msg("Me", base + i * D), msg("Eve", base + i * D + H)])));
  const w = await gather(a), y = w.of.get(2025), mutual = new Set(["pal", "blocked.one"]);
  const got = awards({ ...y, looked: [["celebrity", 40], ["blocked.one", 9], ["pal", 4]] }, { mutual, blocked: ["blocked.one"] });
  assert.strictEqual(got.best.name, "Ann");
  assert.deepStrictEqual(got.list.map((x) => [x.id, x.name]), [["reels", "Bo"], ["comeback", "Dee"]]);
  assert.strictEqual(got.crush.name, "Cy");
  assert.match(got.crush.why, /^Started 100% of chats, sent 75% of messages and replied faster\.$/);
  assert.strictEqual(got.peek.name, "pal");                                   // not a stranger, not someone you blocked
  assert.ok(got.style.quick > .5 && got.style.doubles === 60);
  const without = awards(y, { skip: new Set([got.crush.key, got.best.key]) });
  assert.ok(without.best?.name !== "Ann" && without.crush?.name !== "Cy");
  const little = awards({ ...y, closest: y.closest.filter((p) => p.name === "Eve") });
  assert.deepStrictEqual([little.best, little.list, little.crush, little.peek, little.style], [null, [], null, null, null]);
  // Covered until asked for, and covered again when names are hidden.
  const slide = (o) => slides(y, o).find((s) => s.id === "crush");
  assert.ok(slide({}).secret && slide({}).big === HIDDEN && slide({ reveal: true }).big === "Cy" && slide({ reveal: true, hide: true }).big === HIDDEN);
});

test("most used words: yours, without links or filler", async () => {
  assert.deepStrictEqual(wordsIn("I'm SO done, machane!! see https://x.example/a @some.one at 5 pm… പോടാ don’t"), ["machane", "pm", "പോടാ"]);
  const msg = (sender_name, content, i) => ({ sender_name, content, timestamp_ms: new Date(2025, 0, 1, 12, i).getTime() });
  const messages = [...Array.from({ length: 6 }, (_, i) => msg("Me", "scene machane", i)), ...Array.from({ length: 30 }, (_, i) => msg("Ann", "theirs", i)), msg("Me", "rare", 40)];
  const a = await scan(file("personal_information/personal_information.json", JSON.stringify({ profile_user: [{ string_map_data: { Username: { value: "me.self" }, Name: { value: "Me" } } }] })),
    file("your_instagram_activity/messages/inbox/ann_1/message_1.json", JSON.stringify({ participants: [{ name: "Ann" }, { name: "Me" }], title: "Ann", messages })));
  assert.deepStrictEqual((await gather(a)).of.get(2025).words, [["machane", 6], ["scene", 6]]);
});

test("crush slide bars, words covered only when they're names, fancy letters, and longest calls", async () => {
  const msg = (sender_name, content, t) => ({ sender_name, content, timestamp_ms: t }), D = 86400e3, base = new Date(2025, 0, 1, 12).getTime();
  const chat = (name, messages) => file(`your_instagram_activity/messages/inbox/c_${[...name][0].codePointAt(0)}/message_1.json`, JSON.stringify({ participants: [{ name: mangled(name) }, { name: "Me" }], title: mangled(name), messages: messages.map((m) => ({ ...m, sender_name: mangled(m.sender_name) })) }));
  const fancy = "𝓐𝓷𝓾 🅺";
  const a = await scan(file("personal_information/personal_information.json", JSON.stringify({ profile_user: [{ string_map_data: { Username: { value: "me.self" }, Name: { value: "Me" } } }] })),
    chat(fancy, Array.from({ length: 60 }, (_, i) => [msg("Me", "anu machane", base + i * D), msg("Me", "scene", base + i * D + 400e3), msg(fancy, "ok", base + i * D + 3600e3), msg("Me", "machane", base + i * D + 3660e3)]).flat()),
    chat("Bob Stone", Array.from({ length: 30 }, (_, i) => [msg("Me", "stone", base + i * D), msg("Bob Stone", "hey", base + i * D + 60e3)]).flat()));
  const w = await gather(a), y = w.of.get(2025);
  const find = (o, id) => slides(y, o).find((s) => s.id === id);
  const words = find({ hide: true }, "texting").tags.list;
  assert.deepStrictEqual([words.filter((x) => x === HIDDEN).length, words.includes("machane"), words.includes("scene")], [2, true, true]); // "anu" and "stone"
  assert.ok(find({}, "texting").tags.list.includes("anu"));
  const crush = find({ reveal: true }, "crush");
  if (crush) assert.ok(crush.title === "Secret crush" && crush.list[0][0] === "Chats you started" && crush.list[0][2] > .5 && crush.list[1][0] === "Messages you sent");
  assert.ok(crush);
  assert.ok(JSON.stringify(slides(y, { reveal: true })).includes("Anu K") && !JSON.stringify(slides(y, { reveal: true })).includes("𝓐"));
  assert.strictEqual(plain("Ｆｕｌｌ 🄰🅑"), "Full AB");
  // The same person from two threads of reading: the longest call is the longer one, not the two added.
  const person = (calls) => ({ name: "Z", key: "z", sent: 1, received: 1, calls, longest: calls, days: new Map([[20000, 2]]) });
  const part = (calls) => { const year = { ...structuredClone({ year: "all", counts: {} }), days: new Map([[20000, 2]]), months: new Map(), hours: new Uint32Array(168), given: new Map(), people: new Map([["z", person(calls)]]), groups: new Map(), emoji: new Map(), tags: new Map(), searches: new Map(), looked: new Map(), words: new Map(), reels: 0, posts: 0 }; return { of: new Map([["all", year]]), interests: new Set(), signup: null, blocked: new Set() }; };
  const [z] = finishGather([part(900), part(600)]).of.get("all").closest;
  assert.deepStrictEqual([z.calls, z.longest], [1500, 900]);
});

test("followers in a year's Wrapped are that year's, not today's totals", async () => {
  const at = (y) => new Date(y, 5, 1).getTime() / 1000, msg = (t) => ({ sender_name: "Ann", content: "hi", timestamp_ms: t * 1000 });
  const a = await scan(file("your_instagram_activity/messages/inbox/a_1/message_1.json", JSON.stringify({ participants: [{ name: "Ann" }, { name: "Me" }], title: "Ann", messages: [...Array.from({ length: 30 }, () => msg(at(2024))), ...Array.from({ length: 30 }, () => msg(at(2025)))] })));
  const w = await gather(a), social = { followers: 3, following: 2, notBack: 1, lost: 4, since: "May 1", rows: { followers: [["a", at(2024)], ["b", at(2025)], ["c", at(2025)]], following: [["a", at(2024)], ["z", at(2025)]] } };
  const slide = (y) => slides(w.of.get(y), { data: w, social }).find((s) => s.id === "reality");
  assert.deepStrictEqual([slide(2024).big, slide(2025).big], ["+1", "+2"]);
  assert.deepStrictEqual(slide(2025).stats, [["Followers", "3"], ["Following", "2"], ["Not following back", "1"], ["Unfollowed you", "4"]]); // the full counts
  assert.deepStrictEqual(slide(2025).list, [["You followed in 2025", "1"], ["Of those, not following back", "1"]]);
  assert.ok(slide(2025).note.includes("since your export of May 1"));
  assert.strictEqual(slide("all").title, "Reality check");
});

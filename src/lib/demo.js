// A made-up Instagram export for the demo. It's written in Instagram's own file format and goes through the same
// parser as a real one, so what visitors see is what the site really does. Everyone in it is invented. The same day
// always gives the same export.
const DAY = 86400;
const ROOT = "your_instagram_activity/";
export const DEMO_USER = "sample.maya", DEMO_NAME = "Maya Sample";

/** Repeatable randomness (mulberry32). */
function dice(seed) {
  let a = seed;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (n) => Math.floor(next() * n), of: (list) => list[Math.floor(next() * list.length)], often: (list) => list[Math.floor(next() ** 2.4 * list.length)], chance: (p) => next() < p };
}

const FRIENDS = [["Theo Lindqvist", 1500], ["Priya Raman", 900], ["Sam Okafor", 520], ["Lucía Ferrer", 380], ["Jonah Pell", 240], ["Mum 🌻", 210], ["Kenji Arai", 170], ["Amara Diallo", 130], ["Noor Haddad", 90], ["Felix Braun", 70], ["Ivy Chen", 55], ["Marco Vitale", 40], ["Elise Martin", 26], ["Dev Nair", 18]];
const GROUPS = [["Weekend trip 🏔️", ["Theo Lindqvist", "Priya Raman", "Sam Okafor", "Lucía Ferrer"], 780], ["Flat 4B", ["Jonah Pell", "Ivy Chen", "Noor Haddad"], 420], ["Book club (we don't read)", ["Amara Diallo", "Elise Martin", "Priya Raman"], 190]];
const LINES = ["are you awake", "ok this one is so you", "haha stop 😂", "I'm on my way", "did you eat", "look at this dog 😭", "wait what", "train is late again", "yes!! saturday works", "can't, working till 8", "miss you ❤️", "sending it now", "that place was so good 🍜", "no spoilers please", "I just watched 40 reels in a row", "who even has time for this", "let's go back there", "happy birthday!! 🎂", "you left your charger here", "good night 🌙", "ok but why is it 2am", "literally me 😂", "I found the recipe", "what time tomorrow", "call you in 5", "proud of you ❤️", "nooo 😭", "it's raining here", "coffee?", "this song is stuck in my head", "adding it to the list", "you were right, as always"];
const REPLIES = ["haha", "yesss", "ok ok", "😂😂", "on it", "no way", "same", "true", "tell me more", "👀", "deal", "❤️"];
const CREATORS = ["slow.pottery.club", "tiny.kitchen.wins", "night.train.diaries", "dogs.of.the.metro", "one.pan.dinners", "film.grain.daily", "the.plant.hotline", "cabin.floorplans", "sourdough.support", "rainy.bookshops", "map.nerd.corner", "vintage.synth.lab", "city.swims", "bad.haircuts.archive", "noodle.atlas", "moss.appreciation", "two.wheels.north", "sunday.ceramics"];
const FAMOUS = ["nasa", "natgeo"];
const A = ["quiet", "paper", "north", "olive", "velvet", "copper", "little", "winter", "salty", "golden", "lazy", "early", "wild", "plain", "lucky", "mellow"], B = ["harbour", "pigeon", "lantern", "cactus", "biscuit", "tides", "walnut", "comet", "atelier", "garden", "signal", "marble", "otter", "rooftop", "postcard", "thistle"];
const SEARCHES = ["how to fold a fitted sheet", "ramen near me", "moss terrarium", "is it normal for cats to stare", "cabin with a sauna", "film camera under 100", "curtain bangs", "sourdough starter died", "night trains europe", "pottery class", "tiny flat storage", "how to leave a group chat"];
const INTERESTS = ["Competitive dog grooming", "People who prefer mid-range furniture", "Air fryer recipes for one", "Vintage synthesisers", "Moss", "Frequent night-time scrollers", "Scandinavian crime dramas", "Artisanal cheese", "Mechanical keyboards", "Coffee", "Film photography", "Train travel", "House plants", "Open-water swimming", "Pottery", "Stationery", "Noodles", "Second-hand bicycles", "Cats", "Interior design", "Owners of exactly one good saucepan", "Weighted blankets", "Board games", "Houseboats"];
const ADVERTISERS = ["Fold & Co. Furniture", "Nordic Night Trains", "The Moss Shop", "Panhandle Cookware", "Halftone Film Lab", "Kettle Street Coffee", "Loop Bikes", "Quiet Hours Bedding", "Clay Room Studios", "Meridian Maps", "Paper Pigeon Stationery", "Basil Meal Kits"];
const CAPTIONS = ["Three days, one backpack 🏔️", "The good mug", "Sunday, slowly", "Found this door", "First bowl that didn't collapse", "Rain again, worth it", "Dinner for one, plated for four", "Night train north", "New plant, same problems 🌿", "Film came back", "Everyone made it on time for once", "Last swim of the year"];

const nameFor = (d) => `${d.of(A)}.${d.of(B)}${d.chance(.45) ? d.int(90) + 10 : ""}`;

/** The JSON files, as {path: data}, plus the pictures they point to: {files, images: [path], older, exportedAt}. */
export function demoExport(now = Date.now()) {
  const d = dice(20260), end = Math.floor(now / 1000 / DAY) * DAY - DAY, year = new Date(end * 1000).getFullYear(), signup = new Date(year - 6, 2, 14, 19, 42).getTime() / 1000;
  const files = {}, images = [];
  // Busier every year, and mostly in the evening and at night.
  const HOURS = [0, 0, 0, 1, 1, 1, 2, 2, 3, 8, 12, 13, 17, 18, 19, 20, 20, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23];
  const at = (from = signup, to = end) => {
    const day = new Date((from + (to - from) * d.next() ** .62) * 1000);
    if (d.chance(.12)) day.setFullYear(year - 1, 9, 1 + d.int(31)); // one month that got out of hand
    const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), d.of(HOURS), d.int(60), d.int(60)).getTime() / 1000;
    return Math.max(from, Math.min(end, t));
  };
  const link = (kind) => `https://www.instagram.com/${kind}/demo${d.int(1e6).toString(36)}/`;
  const entry = (title, extra = {}) => ({ title, string_list_data: [{ href: extra.href || "", value: extra.value || "", timestamp: extra.at ?? at() }] });
  const picture = (path) => { images.push(path); return path; };
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  // Messages
  const chat = (folder, title, people, total, from) => {
    let begun = from;
    const list = many(total, (i) => {
      // Messages come in conversations of a few, minutes apart.
      if (i % 6 === 0) begun = at(from);
      const mine = d.chance(.52), who = mine ? DEMO_NAME : d.of(people), t = Math.min(end, begun + (i % 6) * (30 + d.int(280))), m = { sender_name: who, timestamp_ms: t * 1000 + d.int(1000) };
      if (i % 61 === 7) { m.photos = [{ uri: picture(`${ROOT}messages/inbox/${folder}/photos/${i}.png`), creation_timestamp: t }]; return m; }
      if (i % 97 === 11) { m.content = "Audio call"; m.call_duration = 60 + d.int(2400); return m; }
      m.content = d.chance(.25) ? d.of(REPLIES) : d.of(LINES);
      if (i % 19 === 3) { const c = d.often(CREATORS); m.share = { link: link("reel"), share_text: d.of(CAPTIONS), original_content_owner: c }; }
      if (d.chance(.09)) m.reactions = [{ reaction: d.of(["❤", "😂", "😮", "😭"]), actor: mine ? d.of(people) : DEMO_NAME }];
      return m;
    }).sort((a, b) => b.timestamp_ms - a.timestamp_ms);
    files[`${ROOT}messages/inbox/${folder}/message_1.json`] = { participants: [...people, DEMO_NAME].map((name) => ({ name })), messages: list, title, thread_path: `inbox/${folder}` };
  };
  FRIENDS.forEach(([name, n], i) => chat(`${name.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}_${1000 + i}`, name, [name], n, signup + (i % 5) * 200 * DAY));
  GROUPS.forEach(([title, people, n], i) => chat(`group_${2000 + i}`, title, people, n, signup + (i + 1) * 400 * DAY));
  // One chat where the effort is mostly yours, late at night, for the crush guess to find.
  const evenings = many(46, () => at(end - 300 * DAY)).sort((a, b) => b - a);
  files[`${ROOT}messages/inbox/juno_3002/message_1.json`] = { participants: [{ name: "Juno Vale" }, { name: DEMO_NAME }], title: "Juno Vale", thread_path: "inbox/juno_3002", messages: evenings.flatMap((day) => {
    const start = new Date(day * 1000).setHours(1, d.int(50), 0, 0) / 1000;
    return [[0, DEMO_NAME], [400, DEMO_NAME], [5000, "Juno Vale"], [5090, DEMO_NAME], [12000, "Juno Vale"]].map(([after, from]) => ({ sender_name: from, timestamp_ms: (start + after) * 1000, content: d.of(LINES) })).reverse();
  }) };
  chat("instagramuser_3001", "Instagram User", ["Instagram User"], 64, signup);

  // Followers. The older list is what the unfollower comparison is made against.
  const names = new Set();
  while (names.size < 640) names.add(nameFor(d));
  const people = [...names], since = (i) => signup + ((end - signup) * (i + 1)) / 405;
  const followers = [...people.slice(0, 400), ...CREATORS.slice(0, 3)].map((u, i) => [u, Math.floor(since(i))]);
  const following = [...people.slice(130, 520), ...CREATORS, ...FAMOUS].map((u, i) => [u, Math.floor(since((i * 89) % 404))]); // mixed, so each year has some who follow back
  const row = ([u, t]) => ({ title: "", media_list_data: [], string_list_data: [{ href: `https://www.instagram.com/${u}`, value: u, timestamp: t }] });
  const F = "connections/followers_and_following/";
  files[`${F}followers_1.json`] = followers.map(row);
  files[`${F}following.json`] = { relationships_following: following.map(row) };
  files[`${F}close_friends.json`] = { relationships_close_friends: people.slice(130, 141).map((u) => row([u, at()])) };
  files[`${F}blocked_profiles.json`] = { relationships_blocked_users: people.slice(600, 604).map((u) => entry(u)) };
  files[`${F}recently_unfollowed_profiles.json`] = { relationships_unfollowed_users: people.slice(610, 618).map((u) => row([u, at(end - 90 * DAY)])) };
  files[`${F}pending_follow_requests.json`] = { relationships_follow_requests_sent: people.slice(620, 623).map((u) => row([u, at(end - 200 * DAY)])) };
  const older = { followers: [...followers.slice(0, 378), ...people.slice(560, 577).map((u, i) => [u, Math.floor(since(i * 9))])], following: following.slice(0, -12) };

  // Likes, comments, saves, stories
  files[`${ROOT}likes/liked_posts.json`] = { likes_media_likes: many(4200, () => entry(d.chance(.75) ? d.often(CREATORS) : d.of(people), { href: link(d.chance(.68) ? "reel" : "p"), value: "👍" })) };
  files[`${ROOT}likes/liked_comments.json`] = { likes_comment_likes: many(340, () => entry(d.of(people), { href: link("p"), value: "👍" })) };
  files[`${ROOT}comments/post_comments_1.json`] = many(260, () => ({ media_list_data: [], string_map_data: { Comment: { value: d.of(["this is so good", "need this in my kitchen", "how long did it take?", "the dog in the back 😂", "saving this", "WOW", "where is this??", "same mug!!"]) }, "Media Owner": { value: d.often(CREATORS) }, Time: { timestamp: at() } } }));
  files[`${ROOT}comments/reels_comments.json`] = { comments_reels_comments: many(90, () => ({ string_map_data: { Comment: { value: d.of(["me at 2am", "I felt this", "tutorial please", "😂😂😂"]) }, "Media Owner": { value: d.often(CREATORS) }, Time: { timestamp: at() } } })) };
  files[`${ROOT}saved/saved_posts.json`] = { saved_saved_media: many(210, () => ({ title: d.often(CREATORS), string_map_data: { "Saved on": { href: link("p"), timestamp: at() } } })) };
  files[`${ROOT}story_sticker_interactions/polls.json`] = { story_activities_polls: many(48, () => entry(d.of(people), { value: d.of(["Yes", "No", "Tea", "Coffee"]) })) };
  files[`${ROOT}story_sticker_interactions/story_likes.json`] = { story_activities_story_likes: many(300, () => entry(d.chance(.5) ? d.often(CREATORS) : d.of(people))) };

  // Posts and stories
  files[`${ROOT}media/posts_1.json`] = many(38, (i) => {
    const t = at(), n = i % 5 === 0 ? 3 : 1, caption = d.of(CAPTIONS), media = many(n, (k) => ({ uri: picture(`media/posts/${i}_${k}.png`), creation_timestamp: t, title: n > 1 ? "" : caption }));
    return n > 1 ? { media, title: caption, creation_timestamp: t } : { media };
  });
  files[`${ROOT}media/stories.json`] = { ig_stories: many(84, (i) => ({ uri: picture(`media/stories/${i}.png`), creation_timestamp: at(), title: "" })) };
  files[`${ROOT}media/reels.json`] = { ig_reels_media: many(9, (i) => { const t = at(end - 900 * DAY); return { media: [{ uri: picture(`media/reels/${i}.png`), creation_timestamp: t, title: d.of(CAPTIONS) }] }; }) };
  files[`${ROOT}media/profile_photos.json`] = { ig_profile_picture: [{ uri: picture("media/profile/1.png"), creation_timestamp: signup, title: "" }] };

  // Searches, ads, account
  files["logged_information/recent_searches/word_or_phrase_searches.json"] = { searches_keyword: many(240, () => ({ title: "", string_map_data: { Search: { value: d.often(SEARCHES) }, Time: { timestamp: at() } } })) };
  files["logged_information/recent_searches/profile_searches.json"] = { searches_user: many(110, () => ({ title: d.often([...CREATORS, ...people.slice(130, 150)]), string_list_data: [{ href: "", value: "", timestamp: at() }] })) };
  files["logged_information/link_history/link_history.json"] = many(40, () => ({ timestamp: at(end - 60 * DAY), label_values: [{ label: "Website name", value: d.of(ADVERTISERS) }, { label: "Title of website page you visited", value: "Sample page" }] }));
  files["ads_information/ads_and_topics/ads_viewed.json"] = { impressions_history_ads_seen: many(420, () => ({ string_map_data: { Author: { value: d.of(ADVERTISERS) }, Time: { timestamp: at(end - 60 * DAY) } } })) };
  files["ads_information/ads_and_topics/ads_clicked.json"] = { impressions_history_ads_clicked: many(23, () => entry(d.of(ADVERTISERS), { at: at(end - 90 * DAY) })) };
  files["information_about_you/ads_interests.json"] = { inferred_data_ig_interest: INTERESTS.map((value) => ({ string_map_data: { Interest: { value } } })) };
  files["ads_information/instagram_ads_and_businesses/advertisers_using_your_activity_or_information.json"] = { ig_custom_audiences_all_types: ADVERTISERS.map((advertiser_name) => ({ advertiser_name, has_data_file_custom_audience: true, has_remarketing_custom_audience: false })) };
  files["preferences/your_topics/your_topics.json"] = { topics_your_topics: ["Pottery", "Trains", "Home cooking", "Film photography", "Dogs", "Small spaces", "Swimming"].map((value) => ({ string_map_data: { Name: { value } } })) };
  files["personal_information/personal_information/personal_information.json"] = { profile_user: [{ title: "User Information", media_map_data: { "Profile Photo": { uri: "media/profile/1.png", creation_timestamp: signup, title: "" } }, string_map_data: { Email: { value: "maya@example.com" }, Username: { value: DEMO_USER }, Name: { value: DEMO_NAME }, Bio: { value: "Pottery, trains and other slow things" }, "Private Account": { value: "False" } } }] };
  files["security_and_login_information/login_and_profile_creation/signup_details.json"] = { account_history_registration_info: [{ title: "", string_map_data: { Username: { value: DEMO_USER }, Time: { timestamp: signup }, Device: { value: "Sample phone" } } }] };
  files["security_and_login_information/login_and_profile_creation/login_activity.json"] = { account_history_login_history: many(64, () => { const t = at(end - 365 * DAY); return { title: new Date(t * 1000).toISOString(), string_map_data: { "IP Address": { value: `203.0.113.${d.int(200) + 1}` }, "User Agent": { value: d.of(["Instagram on a sample phone", "Chrome on a sample laptop"]) }, Time: { timestamp: t } } }; }) };
  files["monetization/eligibility.json"] = { monetization_eligibility: [{ string_map_data: { "Product Name": { value: "Gifts" }, Decision: { value: "Not eligible yet" }, Reason: { value: "Not enough followers" } } }, { string_map_data: { "Product Name": { value: "Subscriptions" }, Decision: { value: "Not eligible yet" }, Reason: { value: "Not enough followers" } } }] };
  return { files, images, older, exportedAt: end + 9 * 3600 };
}

/** Simple drawn scenes, a few of them reused for every picture. Browser only. */
async function scenes(n = 8) {
  const d = dice(77), out = [], sky = [["#f7c59f", "#e07a5f"], ["#a9d6e5", "#2a6f97"], ["#cdb4db", "#6d597a"], ["#ffe8a3", "#f2a65a"], ["#b7e4c7", "#2d6a4f"], ["#dee2e6", "#6c757d"]];
  for (let i = 0; i < n; i++) {
    const c = Object.assign(document.createElement("canvas"), { width: 480, height: 480 }), x = c.getContext("2d"), [a, b] = sky[i % sky.length], g = x.createLinearGradient(0, 0, 0, 480);
    g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 480, 480);
    x.fillStyle = "rgba(255,255,255,.75)"; x.beginPath(); x.arc(90 + d.int(300), 90 + d.int(90), 24 + d.int(30), 0, 7); x.fill();
    for (let k = 0; k < 3; k++) { x.fillStyle = `rgba(20,30,40,${.16 + k * .16})`; x.beginPath(); x.moveTo(0, 480); let y = 230 + k * 70; for (let p = 0; p <= 480; p += 60) x.lineTo(p, y + d.int(70) - 35); x.lineTo(480, 480); x.fill(); }
    out.push(await new Promise((ok) => c.toBlob(ok, "image/png")));
  }
  return out;
}

/** The demo as files, ready for openArchive, and the older follower lists to compare with. */
export async function demoFiles() {
  // In small steps, so a slow phone can draw and answer taps in between.
  const rest = () => new Promise((ok) => setTimeout(ok));
  await rest();
  const { files, images, older, exportedAt } = demoExport(), lastModified = exportedAt * 1000;
  await rest();
  const pictures = await scenes();
  const file = (path, part) => Object.assign(new File([part], path.slice(path.lastIndexOf("/") + 1), { lastModified }), { path });
  const list = [];
  for (const [i, [path, data]] of Object.entries(files).entries()) { list.push(file(path, JSON.stringify(data))); if (i % 8 === 7) await rest(); }
  list.push(...images.map((path, i) => file(path, pictures[i % pictures.length])));
  const before = new Date((exportedAt - 62 * DAY) * 1000).toISOString();
  return { list, older: { id: "demo-older", exportedAt: before, addedAt: before, hasFollowers: true, hasFollowing: true, ...older } };
}

/** What a lookup would say about the two real, famous accounts Maya follows, so the demo doesn't have to ask anyone. */
export const demoAccounts = () => ({
  nasa: { wikiAt: Date.now(), wiki: { name: "NASA", about: "American space and aeronautics agency", links: 185, human: false, verified: true, url: "https://en.wikipedia.org/wiki/NASA" } },
  natgeo: { wikiAt: Date.now(), wiki: { name: "National Geographic", about: "magazine about nature, science and geography", links: 78, human: false, verified: true, url: "https://en.wikipedia.org/wiki/National_Geographic" } },
});

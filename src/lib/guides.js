// The guides, in the order they're listed. Each has a page of the same name in src/pages/guides. `short` is for browser
// tabs and search results, when the title is too long for them.
/** The day a guide last changed. Give it its own `updated` when only that one does. */
export const updated = (guide) => guide.updated || "2026-12-29";
export const GUIDES = [
  { slug: "instagram-wrapped", title: "How to get an Instagram Wrapped", about: "See your year on Instagram as a story: your top people, peak hours and the accounts you like most." },
  { slug: "who-unfollowed-you", title: "How to see who unfollowed you on Instagram without logging in", short: "See who unfollowed you on Instagram (no login)", about: "Compare two of your own Instagram exports, and never give an app your password." },
  { slug: "download-instagram-data", title: "How to download your Instagram data", about: "Every step in the app, which settings to pick, and what's in the file." },
  { slug: "export-taking-too-long", title: "Why your Instagram export is taking so long", about: "What's normal, how to get it sooner, and what to do when it's stuck or incomplete." },
];

import { SAVES } from "./saves.js";

// The questions on /faq. The answers are HTML, used both on the page and in what search engines read.
export const FAQ = [
  { q: "Is my export uploaded anywhere?", a: `No. Your browser opens the file on your own device, and the file is never uploaded. Your browser also blocks the page from sending anything to other websites, except Wikidata, which gets a list of usernames only if you press <strong>Look up these people</strong>. The <a href="https://github.com/nandhu-44/myigstats">code is public</a>, so anyone can check.` },
  ...(SAVES ? [{ q: "Do you save anything about me?", a: `Your Instagram username, a random ID for your browser, and when and how often you opened an export. This is to count users and prevent misuse. You can delete it with <strong>Clear my data</strong> at the bottom of any page, but exports from that account then won't open here unless you allow it again. The <a href="/privacy">privacy policy</a> has the details.` }] : []),
  { q: "Do I need to log in or give my Instagram password?", a: "No. There's no login and no account to make. You download your data from Instagram yourself, then open the file here." },
  { q: "Can using this get my Instagram account restricted?", a: "This site never connects to Instagram or your account. It only reads the file you downloaded, using Instagram's own export feature. Apps that sign in as you are different, and Instagram can restrict accounts for that." },
  { q: "Can I see who unfollowed me?", a: `Yes, by comparing two exports. Your first one shows who doesn't follow you back. Open another in a few weeks, in the same browser, and you'll see who left in between. <a href="/guides/who-unfollowed-you">How it works</a>.` },
  { q: "Can I see who viewed my profile?", a: "No. Instagram doesn't put that in your export, so be wary of any app that claims to know." },
  { q: "Can I look up someone else's account?", a: "No. It only shows what's in an export, and only the owner of an account can download one." },
  { q: "Why is Instagram taking so long to send my export?", a: `A full export can take a day or several. A smaller one is usually much quicker: for unfollowers, pick only <strong>Followers and following</strong>. <a href="/guides/export-taking-too-long">More ways to speed it up</a>.` },
  { q: "Why won't my export open?", a: `Most often it's in HTML format. Ask Instagram for a new one and set <strong>Format</strong> to <strong>JSON</strong>. If it is JSON, the download may have been cut off, so download it again. <a href="/guides/download-instagram-data">The settings to pick</a>.` },
  { q: "Does it work on a phone?", a: "Yes, in an up-to-date browser. If your export is several gigabytes, a computer is easier, mostly because of the download." },
  { q: "Is it free?", a: `Yes. It has no ads and nothing to buy, and it's <a href="https://github.com/nandhu-44/myigstats">open source</a>.` },
  { q: "Is this made by Instagram?", a: "No. It's an independent project, not affiliated with, endorsed by or sponsored by Instagram or Meta." },
];

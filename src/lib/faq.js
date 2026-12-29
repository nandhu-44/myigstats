import { SAVES } from "./saves.js";

// The questions on /faq. The answers are HTML, used both on the page and in what search engines read.
export const FAQ = [
  { q: "Is my export uploaded anywhere?", a: `No. Your browser reads the file on your device, and it's never uploaded. The page is also blocked from contacting any other site except Wikidata, which receives a list of usernames only if you press <strong>Look up these people</strong>. The <a href="https://github.com/nandhu-44/myigstats">code is public</a>, so anyone can check.` },
  ...(SAVES ? [{ q: "Do you save anything about me?", a: `Only your Instagram username, a random ID for your browser, and when and how often you opened an export. We use it to count users and prevent misuse. Delete it any time with <strong>Clear my data</strong> at the bottom of any page. Exports from that account won't open here afterwards unless you allow it again. Details are in the <a href="/privacy">privacy policy</a>.` }] : []),
  { q: "Do I need to log in or give my Instagram password?", a: "No. There's no login or sign-up. You download your data from Instagram, then open the file here." },
  { q: "Can using this get my Instagram account restricted?", a: "It shouldn't. The site never connects to your account and only reads a file you got through Instagram's own export feature. The risk is with apps that ask for your password and sign in as you." },
  { q: "Can I see who unfollowed me?", a: `Yes, by comparing two exports. The first shows who doesn't follow you back. Open another in a few weeks, in the same browser, to see who left in between. <a href="/guides/who-unfollowed-you">How it works</a>.` },
  { q: "Can I see who viewed my profile?", a: "No. Instagram doesn't include that in exports. Be wary of any app that says it can tell you." },
  { q: "Can I look up someone else's account?", a: "No. It only shows what's in your export, and you can only download one for your own account." },
  { q: "Why is Instagram taking so long to send my export?", a: `A full export can take a day or several. A smaller one is usually much quicker: for unfollowers, pick only <strong>Followers and following</strong>. <a href="/guides/export-taking-too-long">More ways to speed it up</a>.` },
  { q: "Why won't my export open?", a: `It's usually in HTML format. Request a new one with <strong>Format</strong> set to <strong>JSON</strong>. If it's already JSON, the download may be incomplete, so try downloading it again. <a href="/guides/download-instagram-data">The settings to pick</a>.` },
  { q: "Does it work on a phone?", a: "Yes, in an up-to-date browser. For exports of several gigabytes, a computer is easier." },
  { q: "Is it free?", a: `Yes, with no ads and nothing to buy. It's also <a href="https://github.com/nandhu-44/myigstats">open source</a>.` },
  { q: "Is this made by Instagram?", a: "No. It's an independent project, not affiliated with, endorsed by or sponsored by Instagram or Meta." },
];

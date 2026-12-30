<p align="center">
  <img src="public/icon-512.png" alt="" width="104">
</p>

<h1 align="center">My IG Stats</h1>

<p align="center">
  See everything in your Instagram data export, right in your browser.<br>
  Free, open source, and no Instagram login.
</p>

<p align="center">
  <a href="https://myigstats.vercel.app"><strong>Open the site</strong></a> ·
  <a href="https://myigstats.vercel.app/demo"><strong>Try the demo</strong></a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/nandhu-44/myigstats/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/nandhu-44/myigstats/test.yml?branch=main&style=flat-square&label=tests" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-e11d48?style=flat-square" alt="MIT license"></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/contributions-welcome-3b82f6?style=flat-square" alt="Contributions welcome"></a>
</p>

![Three Wrapped slides: the archetype 3 AM Reel Goblin, a peak hour of 11 PM, and a summary](.github/images/wrapped.png)

## Features

- **Wrapped:** a story for every year and for all time, to share as pictures or as an MP4 video with music, with a switch to hide
  names
- **People awards:** your best friend, reel dealer, 3 AM friend and more, how you text and your most used words, and your secret crush, hidden until you reveal it
- **Followers:** who unfollowed you, who doesn't follow you back, and which of them are famous
- **Messages:** every chat with search, media, links and stats
- **Activity:** likes, comments, posts, stories, searches, ads and logins, by day, month and year
- **Search everything:** one search over the whole export
- **Downloads:** photos, videos, chats and lists as ZIP, text, CSV or JSON

Exports of any size work, including several gigabytes.

![The overview, with totals and an activity calendar](.github/images/overview.png)

Both pictures show the demo's made-up data.

## Get your export

1. In Instagram, open **Accounts Center → Your information and permissions → Export your information**.
2. Choose **Export to device**, **All time** and **JSON**.
3. When Instagram emails you, download the ZIP and open it on the site.

**Want it sooner?** The more you ask for, the longer Instagram takes. For unfollowers only, select just **Followers and
following**, with **All time**. For one year's Wrapped, set the date range to the last
year, but don't use that one for unfollowers, since its followers list can be incomplete. Lower media quality helps too, and
doesn't change your stats.

Open another export in a few weeks to see who followed and unfollowed you in between.

## Privacy

- **Your export is never uploaded.** It's read in your browser.
- **On the server:** only your Instagram username, to count users and prevent misuse.
- **In your browser:** your followers and following lists, to compare with your next export. **Clear my data**, at the
  bottom of the page, deletes them.
- **Deleting your username:** tick the box in **Clear my data**. The site then stays closed to that account until you
  allow saving again.
- **Other people's usernames** leave your device only if you press **Look up these people**, which asks Wikidata who is
  well known.
- **Visits** are counted with Vercel Web Analytics, without cookies. Nothing from an export is included.

## Run it yourself

You need Node.js 22.12 or later. No database, keys or accounts.

```bash
git clone https://github.com/nandhu-44/myigstats.git
cd myigstats
npm install
npm run dev
```

Then open http://localhost:3000. Your own copy doesn't save usernames or count visits.

<details>
<summary>Saving usernames on your own deployment (optional)</summary>

Deploy to Vercel with `DATABASE_URL` (Postgres on Neon) and `AUTH_SECRET` (a long random string that must not change).
Without both, the site is built without the feature.

</details>

## How it's built

A static site made with [Astro](https://astro.build), React and [Radix Themes](https://www.radix-ui.com).

| Folder | What's in it |
| --- | --- |
| `src/lib` | Reading ZIPs and Instagram's files, the numbers, Wrapped, its pictures and its music |
| `src/components` | The pages and charts |
| `src/pages` | The addresses of the site |
| `api` | The optional username saving |
| `tests` | Tests, run with `npm test` |

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and please never post
your own export or anyone's messages.

## Support

[Sponsor on GitHub](https://github.com/sponsors/nandhu-44) or [buy me a chai](https://buymeachai.in/nandhu).

## License

[MIT](LICENSE) © 2026 Nandhu Krishnan A ([@_nandhu_kn](https://www.instagram.com/_nandhu_kn/)). Not affiliated with,
endorsed by or sponsored by Instagram or Meta.

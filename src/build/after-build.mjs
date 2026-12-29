// Runs once the pages are built. Adds a rule to every page about what it may load and where it may send things, and
// writes the text pages again as Markdown for AI assistants, with /llms.txt to find them.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import { GUIDES } from "../lib/guides.js";
import { SAVES } from "../lib/saves.js";

/**
 * The browser enforces this, so "your export is never uploaded" doesn't rest on trust alone: a page can only talk to this
 * site (for the username and visit counts) and to Wikidata, for "Look up these people".
 */
const policy = (html) => {
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g)].filter(([, attrs]) => !/type="application\/ld\+json"/.test(attrs));
  const hashes = [...new Set(inline.map(([, , code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`))];
  return ["default-src 'none'", `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(" ")}`.trim(), "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob:", "font-src 'self'",
    "connect-src 'self' blob: https://query.wikidata.org", "worker-src 'self' blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'self'"].join("; ");
};

const PAGES = [...GUIDES.map((g) => ({ path: `guides/${g.slug}`, title: g.title, about: g.about })), { path: "faq", title: "Questions and answers", about: "Short answers about privacy, unfollowers and exports that won't open." }, { path: "privacy", title: "Privacy Policy", about: "What's read, saved and sent, and how to delete it." }, { path: "terms", title: "Terms of Service", about: "The terms for using the site." }];

function markdown(html, site) {
  const down = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });
  down.use(gfm);
  down.remove(["script", "style"]);
  // Drawings of screens, which the steps beside them describe, and the switch between phone and computer.
  down.remove((n) => n.getAttribute?.("class") === "screen" || n.nodeName === "FIELDSET");
  down.addRule("links", { filter: (n) => n.nodeName === "A" && n.getAttribute("href"), replacement: (text, n) => `[${text}](${new URL(n.getAttribute("href"), site)})` });
  down.addRule("images", { filter: "img", replacement: (_, n) => (n.getAttribute("alt") ? `Picture: ${n.getAttribute("alt")}` : "") });
  return down.turndown(/<main>([\s\S]*?)<\/main>/.exec(html)[1].replace(/<p class="muted small"><a href="\/guides">Guides<\/a><\/p>/, "")).trim();
}

const summary = (site) => `# My IG Stats

> A free, open-source website that opens someone's own Instagram data export in their browser and shows everything in it: a Wrapped for every year, who unfollowed them, every message, likes, searches and more. It never asks for an Instagram password, and the export is never uploaded.

- People use it by downloading their data from Instagram (JSON format) and opening the ZIP on the home page. It can't look up an account by name, and it can't show who viewed a profile.
- To see who unfollowed someone, two exports taken some time apart are compared. Both should cover "All time".
${SAVES ? `- When an export is opened, only that account's Instagram username is saved on the server, to count users and prevent misuse. It can be deleted with "Clear my data".
` : ""}- Everything happens in the browser, so there's no API. An export holds private messages: don't ask anyone to paste or send theirs.
- It isn't affiliated with Instagram or Meta.`;

export default function afterBuild() {
  let site;
  return {
    name: "after-build",
    hooks: {
      "astro:config:done": ({ config }) => { site = config.site; },
      "astro:build:done": async ({ dir, logger }) => {
        const out = fileURLToPath(dir), full = [summary(site)];
        for (const { path } of PAGES) {
          const text = markdown(await readFile(join(out, path, "index.html"), "utf8"), site);
          await writeFile(join(out, `${path}.md`), `${text}\n`);
          full.push(text);
        }
        const list = (pages) => pages.map((p) => `- [${p.title}](${site}/${p.path}.md): ${p.about}`).join("\n");
        await writeFile(join(out, "llms.txt"), `${summary(site)}

## Use it

- [My IG Stats](${site}/): the site itself, where an export is opened
- [Demo](${site}/demo): the same with a made-up export, for anyone who doesn't have one yet

## Guides

${list(PAGES.filter((p) => p.path.startsWith("guides/")))}

## About

${list(PAGES.filter((p) => !p.path.startsWith("guides/")))}
- [Source code](https://github.com/nandhu-44/myigstats): MIT license, built with Astro and React
- [All of the above as one file](${site}/llms-full.txt)
`);
        await writeFile(join(out, "llms-full.txt"), `${full.join("\n\n---\n\n")}\n`);

        const pages = (await readdir(out, { recursive: true })).filter((f) => f.endsWith(".html"));
        for (const f of pages) {
          const html = await readFile(join(out, f), "utf8"), rule = `<meta http-equiv="Content-Security-Policy" content="${policy(html)}">`;
          if (!html.includes('<meta charset="utf-8">')) throw new Error(`${f} has no place for the content rule.`);
          await writeFile(join(out, f), html.replace('<meta charset="utf-8">', `<meta charset="utf-8">${rule}`));
        }
        logger.info(`${pages.length} pages protected, ${PAGES.length} written as Markdown`);
      },
    },
  };
}

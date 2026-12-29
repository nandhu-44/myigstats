import { GUIDES, updated } from "../lib/guides.js";

// The pages search engines should know about.
const PAGES = ["/", "/demo", "/guides", ...GUIDES.map((g) => [`/guides/${g.slug}`, updated(g)]), "/faq", "/privacy", "/terms"];

export const GET = ({ site }) => new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map((p) => [p].flat()).map(([p, day]) => `  <url><loc>${new URL(p, site)}</loc>${day ? `<lastmod>${day}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`, { headers: { "Content-Type": "application/xml" } });

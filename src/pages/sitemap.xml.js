import { GUIDES } from "../lib/guides.js";

// The pages search engines should know about.
const PAGES = ["/", "/demo", "/guides", ...GUIDES.map((g) => `/guides/${g.slug}`), "/faq", "/privacy", "/terms"];

export const GET = ({ site }) => new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map((p) => `  <url><loc>${new URL(p, site)}</loc></url>`).join("\n")}
</urlset>
`, { headers: { "Content-Type": "application/xml" } });

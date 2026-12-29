// The Markdown copies are kept out of search by a noindex header (vercel.json). Blocking them here would hide that header.
export const GET = ({ site }) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL("/sitemap.xml", site)}\n`, { headers: { "Content-Type": "text/plain" } });

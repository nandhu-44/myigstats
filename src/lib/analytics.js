// Visitor counts, through Vercel Web Analytics (no cookies).
/**
 * What may be sent for a page view: the page's own address and nothing else. The part after # can hold usernames and
 * conversation names from someone's export, so it must never leave the browser.
 */
export function pageOnly(event) {
  const { origin, pathname } = new URL(event.url);
  return { ...event, url: origin + pathname };
}

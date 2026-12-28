// Whether this copy of the site saves usernames. It needs a database, so a clone without one is built without the
// feature: no requests, and none of the wording about it. Only for .astro files, which run at build time.
export const SAVES = Boolean(process.env.DATABASE_URL && process.env.AUTH_SECRET);

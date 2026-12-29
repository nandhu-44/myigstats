// Remembers which Instagram usernames have used the site, to count users and look into misuse. Nothing else about an
// export is accepted. A browser is known by a random id it made itself; only a hash of the id is stored.
//   POST   /api/visit {username, id}               {ok} or, for someone who asked to be deleted, {blocked}
//   POST   /api/visit {username, id, optIn: true}  allows saving the username again
//   DELETE /api/visit {id}                         deletes the usernames this browser opened, and blocks them
// After a deletion the username is gone; igfs_optout keeps a keyed one-way code of it, which can recognize the same
// username again but not be turned back into it.
// All of this is optional: without DATABASE_URL and AUTH_SECRET the site is built without it (src/lib/saves.js).
import { createHash, createHmac } from "node:crypto";

const USERNAME = /^[a-z0-9._]{1,30}$/, ID = /^[0-9a-f-]{36}$/;
const PER_HOUR = 30, MAX_BODY = 1024;

const SCHEMA = [
  `create table if not exists igfs_visitor (
     username text not null,
     browser text not null,
     first_seen timestamptz not null default now(),
     last_seen timestamptz not null default now(),
     visits integer not null default 1,
     primary key (username, browser)
   )`,
  `create index if not exists igfs_visitor_browser on igfs_visitor (browser)`,
  // `attempts` counts how often a deleted username came back before it was allowed again.
  `create table if not exists igfs_optout (
     code text primary key,
     opted_out_at timestamptz not null default now(),
     attempts integer not null default 0,
     last_attempt_at timestamptz,
     opted_in_at timestamptz
   )`,
  `create table if not exists igfs_visit_rate (key text primary key, hits integer not null default 1, expires_at timestamptz not null)`,
];

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const hash = (s) => createHash("sha256").update(`${process.env.AUTH_SECRET || ""}|${s}`).digest("base64url").slice(0, 32);
const code = (username) => createHmac("sha256", process.env.AUTH_SECRET || "").update(`optout|${username}`).digest("base64url");

/** The request's JSON, null if it isn't any, or undefined if it's too big. Stops reading at the limit, whatever the headers say. */
async function readBody(request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY) return undefined;
  const reader = request.body?.getReader(), parts = [];
  for (let size = 0; reader;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > MAX_BODY) { reader.cancel().catch(() => {}); return undefined; }
    parts.push(value);
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return null; }
}

/** The two handlers, around `query(text, params)`. */
export function createHandlers(query) {
  let ready = null;
  const setUp = () => (ready ||= (async () => { for (const s of SCHEMA) await query(s); })().catch((e) => { ready = null; throw e; }));

  const handle = (fn) => async (request) => {
    if (request.headers.get("origin") !== new URL(request.url).origin) return reply(403, { error: "Cross-site request blocked." });
    const site = request.headers.get("sec-fetch-site"); // older browsers don't send it
    if (site && site !== "same-origin") return reply(403, { error: "Cross-site request blocked." });
    const body = await readBody(request).catch(() => null);
    if (body === undefined) return reply(413, { error: "Request too large." });
    if (typeof body?.id !== "string" || !ID.test(body.id)) return reply(400, { error: "Invalid request." });
    try {
      await setUp();
      // Counted by a hash of the address and the hour, which is deleted afterwards.
      const ip = ["x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"].map((h) => request.headers.get(h)?.split(",")[0].trim()).find(Boolean) || "local";
      const [rate] = await query(`insert into igfs_visit_rate (key, expires_at) values ($1, now() + interval '1 hour')
        on conflict (key) do update set hits = igfs_visit_rate.hits + 1 returning hits`, [hash(`${ip}|${Math.floor(Date.now() / 3600e3)}`)]);
      // Before turning anyone away, so a burst of requests also clears out what it leaves behind.
      if (Math.random() < .05) await query(`delete from igfs_visit_rate where expires_at < now()`);
      if (Number(rate.hits) > PER_HOUR) return reply(429, { error: "Too many requests." });
      return await fn(body);
    } catch (e) {
      console.error("visit", e.message);
      return reply(500, { error: "Something went wrong." });
    }
  };

  return {
    POST: handle(async ({ username, id, optIn }) => {
      if (typeof username !== "string" || !USERNAME.test(username)) return reply(400, { error: "Invalid request." });
      if (optIn === true) await query(`update igfs_optout set opted_in_at = now() where code = $1 and opted_in_at is null`, [code(username)]);
      else {
        const [out] = await query(`update igfs_optout set attempts = attempts + 1, last_attempt_at = now() where code = $1 and opted_in_at is null returning attempts`, [code(username)]);
        if (out) return reply(200, { blocked: true });
      }
      await query(`insert into igfs_visitor (username, browser) values ($1, $2)
        on conflict (username, browser) do update set last_seen = now(), visits = igfs_visitor.visits + 1`, [username, hash(id)]);
      // Usernames are kept for a year after the last visit, as the privacy policy says.
      if (Math.random() < .05) await query(`delete from igfs_visitor where last_seen < now() - interval '1 year'`);
      return reply(200, { ok: true });
    }),
    DELETE: handle(async ({ id }) => {
      const rows = await query(`select username from igfs_visitor where browser = $1`, [hash(id)]);
      for (const { username } of rows) {
        await query(`insert into igfs_optout (code) values ($1) on conflict (code) do update set opted_out_at = now(), opted_in_at = null`, [code(username)]);
        // From every browser, so the username really is gone.
        await query(`delete from igfs_visitor where username = $1`, [username]);
      }
      return reply(200, { ok: true });
    }),
  };
}

let handlers = null;
async function live(method, request) {
  if (!process.env.DATABASE_URL || !process.env.AUTH_SECRET) return reply(503, { error: "Not set up." });
  if (!handlers) { const { neon } = await import("@neondatabase/serverless"); const sql = neon(process.env.DATABASE_URL); handlers = createHandlers((text, params = []) => sql.query(text, params)); }
  return handlers[method](request);
}
export const POST = (request) => live("POST", request);
export const DELETE = (request) => live("DELETE", request);

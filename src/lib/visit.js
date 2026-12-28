// Tells the site which Instagram username opened an export: the username and a random id for this browser, nothing
// else. The privacy policy and the open screen both say so. Only used when the site has a database (see saves.js).
const KEY = "igfstats.visitor.v1";
const send = (method, body) => fetch("/api/visit", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });

/** True if this username was deleted and hasn't been allowed again. If the server can't be asked, nobody is kept out. */
export async function recordVisit(username, optIn = false) {
  try {
    let id = localStorage.getItem(KEY);
    // Without an id there'd be no way to delete the entry later, so nothing is sent if it can't be saved.
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(KEY, id); }
    const res = await send("POST", { username, id, ...(optIn && { optIn }) });
    return res.ok && (await res.json()).blocked === true;
  } catch { return false; }
}

/** Whether this browser has saved a username that can be deleted. */
export const hasVisits = () => { try { return Boolean(localStorage.getItem(KEY)); } catch { return false; } };

/** Deletes the usernames this browser saved, and blocks them. False if that couldn't be done. */
export async function forgetVisits() {
  try { const id = localStorage.getItem(KEY); return !id || (await send("DELETE", { id })).ok; } catch { return false; }
}

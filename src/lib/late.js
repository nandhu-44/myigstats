// Code that's only downloaded when it's needed. Every update of the site renames these files and removes the old ones, so
// a page that was opened before an update can't get them any more, and only a reload helps.

/** Whether the site has been updated since this page was opened. False if that can't be found out. */
async function outdated() {
  const mine = document.querySelector("astro-island")?.getAttribute("component-url");
  try { const res = await fetch(location.pathname, { cache: "no-store" }); return res.ok && Boolean(mine) && !(await res.text()).includes(mine); } catch { return false; }
}

/** Runs `load`, an import(). If that fails, the error says why, with a `title`, and has `reload` set. */
export async function late(load) {
  try { return await load(); }
  catch (cause) {
    throw Object.assign(await outdated()
      ? Object.assign(new Error("My IG Stats was updated while this page was open. Reload the page, then open your export again."), { title: "This page is out of date" })
      : new Error("Part of the site couldn't be downloaded. Check your connection, reload the page and try again."), { cause, reload: true });
  }
}

/** Calls `f` once, when the visitor first does something or a few seconds after the page has loaded. Returns a way to cancel. */
export function soon(f) {
  const on = ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"];
  const stop = () => { clearTimeout(timer); for (const e of on) removeEventListener(e, go); }, go = () => { stop(); f(); };
  const timer = setTimeout(go, 8000);
  for (const e of on) addEventListener(e, go, { passive: true });
  return stop;
}

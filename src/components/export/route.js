// The view is in the address (#section/key), so the back button works inside an export.
import { useSyncExternalStore } from "react";

const subscribe = (f) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };
/** `at` is a moment inside the view, such as one message. */
export const to = (section, key, at) => `#${section}${key ? `/${encodeURIComponent(key)}` : ""}${key && at ? `/${at}` : ""}`;

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => ""); // the server doesn't know what comes after #
  const [section, key = "", at = ""] = hash.slice(1).split("/");
  try { return { section, key: decodeURIComponent(key), at }; } catch { return { section, key: "", at }; }
}

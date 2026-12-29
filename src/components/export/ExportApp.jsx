// The export page: open a file, then explore it. Everything stays in this tab, apart from the followers and
// following lists, which saved.js keeps for the next comparison.
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";
import { analyze, compare } from "../../lib/export-lib.js";
import { fmt, fmtDate } from "../../lib/format.js";
import { late, soon } from "../../lib/late.js";
import { addSaved, loadSaved, savedDate, storeSaved } from "../../lib/saved.js";
import { recordVisit } from "../../lib/visit.js";
import { Btn, SiteTheme, Stat } from "../basics.jsx";
import { OpenFile } from "./OpenFile.jsx";
import { to, useRoute } from "./route.js";


// Everything for looking at an export. It's loaded soon after the page, so it's there when a file is picked.
let loading = null;
const loadRest = () => (loading ??= late(() => import("./Explorer.jsx")).catch((e) => { loading = null; throw e; }));

/** `saves`: whether this copy of the site saves usernames (see lib/saves.js). */
export default function ExportPage({ saves }) { return <SiteTheme><ExportApp saves={saves} /></SiteTheme>; }

function ExportApp({ saves }) {
  const route = useRoute();
  const [rest, setRest] = useState(null); // what loadRest() gives
  const [archive, setArchive] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState([]);
  const [viewId, setViewId] = useState(null);
  const [unstored, setUnstored] = useState(false);
  const [held, setHeld] = useState(null); // an export whose username was deleted, until it's allowed again

  // The page is first drawn on the server, which can't know what's saved in this browser. index.astro hides that first
  // version from people who've been here before, until this has run.
  useLayoutEffect(() => { setSaved(loadSaved()); document.documentElement.classList.remove("returning"); }, []);

  useEffect(() => (navigator.connection?.saveData ? undefined : soon(() => loadRest().catch(() => {}))), []);

  async function open(files, name) {
    if (!files.length || progress) return;
    setError(null); setHeld(null); setProgress({ done: 0, total: 0 });
    try {
      let last = 0;
      const parts = await loadRest();
      setRest(parts);
      const a = await parts.openExport(files, (done, total) => {
        const now = performance.now();
        if (now - last > 80 || done === total) { last = now; setProgress({ done, total }); }
      });
      if (saves && a.profile.username && await recordVisit(a.profile.username)) setHeld({ ...a, name });
      else show({ ...a, name });
    } catch (e) {
      setError(e);
    }
    setProgress(null);
  }

  function show(a) {
    if (a.connections) {
      const r = addSaved(saved, a.connections, a.exportedAt);
      setSaved(r.saved); setViewId(r.id); setUnstored(!r.stored);
    }
    location.hash = "";
    setHeld(null); setArchive(a);
  }
  async function allow() { await recordVisit(held.profile.username, true); show(held); }

  function update(next) { setSaved(next); storeSaved(next); }
  const showSaved = !archive && !progress && route.section === "saved" && saved.length > 0;
  useEffect(() => { if (showSaved && !rest) loadRest().then(setRest).catch((e) => { setError(e); location.hash = ""; }); }, [showSaved, rest]);
  const followers = rest && <rest.Followers archive={archive} saved={saved} viewId={viewId} onView={setViewId} onChange={update} />;

  if (held && !progress) return <Held username={held.profile.username} onAllow={allow} onClose={() => setHeld(null)} />;
  if (showSaved) return (
    <>
      <div className="saved-top"><h1>Your followers</h1><Btn href="#"><ArrowLeft size={16} aria-hidden="true" />Home</Btn></div>
      {followers || <p className="empty" role="status">Loading…</p>}
    </>
  );
  if (!archive || progress) return <><OpenFile key={saved.length > 0 ? "back" : "new"} saves={saves} onChoose={() => loadRest().catch(() => {})} onOpen={open} progress={progress} error={error} compact={saved.length > 0} />{saved.length > 0 && !progress && <Saved saved={saved} />}</>;
  return <rest.Explorer archive={archive} followers={followers} unstored={unstored} saved={saved} viewId={viewId} onClose={() => { location.hash = ""; setArchive(null); }} />;
}

/** What's saved from earlier exports, in brief. The lists themselves are on their own page. */
function Saved({ saved }) {
  const snap = saved.at(-1), prev = saved.at(-2), both = snap.hasFollowers && snap.hasFollowing;
  const lost = prev?.hasFollowers && snap.hasFollowers ? compare(prev, snap).lost.length : null;
  return (
    <section className="panel saved-card" aria-label="Your last export">
      <div className="panel-head"><h2>From your export of {fmtDate(savedDate(snap) / 1000)}</h2><Btn kind="primary" href={to("saved")}><LayoutGrid size={16} aria-hidden="true" />Open dashboard</Btn></div>
      <div className="stats">
        {snap.hasFollowers && <Stat label="Followers" value={fmt(snap.followers.length)} />}
        {snap.hasFollowing && <Stat label="Following" value={fmt(snap.following.length)} />}
        {both && <Stat label="Don't follow you back" value={fmt(analyze(snap).notFollowingBack.length)} />}
        {lost !== null && <Stat label="Unfollowed you" value={fmt(lost)} sub={`since ${fmtDate(savedDate(prev) / 1000)}`} />}
      </div>
    </section>
  );
}

function Held({ username, onAllow, onClose }) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="held">
      <h1>@{username} was deleted from this site</h1>
      <p>You deleted this username from our server, and the site only works for accounts whose username is saved. To open this export, allow it to be saved again. We use it to count users and prevent misuse.</p>
      <p className="muted small">Your file is still only in this browser. More in the <a href="/privacy">privacy policy</a>.</p>
      <div className="toolbar"><Btn kind="primary" size="3" disabled={busy} onClick={() => { setBusy(true); onAllow(); }}>Allow and open my export</Btn><Btn size="3" onClick={onClose}>Don't allow</Btn></div>
    </section>
  );
}

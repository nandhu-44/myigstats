// The export page: open a file, then explore it. Everything stays in this tab, apart from the followers and
// following lists, which saved.js keeps for the next comparison.
import { ArrowLeft, FolderOpen, Gift, Heart, History, Images, LayoutGrid, Megaphone, MessageCircle, Package, Search, ShieldCheck, TextSearch, Files as FilesIcon, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { openArchive, scanArchive, SECTIONS } from "../../lib/archive.js";
import { analyze, compare } from "../../lib/export-lib.js";
import { bytes, compact, fmt, fmtDate } from "../../lib/format.js";
import { demoFiles } from "../../lib/demo.js";
import { addSaved, loadSaved, savedDate, snapshotOf, storeSaved } from "../../lib/saved.js";
import { recordVisit } from "../../lib/visit.js";
import { Btn, Notice, SiteTheme, Stat } from "../ui.jsx";
import { DatasetSection } from "./Datasets.jsx";
import { Account } from "./Account.jsx";
import { Find } from "./Find.jsx";
import { Files } from "./Files.jsx";
import { Followers } from "./Followers.jsx";
import { Media } from "./Media.jsx";
import { Messages } from "./Messages.jsx";
import { OpenFile } from "./OpenFile.jsx";
import { Overview } from "./Overview.jsx";
import { Timeline } from "./Timeline.jsx";
import { Wrapped } from "./Wrapped.jsx";
import { to, useRoute } from "./route.js";

const ICONS = { wrapped: Gift, find: TextSearch, overview: LayoutGrid, timeline: History, content: Images, messages: MessageCircle, followers: Users, activity: Heart, searches: Search, ads: Megaphone, account: ShieldCheck, other: Package, files: FilesIcon };

/** `saves`: whether this copy of the site saves usernames (see lib/saves.js). */
export default function ExportPage({ saves }) { return <SiteTheme><ExportApp saves={saves} /></SiteTheme>; }

/** The /demo page: the same explorer, on a made-up export. Nothing in it is saved or sent. */
export function DemoPage() { return <SiteTheme><Demo /></SiteTheme>; }

function ExportApp({ saves }) {
  const route = useRoute();
  const [archive, setArchive] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(loadSaved);
  const [viewId, setViewId] = useState(null);
  const [unstored, setUnstored] = useState(false);
  const [held, setHeld] = useState(null); // an export whose username was deleted, until it's allowed again

  async function open(files, name) {
    if (!files.length || progress) return;
    setError(""); setHeld(null); setProgress({ done: 0, total: 0 });
    try {
      const entries = await openArchive(files);
      let last = 0;
      const a = await scanArchive(entries, (done, total) => {
        const now = performance.now();
        if (now - last > 80 || done === total) { last = now; setProgress({ done, total }); }
      });
      if (saves && a.profile.username && await recordVisit(a.profile.username)) setHeld({ ...a, name });
      else show({ ...a, name });
    } catch (e) {
      setError(e.message || "That file couldn't be read.");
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
  const followers = <Followers archive={archive} saved={saved} viewId={viewId} onView={setViewId} onChange={update} />;

  if (held && !progress) return <Held username={held.profile.username} onAllow={allow} onClose={() => setHeld(null)} />;
  if (!archive && !progress && route.section === "saved" && saved.length > 0) return (
    <>
      <div className="saved-top"><h1>Your followers</h1><Btn href="#"><ArrowLeft size={16} aria-hidden="true" />Home</Btn></div>
      {followers}
    </>
  );
  if (!archive || progress) return <><OpenFile saves={saves} onOpen={open} progress={progress} error={error} compact={saved.length > 0} />{saved.length > 0 && !progress && <Saved saved={saved} />}</>;
  return <Explorer archive={archive} followers={followers} unstored={unstored} saved={saved} viewId={viewId} onClose={() => { location.hash = ""; setArchive(null); }} />;
}

function Demo() {
  const [state, setState] = useState(null), [error, setError] = useState(""), [said, setSaid] = useState(false);
  const [saved, setSaved] = useState([]), [viewId, setViewId] = useState(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const { list, older } = await demoFiles(), a = await scanArchive(await openArchive(list)), r = snapshotOf(a.connections, a.exportedAt);
      if (live) { setSaved([older, r]); setViewId(r.id); setState({ ...a, name: "Sample export" }); }
    })().catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, []);
  // The people are invented, so links to their profiles and posts could only lead to strangers.
  const inert = (e) => {
    const a = e.target.closest("a[href*='instagram.com/']");
    if (!a || a.href.includes("/_nandhu_kn")) return;
    e.preventDefault(); setSaid(true); setTimeout(() => setSaid(false), 2600);
  };
  if (error) return <Notice warn title="The sample couldn't be opened">{error}</Notice>;
  if (!state) return <p className="empty" role="status">Opening the sample export…</p>;
  return (
    <div onClickCapture={inert} onAuxClickCapture={inert}>
      <div className="demo-bar"><p><strong>This is sample data.</strong> Everyone in it is made up.</p><Btn kind="primary" href="/"><FolderOpen size={16} aria-hidden="true" />Use your own export</Btn></div>
      <Explorer demo archive={state} followers={<Followers demo archive={state} saved={saved} viewId={viewId} onView={setViewId} onChange={setSaved} />} saved={saved} viewId={viewId} onClose={() => { location.href = "/"; }} />
      {said && <p className="demo-said" role="status">Sample data, so this link goes nowhere.</p>}
    </div>
  );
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

function Explorer({ demo, archive, followers, unstored, saved, viewId, onClose }) {
  const route = useRoute();
  const nav = useMemo(() => {
    const items = [["overview", "Overview", null], ["wrapped", "Wrapped", null], ["find", "Search everything", null], ["timeline", "Timeline", null]];
    for (const [id, name] of Object.entries(SECTIONS)) {
      const count = archive.datasets.filter((d) => d.section === id).reduce((n, d) => n + d.count, 0) + (id === "messages" ? archive.threads.reduce((n, t) => n + t.count, 0) : 0);
      if (count) items.push([id, name, count]);
    }
    items.push(["files", "All files", archive.entries.size]);
    return items;
  }, [archive]);
  const section = nav.some(([id]) => id === route.section) || (route.section === "who" && route.key) ? route.section : "overview";
  const title = section === "who" ? `@${route.key}` : nav.find(([id]) => id === section)[1];

  // Move focus to the new view's heading, so keyboard and screen reader users land in the right place.
  const heading = useRef(null), first = useRef(true);
  const side = useRef(null);
  useEffect(() => {
    // On a phone the sections are one scrolling row.
    const link = side.current.querySelector("[aria-current]");
    if (link) side.current.scrollLeft = link.offsetLeft - side.current.offsetLeft - 40;
    if (first.current) { first.current = false; window.scrollTo(0, 0); return; }
    heading.current?.focus({ preventScroll: true });
    const top = heading.current?.closest(".explorer").getBoundingClientRect().top;
    if (top < 0) window.scrollBy(0, top - 16);
  }, [section, title]);

  const p = archive.profile, bits = [p.username && p.name, archive.exportedAt && `${p.username && p.name ? "exported" : "Exported"} ${fmtDate(archive.exportedAt / 1000)}`, bytes(archive.size)].filter(Boolean);
  return (
    <>
      <section className="profile">
        <Avatar archive={archive} />
        <div className="who"><h1>{p.username ? `@${p.username}` : p.name || archive.name || "Your export"}</h1><div className="muted small">{bits.join(", ")}</div></div>
        {!demo && <div className="actions"><Btn onClick={onClose}><FolderOpen size={16} aria-hidden="true" />Open another</Btn></div>}
      </section>
      {unstored && <Notice warn title="This export won't be kept for comparison">Your browser's storage is full, so its followers lists couldn't be saved.</Notice>}
      <div className="explorer">
        <nav className="side" ref={side} aria-label="Export sections">
          {nav.map(([id, name, count]) => { const Icon = ICONS[id]; return <a key={id} href={to(id)} aria-current={id === section ? "page" : undefined}><Icon aria-hidden="true" />{name}{count != null && <span className="n">{compact(count)}</span>}</a>; })}
        </nav>
        <div style={{ minWidth: 0 }}>
          <h2 className="view-title" ref={heading} tabIndex={-1}>{title}</h2>
          {section === "who" ? <Account key={route.key} archive={archive} username={route.key} />
            : section === "wrapped" ? <Wrapped archive={archive} route={route} saved={saved} viewId={viewId} />
            : section === "overview" ? <Overview archive={archive} saved={saved} viewId={viewId} />
            : section === "find" ? <Find archive={archive} />
            : section === "timeline" ? <Timeline archive={archive} route={route} />
            : section === "messages" ? <Messages archive={archive} route={route} />
            : section === "followers" ? followers
            : section === "files" ? <Files archive={archive} />
            : <DatasetSection key={section} archive={archive} section={section} active={route.key} />}
        </div>
      </div>
    </>
  );
}

function Avatar({ archive }) {
  const { photo, username, name } = archive.profile;
  const initial = (username || name || "?")[0].toUpperCase();
  return <div className="avatar" style={{ overflow: "hidden" }}>{photo ? <Media archive={archive} uri={photo} alt="" fallback={initial} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initial}</div>;
}

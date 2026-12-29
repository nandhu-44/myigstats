// An open export: its header, the list of sections, and the section that's picked.
import { FolderOpen, Gift, Heart, History, Images, LayoutGrid, Megaphone, MessageCircle, Package, Search, ShieldCheck, TextSearch, Files as FilesIcon, Users } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { SECTIONS } from "../../lib/archive.js";
import { bytes, compact, fmtDate } from "../../lib/format.js";
import { BAR, Btn, Notice } from "../ui.jsx";
import { Account } from "./Account.jsx";
import { DatasetSection } from "./Datasets.jsx";
import { Files } from "./Files.jsx";
import { Find } from "./Find.jsx";
import { Followers } from "./Followers.jsx";
import { Media } from "./Media.jsx";
import { Messages } from "./Messages.jsx";
import { Overview } from "./Overview.jsx";
import { to, useRoute } from "./route.js";
import { Timeline } from "./Timeline.jsx";
import { Wrapped } from "./Wrapped.jsx";

export { openExport } from "../../lib/reader.js";
export { Followers };

const ICONS = { wrapped: Gift, find: TextSearch, overview: LayoutGrid, timeline: History, content: Images, messages: MessageCircle, followers: Users, activity: Heart, searches: Search, ads: Megaphone, account: ShieldCheck, other: Package, files: FilesIcon };

export function Explorer({ demo, archive, followers, unstored, saved, viewId, onClose }) {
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
    if (top < BAR) window.scrollBy(0, top - BAR - 16);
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
  return <div className="avatar" style={{ overflow: "hidden" }}>{photo ? <Media archive={archive} uri={photo} alt="" fallback={initial} size={60} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initial}</div>;
}

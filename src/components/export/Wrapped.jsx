// Wrapped: a story for each year and for all of them, and the full rankings behind it.
import { Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { analyze, compare } from "../../lib/export-lib.js";
import { fmt, fmtDate, plural } from "../../lib/format.js";
import { savedDate } from "../../lib/saved.js";
import { archetype, givenText, slides, supportText } from "../../lib/wrapped.js";
import { Btn, Panel } from "../ui.jsx";
import { to } from "./route.js";
import { calm, chooseMotion, lessMotion, Slide } from "./Slide.jsx";
import { Player } from "./Story.jsx";

// Reading everything takes a moment, so it's done once for each export.
const done = new WeakMap();

/** Follower numbers from this export, and who left since the one before. */
function socialOf(saved, viewId) {
  const i = saved.findIndex((x) => x.id === viewId), snap = saved[i < 0 ? saved.length - 1 : i], prev = saved[(i < 0 ? saved.length - 1 : i) - 1];
  if (!snap) return null;
  return { followers: snap.hasFollowers ? snap.followers.length : null, following: snap.hasFollowing ? snap.following.length : null, notBack: snap.hasFollowers && snap.hasFollowing ? analyze(snap).notFollowingBack.length : null,
    lost: prev?.hasFollowers && snap.hasFollowers ? compare(prev, snap).lost.length : null, since: prev ? fmtDate(savedDate(prev) / 1000) : "" };
}

export function Wrapped({ archive, route, saved, viewId }) {
  const [data, setData] = useState(() => done.get(archive) || null), [progress, setProgress] = useState(0), [playing, setPlaying] = useState(false), [hide, setHide] = useState(false), [, setMotion] = useState(0);
  useEffect(() => {
    if (data) return;
    let live = true, drawn = 0;
    archive.wrapped((part) => { const now = performance.now(); if (live && now - drawn > 100) { drawn = now; setProgress(part); } })
      .then((r) => { if (r && live) { done.set(archive, r); setData(r); } });
    return () => { live = false; };
  }, [archive]);
  const years = data?.years || [];
  const key = route.key === "all" || years.includes(Number(route.key)) ? (route.key === "all" ? "all" : Number(route.key)) : years[0] ?? "all";
  const s = data?.of.get(key), social = useMemo(() => (archive.connections ? socialOf(saved, viewId) : null), [archive, saved, viewId]);
  const story = useMemo(() => (s ? slides(s, { data, before: data.of.get(key - 1), social, hide }) : []), [s, social, hide]);
  // The big button on the overview opens this and starts it.
  useEffect(() => { if (data && route.key === "play") { history.replaceState(null, "", to("wrapped")); setPlaying(true); } }, [data, route.key]);
  if (!data) return <p className="empty" role="status">Putting your years together… {Math.round(progress * 100)}%</p>;
  if (!story.length) return <p className="empty">This export doesn't have enough dated activity for a Wrapped. It needs messages, likes, comments or posts.</p>;
  const periods = [["all", "All time"], ...years.map((y) => [y, String(y)])], label = key === "all" ? "all time" : key;
  return (
    <>
      {years.length > 1 && <nav className="chips" aria-label="Year">{periods.map(([k, name]) => <a key={k} href={to("wrapped", String(k))} aria-current={k === key ? "true" : undefined}>{name}</a>)}</nav>}
      <section className="wrap-hero">
        <button type="button" className="wrap-poster" onClick={() => setPlaying(true)} aria-label={`Play your ${label} Wrapped`}><Slide slide={story[0]} still /><span className="wrap-play"><Play size={26} aria-hidden="true" /></span></button>
        <div>
          <h3>{key === "all" ? "Your Instagram, all time" : `Your ${key}, wrapped`}</h3>
          <p className="muted">{s.total > 0 && `${archetype(s).name}. `}{plural(s.total, "interaction")} on {plural(s.active, "day")}.</p>
          <div className="toolbar"><Btn kind="primary" size="3" onClick={() => setPlaying(true)}><Play size={18} aria-hidden="true" />Play the story</Btn></div>
          <label className="check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />Hide names in the story and its pictures</label>
          {lessMotion() && <label className="check"><input type="checkbox" checked={!calm()} onChange={(e) => { chooseMotion(e.target.checked); setMotion((n) => n + 1); }} />Play animations, even though they're off on this device</label>}
          <p className="small">Like it? <a href="https://www.instagram.com/_nandhu_kn/" target="_blank" rel="noopener noreferrer">Follow @_nandhu_kn on Instagram</a></p>
          <p className="muted small">Made in your browser. Nothing is posted or sent unless you share a picture yourself.</p>
        </div>
      </section>
      <div className="cols">
        <Ranking title="Your biggest supporters" rows={s.supporters} name={(p) => p.name} href={(p) => p.key && to("messages", p.key)} value={(p) => p.support} detail={supportText} note="Counts messages people sent you and reactions to yours. Instagram's export doesn't include who liked or commented on your posts." empty="No messages to you in this period." />
        <Ranking title="Who you support most" rows={s.supported} name={(g) => `@${g.name}`} href={(g) => to("who", g.name)} value={(g) => g.total} detail={givenText} note="Counts your likes, comments, story replies and saves." empty="No likes or comments in this period." />
        <Ranking title="Closest chats" rows={s.closest} name={(p) => p.name} href={(p) => to("messages", p.key)} value={(p) => p.both} detail={(p) => `You ${fmt(p.sent)}, them ${fmt(p.received)}, on ${plural(p.days, "day")}`} empty="No two-way chats in this period." />
        <Ranking title="Group chats" rows={s.groups} name={(g) => g.title} href={(g) => to("messages", g.key)} value={(g) => g.total} detail={(g) => `${fmt(g.mine)} from you`} empty="No group chats in this period." />
      </div>
      {playing && <Player story={story} year={key} periods={periods} onYear={(k) => { location.hash = to("wrapped", k); }} hide={hide} onHide={setHide} onClose={() => setPlaying(false)} />}
    </>
  );
}

function Ranking({ title, rows, name, href, value, detail, note, empty }) {
  return (
    <Panel title={title}>
      {rows.length ? <ol className="rank" tabIndex={0} aria-label={title}>{rows.slice(0, 100).map((r, i) => <li key={i}><span className="pos">{i + 1}</span><div>{href(r) ? <a href={href(r)}>{name(r)}</a> : <b>{name(r)}</b>}<small>{detail(r)}</small></div><span>{fmt(value(r))}</span></li>)}</ol> : <p className="muted small">{empty}</p>}
      {note && <p className="muted small own">{note}</p>}
    </Panel>
  );
}

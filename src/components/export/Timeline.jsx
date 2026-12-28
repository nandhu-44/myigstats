// The account's history, a month at a time: everything with a date, grouped by day.
import { Ban, ChevronLeft, ChevronRight, Dot, Heart, Images, Megaphone, MessageCircle, Search as SearchIcon, ShieldCheck, Users } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { dayOf, headline, loadMonth, SECTIONS } from "../../lib/archive.js";
import { fmt, fmtDayNumber, fmtMonth, fmtTime, plural } from "../../lib/format.js";
import { hits, recordText, terms, fold } from "../../lib/search.js";
import { Btn, Marked, Notice, Picker, Search, Tools } from "../ui.jsx";
import { Virtual } from "../Virtual.jsx";
import { Details } from "./Details.jsx";
import { Thumb } from "./Media.jsx";
import { to } from "./route.js";

const ICONS = { content: Images, messages: MessageCircle, followers: Users, activity: Heart, searches: SearchIcon, ads: Megaphone, account: ShieldCheck, other: Dot };
const LAUNCH = 2010 * 12 + 9;
const longDay = (d) => new Date(d * 86400e3).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function Timeline({ archive, route }) {
  const months = useMemo(() => {
    const sum = new Map();
    for (const s of [...archive.datasets, ...archive.threads]) for (const [m, n] of s.months) if (m >= LAUNCH) sum.set(m, (sum.get(m) || 0) + n);
    return [...sum].sort((a, b) => b[0] - a[0]);
  }, [archive]);
  const i = Math.max(0, months.findIndex(([m]) => String(m) === route.key)), month = months[i]?.[0];
  const [kind, setKind] = useState("all"), [query, setQuery] = useState(""), [sort, setSort] = useState("new"), [state, setState] = useState({}), [open, setOpen] = useState(null);
  useEffect(() => {
    if (month === undefined) return;
    let live = true;
    setState({}); setOpen(null);
    loadMonth(archive, month).then((events) => live && setState({ events }), (e) => live && setState({ error: e.message }));
    return () => { live = false; };
  }, [archive, month]);

  const q = useDeferredValue(query), parts = useMemo(() => terms(q), [q]);
  const days = useMemo(() => {
    const map = new Map(), at = (d) => map.get(d) || map.set(d, { day: d, chats: [], events: [] }).get(d);
    if (kind === "all" || kind === "messages") {
      const from = Date.UTC(Math.floor(month / 12), month % 12, 1) / 86400e3, end = Date.UTC(Math.floor(month / 12), (month % 12) + 1, 1) / 86400e3;
      for (const t of archive.threads) if (t.months.has(month)) for (const [d, n] of t.days) if (d >= from && d < end && hits(fold(t.title), parts)) at(d).chats.push([t, n]);
    }
    for (const e of state.events || []) if (kind === "all" || e.ds.section === kind) if (!parts.length || hits(`${recordText(e.record)}\n${fold(e.ds.name)}`, parts)) at(dayOf(e.when)).events.push(e);
    for (const d of map.values()) d.chats.sort((a, b) => b[1] - a[1]);
    if (sort === "old") for (const d of map.values()) d.events.reverse();
    return [...map.values()].sort((a, b) => (sort === "old" ? a.day - b.day : b.day - a.day));
  }, [archive, month, state.events, kind, parts, sort]);
  const rows = useMemo(() => days.flatMap((d) => [{ head: d }, ...d.chats.map(([t, n]) => ({ t, n, day: d.day })), ...d.events.map((e) => ({ ...e, day: d.day }))]), [days]);
  const records = useMemo(() => days.flatMap((d) => d.events.map((e) => e.record)), [days]);
  const kinds = useMemo(() => [["all", "Everything"], ...Object.entries(SECTIONS).filter(([id]) => (id === "messages" ? archive.threads : archive.datasets.filter((d) => d.section === id)).some((s) => s.months.has(month)))], [archive, month]);

  if (month === undefined) return <p className="empty">Nothing in this export has a date.</p>;
  const move = (d) => { location.hash = to("timeline", String(months[i + d][0])); };
  return (
    <>
      <Tools search={<Search label="Search this month" value={query} onChange={setQuery} />} changed={`${month}|${kind}|${q}|${sort}`} status={state.events && `${plural(rows.reduce((n, r) => n + (r.head ? 0 : r.n || 1), 0), "event")} on ${plural(days.length, "day")}`} onReset={query || kind !== "all" ? () => { setQuery(""); setKind("all"); } : null}>
        <Btn icon aria-label="Earlier month" disabled={i >= months.length - 1} onClick={() => move(1)}><ChevronLeft size={18} /></Btn>
        <Picker label="Month" value={String(month)} onChange={(v) => { location.hash = to("timeline", v); }} options={months.map(([m, n]) => [m, `${fmtMonth(m)} (${fmt(n)})`])} />
        <Btn icon aria-label="Later month" disabled={i === 0} onClick={() => move(-1)}><ChevronRight size={18} /></Btn>
        <Picker label="Show" value={kinds.some(([k]) => k === kind) ? kind : "all"} onChange={setKind} options={kinds} />
        <Picker label="Sort by" value={sort} onChange={setSort} options={[["new", "Newest first"], ["old", "Oldest first"]]} />
      </Tools>
      {state.error && <Notice warn title="Part of this month couldn't be read">{state.error}</Notice>}
      {!state.events && !state.error && <p className="muted small" role="status">Loading {fmtMonth(month)}…</p>}
      {state.events && !days.length && <p className="empty">{parts.length ? "Nothing matches" : "Nothing of this kind"} in {fmtMonth(month)}.</p>}
      {rows.length > 0 && <Virtual key={`${month}|${kind}|${q}|${sort}`} items={rows} estimate={38} className="tl" label={fmtMonth(month)} where={(r) => fmtDayNumber(r.head ? r.head.day : r.day)}>{(x) => <Line x={x} archive={archive} parts={parts} onOpen={(r) => setOpen(records.indexOf(r))} />}</Virtual>}
      {state.events && months.length > 1 && <div className="ends">{i < months.length - 1 && <Btn onClick={() => move(1)}><ChevronLeft size={16} aria-hidden="true" />{fmtMonth(months[i + 1][0])}</Btn>}{i > 0 && <Btn onClick={() => move(-1)}>{fmtMonth(months[i - 1][0])}<ChevronRight size={16} aria-hidden="true" /></Btn>}</div>}
      {open !== null && <Details archive={archive} records={records} index={open} name="Event" onClose={() => setOpen(null)} />}
    </>
  );
}

function Line({ x, archive, parts, onOpen }) {
  if (x.head) return <h3>{longDay(x.head.day)}<span>{plural(x.head.events.length + x.head.chats.reduce((n, [, c]) => n + c, 0), "event")}</span></h3>;
  if (x.t) return <div className="tl-line"><MessageCircle aria-hidden="true" /><time>All day</time><a className="tl-main" href={to("messages", x.t.key)}><b>{plural(x.n, "message")}</b> with <Marked text={x.t.title} parts={parts} /></a></div>;
  const Icon = ICONS[x.ds.section] || Ban, h = headline(x.record), media = x.record.media[0];
  return (
    <div className="tl-line"><Icon aria-hidden="true" /><time dateTime={new Date(x.when * 1000).toISOString()}>{fmtTime(x.when)}</time>
      {media && <span className="tl-pic"><Thumb archive={archive} uri={media.uri} label="Open media" onClick={() => onOpen(x.record)} /></span>}
      <button className="tl-main" type="button" onClick={() => onOpen(x.record)}><span className="muted">{x.ds.name}</span> <Marked text={h.text} parts={parts} /></button></div>
  );
}

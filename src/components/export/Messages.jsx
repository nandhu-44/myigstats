// Conversations: a searchable list, and the messages in the chosen one.
import { Avatar } from "@radix-ui/themes";
import { ArrowLeft, Clock, FileText, MessagesSquare, Mic, Phone, Users } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { combine, duration, kindOf, loadThread, messageRecord, monthOf, pretty, threadDetails } from "../../lib/archive.js";
import { mediaEntries, recordsCsv, saveCsv, saveText, saveZip, threadText } from "../../lib/download.js";
import { ago, bytes, compact, fmt, fmtDate, fmtDateTime, fmtDay, fmtDayNumber, fmtMonth, fmtTime, plural } from "../../lib/format.js";
import { Bars, Heatmap } from "../charts.jsx";
import { Btn, Downloads, Marked, Notice, Picker, Search, Segmented } from "../ui.jsx";
import { fold, hits, messageText, terms } from "../../lib/search.js";
import { Virtual } from "../Virtual.jsx";
import { DatasetSection, Gallery, inSection, NarrowSearch, NarrowTools, useNarrow } from "./Datasets.jsx";
import { Ext, FieldValue } from "./Fields.jsx";
import { Details } from "./Details.jsx";
import { Media, Thumb } from "./Media.jsx";
import { to } from "./route.js";

export function Messages({ archive, route }) {
  const others = inSection(archive, "messages");
  const isOther = others.some((d) => d.count && d.key === route.key);
  const thread = archive.threads.find((t) => t.key === route.key);
  if (!archive.threads.length) return <DatasetSection archive={archive} section="messages" active={route.key} sets={others} />;
  const tabs = others.some((d) => d.count) && (
    <div style={{ marginBottom: 14 }}><Segmented label="Messages" value={isOther ? "other" : "chats"} options={[["chats", "Conversations"], ["other", "Other message data"]]}
      onChange={(v) => { location.hash = v === "chats" ? to("messages") : to("messages", others.find((d) => d.count).key); }} /></div>
  );
  if (isOther) return <>{tabs}<DatasetSection archive={archive} section="messages" active={route.key} sets={others} /></>;
  return (
    <>
      {tabs}
      <div className={`chat${thread ? " has-thread" : ""}`}>
        <Threads threads={archive.threads} current={thread} />
        <div className="convo">{thread ? <Conversation key={thread.key} archive={archive} thread={thread} at={route.at} /> : <div className="empty"><MessagesSquare size={28} aria-hidden="true" /><p>Choose a conversation to read it.</p></div>}</div>
      </div>
    </>
  );
}

const ORDERS = {
  recent: ["Latest first", () => 0], old: ["Oldest first", (a, b) => (a.from ?? Infinity) - (b.from ?? Infinity)], most: ["Most messages", (a, b) => b.count - a.count],
  few: ["Fewest messages", (a, b) => a.count - b.count], name: ["A to Z", (a, b) => a.title.localeCompare(b.title)],
};
const isGroup = (t) => t.people.length > 2;

function Threads({ threads, current }) {
  const [query, setQuery] = useState(""), [order, setOrder] = useState("recent"), [kind, setKind] = useState("all");
  const q = useDeferredValue(query), box = useRef(null);
  const kinds = useMemo(() => {
    const groups = threads.filter(isGroup).length, folders = [...new Set(threads.map((t) => t.folder))].filter((f) => f && f !== "inbox");
    return [["all", "All chats"], ...(groups && groups < threads.length ? [["people", "People"], ["groups", "Groups"]] : []), ...folders.map((f) => [`in:${f}`, pretty(f)])];
  }, [threads]);
  const list = useMemo(() => {
    const parts = terms(q), sort = ORDERS[order][1];
    const l = threads.filter((t) => (kind === "all" || (kind === "people" ? !isGroup(t) : kind === "groups" ? isGroup(t) : kind === `in:${t.folder}`)) && (!parts.length || hits(fold([t.title, ...t.people].join("\n")), parts)));
    return order === "recent" ? l : [...l].sort(sort);
  }, [threads, q, order, kind]);
  const start = useMemo(() => { const i = list.indexOf(current); return i > 5 ? i : undefined; }, [list]);
  return (
    <div className="threads">
      <div className="top">
        <Search label="Search people and groups" value={query} onChange={setQuery} />
        <div className="pair">{kinds.length > 1 && <Picker label="Show" value={kind} onChange={setKind} options={kinds} />}<Picker label="Sort by" value={order} onChange={setOrder} options={Object.entries(ORDERS).map(([k, [l]]) => [k, l])} /></div>
      </div>
      <nav className="scroll" ref={box} aria-label="Conversations" tabIndex={-1}>
        {!list.length ? <p className="empty" style={{ padding: 16 }}>No conversations match.</p>
          : <Virtual key={`${q}|${order}|${kind}`} items={list} scroller={box} estimate={69} marker={false} label="Conversations" start={start}>{(t) => (
            <a href={to("messages", t.key)} aria-current={t === current ? "true" : undefined}>
              <Avatar size="3" radius="full" color="gray" fallback={isGroup(t) ? <Users size={17} /> : [...t.title][0]?.toUpperCase() || "?"} />
              <b>{t.title}</b><small>{fmtDate(order === "old" ? t.from : t.to)}</small>
              <small>{plural(t.count, "message")}{isGroup(t) && `, ${t.people.length} people`}</small><small>{t.folder !== "inbox" && pretty(t.folder)}</small>
            </a>
          )}</Virtual>}
      </nav>
      <p className="count">{plural(list.length, "conversation")}</p>
    </div>
  );
}

const HAS = [["all", "Any message"], ["media", "With photos or videos"], ["audio", "Voice messages"], ["links", "Links and shares"], ["reactions", "With reactions"], ["calls", "Calls"]];
const LINK = /https?:\/\//;
const has = {
  all: () => true, media: (m) => m.media.some((x) => /image|video/.test(kindOf(x.uri))), audio: (m) => m.media.some((x) => kindOf(x.uri) === "audio"),
  links: (m) => Boolean(m.share?.href) || LINK.test(m.text), reactions: (m) => m.reactions.length > 0, calls: (m) => m.call !== null,
};

function Conversation({ archive, thread, at }) {
  const [state, setState] = useState({});
  const [query, setQuery] = useState(""), [from, setFrom] = useState("all"), [kind, setKind] = useState("all"), [open, setOpen] = useState(null), [tab, setTab] = useState("chat");
  const [target, setTarget] = useState(Number(at) || null);
  useEffect(() => {
    let live = true;
    loadThread(archive, thread).then((all) => live && setState({ all }), (e) => live && setState({ error: e.message }));
    return () => { live = false; };
  }, [archive, thread]);
  useEffect(() => { if (Number(at)) { clear(); setTab("chat"); setTarget(Number(at)); list_.current?.toIndex(indexAt(Number(at)), "center"); } }, [at]);
  const { all, error } = state;
  const q = useDeferredValue(query), parts = useMemo(() => terms(q), [q]);
  const list = useMemo(() => (all || []).filter((m) => (from === "all" || m.from === from) && has[kind](m) && (!parts.length || hits(messageText(m), parts))), [all, parts, from, kind]);
  const more = useMemo(() => (all ? threadDetails(all) : null), [all]);
  const months = useMemo(() => [...thread.months.keys()].sort((a, b) => b - a), [thread]);
  const kinds = useMemo(() => HAS.filter(([k]) => k === "all" || all?.some(has[k])), [all]);
  const files = useMemo(() => (more ? mediaEntries(archive, more.media) : []), [archive, more]);
  const log = useRef(null), list_ = useRef(null);
  const filtered = parts.length > 0 || from !== "all" || kind !== "all", group = isGroup(thread);
  const clear = () => { setQuery(""); setFrom("all"); setKind("all"); };
  const indexAt = (when) => Math.max(0, (all || []).findIndex((m) => m.when >= when));
  /** Leaves the search and shows a message among the ones around it. */
  const goTo = (m) => { setTarget(m.when); clear(); };
  const jump = (month) => list_.current?.toIndex(Math.max(0, list.findIndex((m) => m.when && monthOf(m.when) >= month)));
  const start = useMemo(() => (target && !filtered ? indexAt(target) : filtered ? 0 : list.length - 1), [list]);
  return (
    <>
      <header className="convo-head">
        <Btn kind="quiet" icon className="back" href={to("messages")} aria-label="Back to conversations"><ArrowLeft /></Btn>
        <div className="title"><h2>{thread.title}</h2><div className="muted small">{plural(thread.count, "message")}{thread.from && `, ${fmtDate(thread.from)} to ${fmtDate(thread.to)}`}</div></div>
        {all && <Downloads label="Save" items={[[filtered ? "These messages (TXT)" : "Text (TXT)", () => saveText(threadText(list), thread.title)], ["Spreadsheet (CSV)", () => saveCsv(recordsCsv(list.map(messageRecord)), thread.title)],
          files.length > 0 && [`Media (ZIP, ${plural(files.length, "file")})`, () => saveZip(files, `${thread.title}-media`), bytes(files.reduce((n, e) => n + e.size, 0))]]} />}
        <div className="convo-tools">
          {more && <Segmented label="Show" value={tab} onChange={setTab} options={[["chat", "Messages"], ["media", `Media ${compact(more.media.length)}`], ["links", `Links ${compact(more.links.length)}`], ["stats", "Stats"]]} />}
          {tab === "chat" && more && <>
            <Search label="Search messages" value={query} onChange={setQuery} />
            <div className="filters">
            {more.people.length > 1 && <Picker label="From" value={from} onChange={setFrom} options={[["all", "From everyone"], ...more.people.filter((p) => p.name).map((p) => [p.name, p.name === archive.me ? "From you" : p.name])]} />}
            {kinds.length > 1 && <Picker label="Kind" value={kind} onChange={setKind} options={kinds} />}
            {months.length > 1 && <Picker label="Go to month" placeholder="Go to month" value="" onChange={(v) => jump(Number(v))} options={months.map((m) => [m, `${fmtMonth(m)} (${compact(thread.months.get(m))})`])} />}
            </div>
          </>}
        </div>
        {tab === "chat" && filtered && <p className="status" role="status">{plural(list.length, "message")} found<button type="button" onClick={clear}>Clear search and filters</button></p>}
      </header>
      {tab === "media" && <MediaPane archive={archive} records={more.media} onOpen={(records, i) => setOpen([records, i])} />}
      {tab === "links" && <LinksPane records={more.links} onOpen={(records, i) => setOpen([records, i])} />}
      {tab === "stats" && <ThreadStats thread={thread} more={more} all={all} />}
      {tab === "chat" && <div className="log-wrap"><div className="log" ref={log} tabIndex={0} role="region" aria-label={`Messages in ${thread.title}`}>
        {error ? <Notice warn title="This conversation couldn't be read">{error}</Notice> : !all ? <p className="empty">Loading messages…</p> : !list.length ? <p className="empty">{filtered ? "No messages match." : "This conversation has no messages."}</p>
          : <Virtual key={`${q}|${from}|${kind}`} api={list_} items={list} scroller={log} pad={14} estimate={58} start={start} label="Messages" where={(m) => fmtDate(m.when)}>{(m, i) => {
            const prev = list[i - 1], newDay = m.when && (!prev?.when || fmtDate(prev.when) !== fmtDate(m.when));
            return (
              <div className={`line${target && m.when === target && !filtered ? " target" : ""}`}>
                {newDay && <div className="day">{fmtDay(m.when)}</div>}
                <Message archive={archive} m={m} parts={parts} mine={archive.me !== null && m.from === archive.me} name={(group || !archive.me) && (newDay || prev?.from !== m.from) && m.from !== archive.me} onOpen={(r = messageRecord(m)) => setOpen([[r], 0])} onGo={filtered ? () => goTo(m) : null} />
              </div>
            );
          }}</Virtual>}
      </div></div>}
      {open && <Details archive={archive} records={open[0]} index={open[1]} name="Message" onClose={() => setOpen(null)} />}
    </>
  );
}

function MediaPane({ archive, records, onOpen }) {
  const n = useNarrow(records), box = useRef(null);
  if (!records.length) return <div className="pane"><p className="empty">No photos, videos or voice messages here.</p></div>;
  return <><div className="toolbar in-pane"><NarrowSearch n={n} name="media" /><div className="filters"><NarrowTools n={n} /></div></div><div className="log-wrap"><div className="pane" ref={box}>{n.shown.length ? <Gallery key={n.key} scroller={box} archive={archive} records={n.shown} name="Media" onOpen={(r, i) => onOpen(n.shown, i)} label="Media" /> : <p className="empty">Nothing matches.</p>}</div></div></>;
}

function LinksPane({ records, onOpen }) {
  const n = useNarrow(records), box = useRef(null);
  if (!records.length) return <div className="pane"><p className="empty">No links or shared posts here.</p></div>;
  return <><div className="toolbar in-pane"><NarrowSearch n={n} name="links" /><div className="filters"><NarrowTools n={n} /></div></div><div className="log-wrap"><div className="pane" ref={box}>{n.shown.length ? <Virtual key={n.key} scroller={box} items={n.shown} estimate={68} className="records" label="Links" where={(r) => fmtDate(r.when)}>{(r, i) => <LinkRow r={r} parts={n.parts} onOpen={() => onOpen(n.shown, i)} />}</Virtual> : <p className="empty">Nothing matches.</p>}</div></div></>;
}

function Message({ archive, m, parts, mine, name, onOpen, onGo }) {
  const visual = m.media.filter((x) => ["image", "video"].includes(kindOf(x.uri))), audio = m.media.filter((x) => kindOf(x.uri) === "audio"), files = m.media.filter((x) => kindOf(x.uri) === "file");
  const call = m.call !== null && (m.call > 0 ? `Call, ${duration(m.call)}` : "Call");
  const bare = !m.text && !m.share && !m.media.length && !m.extra.length;
  const bubble = m.text || m.share || m.extra.length > 0 || files.length > 0 || bare;
  return (
    <div className={`msg${mine ? " mine" : ""}${bare ? " plainline" : ""}`}>
      {name && <div className="from">{m.from || "Unknown"}</div>}
      {visual.length > 0 && <div className="attach">{visual.map((x) => <Thumb key={x.uri} archive={archive} uri={x.uri} label={`Open ${kindOf(x.uri)} from ${m.from}`} onClick={() => onOpen({ ...messageRecord(m), media: visual.slice(visual.indexOf(x)).concat(visual.slice(0, visual.indexOf(x))) })} />)}</div>}
      {audio.map((x) => <Audio key={x.uri} archive={archive} uri={x.uri} />)}
      {bubble && (
        <div className="bubble">
          {m.text ? <Marked text={m.text} parts={parts} /> : (bare && (m.unsent ? "Unsent message" : call || "Message with no content in the export"))}
          {call && m.text && <span className="sub"><Phone aria-hidden="true" />{call}</span>}
          {m.share && <span className="sub">{m.share.owner && `Shared from ${m.share.owner}\n`}{m.share.text && `${m.share.text}\n`}{m.share.href && <Ext href={m.share.href}>{m.share.href.replace(/^https?:\/\/(www\.)?/, "")}</Ext>}</span>}
          {files.map((x) => <Btn key={x.uri} size="1" onClick={() => onOpen({ ...messageRecord(m), media: [x] })}><FileText size={14} aria-hidden="true" />{x.uri.split("/").pop()}</Btn>)}
          {m.extra.map((f, i) => <span className="sub" key={i}>{f.label && `${f.label}: `}<FieldValue f={f} /></span>)}
        </div>
      )}
      {m.reactions.length > 0 && <div className="react" title={m.reactions.map((r) => `${r.by} ${r.emoji}`).join(", ")}>{[...new Set(m.reactions.map((r) => r.emoji))].join(" ")}{m.reactions.length > 1 && ` ${m.reactions.length}`}</div>}
      <button className="stamp" type="button" title={`${fmtDateTime(m.when)}. Show details`} onClick={() => onOpen()}><time dateTime={m.when ? new Date(m.when * 1000).toISOString() : undefined}>{fmtTime(m.when) || "Details"}</time></button>
      {onGo && m.when && <button className="stamp" type="button" onClick={onGo}>Show in conversation</button>}
    </div>
  );
}

/** Voice messages load when asked for, since a conversation can have hundreds. */
function Audio({ archive, uri }) {
  const [on, setOn] = useState(false);
  return on ? <Media archive={archive} uri={uri} controls /> : <Btn size="1" onClick={() => setOn(true)}><Mic size={14} aria-hidden="true" />Play voice message</Btn>;
}

function LinkRow({ r, parts, onOpen }) {
  return (
    <div className="rec"><div className="main"><Ext href={r.href}><Marked text={r.title} parts={parts} /></Ext><div className="meta"><span>{r.fields[0].value}</span><span>{r.href.replace(/^https?:\/\/(www\.)?/, "")}</span></div></div>
      <div className="end"><time>{fmtDate(r.when)}<span>{fmtTime(r.when)}</span></time><Btn size="1" onClick={onOpen}>Details</Btn></div></div>
  );
}

const Fact = ({ label, children }) => <div><dt>{label}</dt><dd>{children}</dd></div>;

function ThreadStats({ thread, more, all }) {
  const c = useMemo(() => combine([thread]), [thread]);
  const k = thread.kinds, active = c.days.size, first = all.find((m) => m.text);
  return (
    <div className="pane">
      <dl className="facts three">
        <Fact label="First message">{fmtDateTime(c.from)}<small>{ago(c.from)}</small></Fact>
        <Fact label="Latest message">{fmtDateTime(c.to)}<small>{ago(c.to)}</small></Fact>
        <Fact label="Days you talked">{fmt(active)}<small>{active ? `${fmt(Math.round(thread.count / active))} messages a day on those days` : ""}</small></Fact>
        <Fact label="Busiest day">{c.busiest ? fmtDayNumber(c.busiest[0]) : "–"}<small>{c.busiest && plural(c.busiest[1], "message")}</small></Fact>
        <Fact label="Longest streak">{plural(c.streak.days, "day")}<small>{c.streak.end !== null && `ended ${fmtDayNumber(c.streak.end)}`}</small></Fact>
        <Fact label="Calls">{fmt(k.calls)}<small>{k.callSeconds > 0 && duration(k.callSeconds)}</small></Fact>
        <Fact label="Photos and videos">{fmt(k.photos + k.videos)}</Fact>
        <Fact label="Voice messages">{fmt(k.audio)}</Fact>
        <Fact label="Reactions">{fmt(k.reactions)}<small>{more.emoji.slice(0, 5).map(([e, n]) => `${e} ${compact(n)}`).join("  ")}</small></Fact>
      </dl>
      {first && <><h3>First words</h3><blockquote>{first.text}<footer>{first.from}, {fmtDateTime(first.when)}</footer></blockquote></>}
      <h3>Who writes</h3>
      <div className="table-wrap"><table><thead><tr><th>Person</th><th>Messages</th><th>Share</th><th>Words</th><th>Words per message</th><th>Media</th><th>Reactions given</th></tr></thead>
        <tbody>{more.people.map((p) => <tr key={p.name}><td>{p.name || "Unknown"}</td><td>{fmt(p.messages)}</td><td>{Math.round((p.messages / all.length) * 100)}%</td><td>{fmt(p.words)}</td><td>{(p.words / p.messages).toFixed(1)}</td><td>{fmt(p.media)}</td><td>{fmt(p.reactions)}</td></tr>)}</tbody></table></div>
      <h3>When you talk</h3>
      <Heatmap hours={c.hours} name="messages" />
      <h3>By year</h3>
      <Bars rows={byYear(thread.months)} />
    </div>
  );
}

function byYear(months) {
  const years = new Map();
  for (const [m, n] of months) years.set(Math.floor(m / 12), (years.get(Math.floor(m / 12)) || 0) + n);
  return [...years].sort((a, b) => b[0] - a[0]).map(([y, n]) => ({ name: String(y), value: n }));
}

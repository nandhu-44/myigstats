// One account: everything in the export that names it, except what was said in messages.
import { ExternalLink } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { dayOf, loadAccount, monthOf } from "../../lib/archive.js";
import { recordsCsv, saveCsv, saveJson } from "../../lib/download.js";
import { ago, fmt, fmtDate, fmtMonth, plural } from "../../lib/format.js";
import { Calendar } from "../charts.jsx";
import { Btn, Downloads, Notice, Panel, Picker, Tools } from "../ui.jsx";
import { Virtual } from "../Virtual.jsx";
import { NarrowSearch, NarrowTools, Row, useNarrow } from "./Datasets.jsx";
import { Details } from "./Details.jsx";
import { to } from "./route.js";

const EMPTY = [];
const Fact = ({ label, children, note }) => <div><dt>{label}</dt><dd>{children}{note && <small>{note}</small>}</dd></div>;

export function Account({ archive, username }) {
  const [found, setFound] = useState(null), [list, setList] = useState("all"), [open, setOpen] = useState(null), [picked, setYear] = useState(null);
  useEffect(() => { let live = true; loadAccount(archive, username).then((f) => live && setFound(f)); return () => { live = false; }; }, [archive, username]);
  const from = useMemo(() => new Map((found || EMPTY).map((f) => [f.record, f.ds])), [found]);
  const lists = useMemo(() => { const n = new Map(); for (const { ds } of found || EMPTY) n.set(ds, (n.get(ds) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); }, [found]);
  const records = useMemo(() => (found || EMPTY).filter((f) => list === "all" || f.ds.key === list).map((f) => f.record), [found, list]);
  const n = useNarrow(records);
  const days = useMemo(() => { const m = new Map(); for (const r of records) if (r.when) m.set(dayOf(r.when), (m.get(dayOf(r.when)) || 0) + 1); return m; }, [records]);
  const years = useMemo(() => [...new Set([...days.keys()].map((d) => new Date(d * 86400e3).getUTCFullYear()))].sort((a, b) => b - a), [days]);
  // Conversations only have display names, so one is linked only when the name is certain.
  const names = new Set((found || EMPTY).flatMap((f) => (f.record.fields.some((x) => /^username$/i.test(x.label) && x.value.toLowerCase() === username) ? f.record.fields.filter((x) => /^name$/i.test(x.label)).map((x) => x.value) : [])));
  const chats = names.size === 1 ? archive.threads.filter((t) => t.people.length <= 2 && names.has(t.title)) : EMPTY;
  const own = username === archive.profile.username, c = archive.connections, entry = (l) => l?.find(([u]) => u === username);
  const follower = entry(c?.followers), following = entry(c?.following);
  const relation = (has, e) => (!has ? "Not in this export" : e ? "Yes" : "No"), since = (e) => e?.[1] && `since ${fmtDate(e[1])}`;
  if (!found) return <p className="empty">Looking through your export…</p>;
  const dated = found.filter((f) => f.record.when), year = years.includes(picked) ? picked : years[0];
  return (
    <>
      <div className="toolbar">
        <Btn href={`https://www.instagram.com/${encodeURIComponent(username)}/`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" />Open on Instagram</Btn>
        {chats.length === 1 && <Btn href={to("messages", chats[0].key)}>Messages with {chats[0].title} ({fmt(chats[0].count)})</Btn>}
      </div>
      {own && <Notice title="This is your account">Instagram names you in these records. Many can be likes on comments, or items where it lists you instead of the other person. Pick a list below to see exactly which.</Notice>}
      <Panel title="At a glance">
        <dl className="facts three">
          <Fact label="In your export" note={plural(lists.length, "list")}>{plural(found.length, "record")}</Fact>
          {!own && <Fact label="Follows you" note={since(follower)}>{relation(c?.hasFollowers, follower)}</Fact>}
          {!own && <Fact label="You follow them" note={since(following)}>{relation(c?.hasFollowing, following)}</Fact>}
          {dated.length > 0 && <Fact label="First" note={dated.at(-1).ds.name}>{fmtDate(dated.at(-1).record.when)}</Fact>}
          {dated.length > 0 && <Fact label="Latest" note={`${dated[0].ds.name}, ${ago(dated[0].record.when)}`}>{fmtDate(dated[0].record.when)}</Fact>}
        </dl>
      </Panel>
      {lists.length > 0 && <nav className="chips" aria-label="Where this account appears">{[["all", "Everything", found.length], ...lists.map(([ds, count]) => [ds.key, ds.name, count])].map(([k, name, count]) => <button key={k} type="button" aria-pressed={k === list} onClick={() => setList(k)}>{name}<span>{fmt(count)}</span></button>)}</nav>}
      {years.length > 0 && <Panel title="By day" side={years.length > 1 && <Picker label="Calendar year" value={String(year)} onChange={(v) => setYear(Number(v))} options={years.map((y) => [y, y])} />}><Calendar days={days} year={year} name="records" /></Panel>}
      {!found.length ? <p className="empty">Nothing in this export names @{username}.</p> : <>
        <Tools search={records.length > 1 && <NarrowSearch n={n} name="these records" />} changed={`${n.key}|${list}`} onReset={n.filtered ? n.reset : null} status={n.filtered ? `${fmt(n.shown.length)} of ${plural(records.length, "record")}` : plural(records.length, "record")}>
          {records.length > 1 && <NarrowTools n={n} />}
          <Downloads items={[["Spreadsheet (CSV)", () => saveCsv(recordsCsv(n.shown), username)], ["Data (JSON)", () => saveJson(n.shown, username)]]} />
        </Tools>
        {n.shown.length ? <Virtual key={`${n.key}|${list}`} items={n.shown} estimate={72} className="records" label={`Records about @${username}`} where={(r) => (r.when ? fmtMonth(monthOf(r.when)) : "")}>{(r, i) => <Row archive={archive} r={r} parts={n.parts} source={<div className="source">{from.get(r)?.name}</div>} onOpen={() => setOpen(i)} />}</Virtual> : <p className="empty">Nothing matches.</p>}
      </>}
      {open !== null && n.shown[open] && <Details archive={archive} records={n.shown} index={open} name="Record" onClose={() => setOpen(null)} />}
    </>
  );
}

// The first view: totals, activity over time, the people you interact with most, and a directory of the export.
import { Heart, Images, MessageCircle, MessageSquareText, Play, UserPlus, Users } from "lucide-react";
import { startTransition, useEffect, useMemo, useState } from "react";
import { combine, duration, SECTIONS } from "../../lib/archive.js";
import { compare } from "../../lib/export-lib.js";
import { ago, bytes, fmt, fmtDate, fmtDateTime, fmtDayNumber, fmtMonth, plural } from "../../lib/format.js";
import { shades } from "../../lib/shades.js";
import { savedDate } from "../../lib/saved.js";
import { BarChart, Bars, Calendar, Heatmap } from "../charts.jsx";
import { Notice, Panel, Picker, Segmented, Stat } from "../ui.jsx";
import { inSection } from "./Datasets.jsx";
import { to } from "./route.js";

const ICONS = { Messages: MessageCircle, "Posts and stories": Images, Likes: Heart, Comments: MessageSquareText, Followers: Users, Following: UserPlus };
const LAUNCH = 2010 * 12 + 9; // Instagram's first month. Earlier dates in an export are placeholders.
const total = (list) => list.reduce((n, x) => n + x.count, 0);
const stem = (d) => d.key.slice(d.key.lastIndexOf("/") + 1);

function monthRows(list) {
  const sum = new Map();
  for (const x of list) for (const [m, n] of x.months) if (m >= LAUNCH) sum.set(m, (sum.get(m) || 0) + n);
  if (!sum.size) return [];
  const keys = [...sum.keys()], rows = [];
  for (let m = Math.min(...keys), end = Math.max(...keys); m <= end; m++) rows.push({ label: fmtMonth(m), full: fmtMonth(m), pos: sum.get(m) || 0 });
  return rows;
}

export function Overview({ archive, saved, viewId }) {
  const { datasets, threads } = archive;
  const groups = useMemo(() => {
    const act = datasets.filter((d) => d.section === "activity");
    const by = (re, from = act) => from.filter((d) => re.test(stem(d)));
    return [
      ["Messages", threads, to("messages")],
      ["Posts and stories", datasets.filter((d) => d.section === "content"), to("content")],
      ["Likes", by(/^liked_/), null],
      ["Comments", by(/comments$/).filter((d) => !/^liked_/.test(stem(d))), null],
      ["Searches", datasets.filter((d) => d.section === "searches" && /search/.test(stem(d))), to("searches")],
      ["Followers", datasets.filter((d) => /^followers$/.test(stem(d))), to("followers")],
      ["Following", datasets.filter((d) => /^following$/.test(stem(d))), to("followers")],
    ].map(([name, list, href]) => ({ name, list, count: total(list), href: href || (list[0] && to(list[0].section, list[0].key)) })).filter((g) => g.count);
  }, [archive]);

  const people = useMemo(() => {
    const direct = threads.filter((t) => t.people.length <= 2).sort((a, b) => b.count - a.count);
    const accounts = (list) => list.map(([u, n]) => ({ name: `@${u}`, value: n, href: to("who", u) }));
    return [
      ["People you message most", direct.map((t) => ({ key: t.key, name: t.title, value: t.count, href: to("messages", t.key) }))],
      ["Whose posts you like most", accounts(archive.likedAccounts), archive.self.likedAccounts],
      ["Whose posts you comment on most", accounts(archive.commentedAccounts), archive.self.commentedAccounts],
      ["Whose comments you like most", accounts(archive.likedCommentAccounts), archive.self.likedCommentAccounts],
    ].filter(([, rows]) => rows.length);
  }, [archive]);

  // The charts come right after, in small steps, so the page can be used at once on a slow phone.
  const [rest, setRest] = useState(false);
  useEffect(() => { startTransition(() => setRest(true)); }, []);

  const sub = (g) => (g.name === "Messages" ? `${plural(threads.length, "conversation")}` : null);
  return (
    <>
      <MakeWrapped groups={groups} />
      {groups.length > 0 && <section className="stats" aria-label="Totals">{groups.filter((g) => g.name !== "Searches").map((g) => <Stat key={g.name} icon={ICONS[g.name]} label={g.name} value={fmt(g.count)} sub={sub(g)} href={g.href} />)}</section>}
      <Changes saved={saved} viewId={viewId} />
      {rest && <>
      <Glance archive={archive} groups={groups} />
      <Daily groups={groups} />
      <Activity groups={groups} />
      <Rhythm groups={groups} />
      {people.length > 0 && <div className={`cols${people.length === 3 ? " three" : ""}`}>{people.map(([title, rows, own]) => <Panel key={title} title={title}><div className="tall" tabIndex={0} role="region" aria-label={title}><Bars rows={rows} /></div>{own > 0 && <p className="muted small own">Not counting <a href={to("who", archive.profile.username)}>your own account</a> ({fmt(own)}).</p>}</Panel>)}</div>}
      <Years groups={groups} />
      <Storage archive={archive} />
      <Directory archive={archive} />
      </>}
      {archive.problems.length > 0 && <Notice warn title={`${plural(archive.problems.length, "file")} couldn't be read`}>The rest of the export is fine. <a href={to("files")}>See which ones</a></Notice>}
    </>
  );
}

/** The way into Wrapped. It opens and starts playing. The squares are your last weeks of activity. */
function MakeWrapped({ groups }) {
  const cells = useMemo(() => {
    const { days } = combine(groups.filter((g) => YOURS.has(g.name)).flatMap((g) => g.list));
    if (!days.size) return null;
    const end = Math.max(...days.keys()), counts = Array.from({ length: 84 }, (_, i) => days.get(end - 83 + i) || 0), level = shades(counts);
    return counts.map(level);
  }, [groups]);
  if (!cells) return null;
  return (
    <a className="make-wrapped" href={to("wrapped", "play")}>
      <span className="mw-text"><strong>Make your Wrapped</strong><span>Your inner circle, your rabbit holes and your Instagram archetype, in a story made to share.</span><span className="mw-go"><Play size={20} aria-hidden="true" />Make my Wrapped</span></span>
      <span className="mw-cells" aria-hidden="true">{cells.map((l, i) => <i key={i} style={{ opacity: [.1, .28, .48, .72, 1][l] }} />)}</span>
    </a>
  );
}

function Changes({ saved, viewId }) {
  const i = saved.findIndex((s) => s.id === viewId), prev = saved[i - 1], cur = saved[i];
  if (!prev || !prev.hasFollowers || !cur.hasFollowers) return null;
  const c = compare(prev, cur);
  return <Notice title={`Since your export from ${fmtDate(savedDate(prev) / 1000)}`}>{plural(c.gained.length, "new follower")}, {plural(c.lost.length, "person", "people")} unfollowed you. <a href={to("followers")}>See who</a></Notice>;
}

function Daily({ groups }) {
  const options = groups.filter((g) => YOURS.has(g.name) && g.list.some((x) => x.days.size)), [name, setName] = useState("all"), [picked, setYear] = useState(null);
  const { days, years } = useMemo(() => {
    const { days } = combine(options.filter((g) => name === "all" || g.name === name).flatMap((g) => g.list));
    return { days, years: [...new Set([...days.keys()].map((d) => new Date(d * 86400e3).getUTCFullYear()))].filter((y) => y >= 2010).sort((a, b) => b - a) };
  }, [groups, name]);
  if (!years.length) return null;
  const year = years.includes(picked) ? picked : years[0];
  const open = (d) => { const t = new Date(d * 86400e3); location.hash = to("timeline", String(t.getUTCFullYear() * 12 + t.getUTCMonth())); };
  return (
    <Panel title="Activity by day" side={<div className="side-tools"><Picker label="Year" value={String(year)} onChange={(v) => setYear(Number(v))} options={years.map((y) => [y, y])} /><Picker label="Activity by day for" value={name} onChange={setName} options={[["all", "Everything"], ...options.map((g) => [g.name, g.name])]} /></div>}>
      <Calendar days={days} year={year} name={name === "all" ? "events" : name.toLowerCase()} onPick={open} />
    </Panel>
  );
}

function Activity({ groups }) {
  const options = groups.filter((g) => g.list.some((x) => x.months.size));
  const [name, setName] = useState(options[0]?.name);
  const rows = useMemo(() => monthRows(options.find((g) => g.name === name)?.list || []), [name, groups]);
  if (!options.length || !rows.length) return null;
  const top = rows.reduce((a, b) => (b.pos > a.pos ? b : a));
  return (
    <Panel title="Activity by month" side={<Segmented label="Activity" value={name} onChange={setName} options={options.map((g) => [g.name, g.name])} />}>
      <p className="totals"><span>Busiest month: <b>{top.full}</b>, with {fmt(top.pos)}</span></p>
      <BarChart rows={rows} name={name} height={220} />
    </Panel>
  );
}

function Directory({ archive }) {
  return (
    <Panel title="Everything in this export">
      <div className="contents">
        {Object.entries(SECTIONS).map(([id, name]) => {
          const list = inSection(archive, id).filter((d) => d.count).map((d) => [d.key, d.name, d.count]);
          if (id === "messages" && archive.threads.length) list.unshift(["", "Conversations", archive.threads.length]);
          return list.length > 0 && (
            <div key={id}><h3>{name}</h3><ul className="plain">{list.map(([key, text, n]) => <li key={key}><a href={to(id, key)}>{text}<span>{fmt(n)}</span></a></li>)}</ul></div>
          );
        })}
      </div>
    </Panel>
  );
}

const YOURS = new Set(["Messages", "Posts and stories", "Likes", "Comments", "Searches"]);
const Fact = ({ label, children, note }) => <div><dt>{label}</dt><dd>{children}{note && <small>{note}</small>}</dd></div>;

function Glance({ archive, groups }) {
  const c = useMemo(() => combine(groups.filter((g) => YOURS.has(g.name)).flatMap((g) => g.list)), [groups]);
  const { threads, me } = archive;
  const k = threads.reduce((a, t) => { for (const x in t.kinds) a[x] = (a[x] || 0) + t.kinds[x]; return a; }, {});
  const sent = me ? threads.reduce((n, t) => n + (t.senders.get(me) || 0), 0) : null, all = total(threads);
  if (!c.count || !c.from) return null;
  return (
    <Panel title="At a glance">
      <dl className="facts three">
        <Fact label="First activity" note={ago(c.from)}>{fmtDateTime(c.from)}</Fact>
        <Fact label="Latest activity" note={ago(c.to)}>{fmtDateTime(c.to)}</Fact>
        <Fact label="Days active" note={`${Math.round((c.days.size / Math.max(1, (c.to - c.from) / 86400)) * 100)}% of all days since`}>{fmt(c.days.size)}</Fact>
        <Fact label="Busiest day" note={plural(c.busiest[1], "event")}>{fmtDayNumber(c.busiest[0])}</Fact>
        <Fact label="Longest streak" note={`ended ${fmtDayNumber(c.streak.end)}`}>{plural(c.streak.days, "day")} in a row</Fact>
        {sent !== null && <Fact label="Messages sent" note={`${fmt(all - sent)} received`}>{fmt(sent)}</Fact>}
        {all > 0 && <Fact label="Photos and videos in chats" note={plural(k.audio, "voice message")}>{fmt(k.photos + k.videos)}</Fact>}
        {all > 0 && <Fact label="Calls" note={k.callSeconds > 0 && `${duration(k.callSeconds)} in total`}>{fmt(k.calls)}</Fact>}
        {all > 0 && <Fact label="Shared posts and links" note={plural(k.reactions, "reaction")}>{fmt(k.shares)}</Fact>}
      </dl>
    </Panel>
  );
}

function Rhythm({ groups }) {
  const options = groups.filter((g) => g.list.some((x) => x.days.size)), [name, setName] = useState(options[0]?.name);
  const c = useMemo(() => combine(options.find((g) => g.name === name)?.list || []), [name, groups]);
  if (!options.length) return null;
  return <Panel title="Time of day" side={<Segmented label="Time of day for" value={name} onChange={setName} options={options.map((g) => [g.name, g.name])} />}><Heatmap hours={c.hours} name={name.toLowerCase()} /></Panel>;
}

function Years({ groups }) {
  const { cols, rows } = useMemo(() => {
    const cols = groups.filter((g) => g.list.some((x) => x.months.size)), years = new Map();
    cols.forEach((g, i) => { for (const x of g.list) for (const [m, n] of x.months) if (m >= LAUNCH) { const y = Math.floor(m / 12); if (!years.has(y)) years.set(y, cols.map(() => 0)); years.get(y)[i] += n; } });
    return { cols, rows: [...years].sort((a, b) => b[0] - a[0]) };
  }, [groups]);
  if (!rows.length) return null;
  return (
    <Panel title="Year by year">
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Year by year"><table>
        <thead><tr><th>Year</th>{cols.map((g) => <th key={g.name}>{g.name}</th>)}</tr></thead>
        <tbody>{rows.map(([y, ns]) => <tr key={y}><td>{y}</td>{ns.map((n, i) => <td key={i} className={n ? undefined : "muted"}>{fmt(n)}</td>)}</tr>)}</tbody>
      </table></div>
    </Panel>
  );
}

function Storage({ archive }) {
  const names = { image: "photo", video: "video", audio: "audio file", file: "data file" };
  const rows = Object.entries(archive.storage).filter(([, s]) => s.count).sort((a, b) => b[1].size - a[1].size)
    .map(([k, s]) => ({ key: k, name: plural(s.count, names[k]), value: s.size, amount: bytes(s.size) }));
  return <Panel title="What takes up space" side={<a className="small" href={to("files")}>All files</a>}><Bars rows={rows} /></Panel>;
}

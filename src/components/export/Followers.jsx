// Followers and following: who doesn't follow back, what changed since the last export, and the other
// connection lists (blocked, close friends, requests and so on) when an export is open.
import { ArrowLeftRight, History, UserMinus, UserPlus, Users, UserX } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { monthOf } from "../../lib/archive.js";
import { analyze, compare, isFollowersFile, isFollowingFile } from "../../lib/export-lib.js";
import { saveCsv, toCsv } from "../../lib/download.js";
import { ago, fmt, fmtDate, fmtDateTime, fmtMonth, plural } from "../../lib/format.js";
import { fold, hits, terms } from "../../lib/search.js";
import { Virtual } from "../Virtual.jsx";
import { audience, clearAccounts, fame, personFilters, sortPeople, sortsFor } from "../../lib/accounts.js";
import { savedDate } from "../../lib/saved.js";
import { Btn, Confirm, Downloads, Panel, Picker, Search, Segmented, Stat, Tools } from "../ui.jsx";
import { DatasetSection, inSection } from "./Datasets.jsx";
import { Ext } from "./Fields.jsx";
import { LookUp, PersonInfo, useAccounts } from "./People.jsx";
import { to, useRoute } from "./route.js";

const Profile = ({ u }) => <Ext href={`https://www.instagram.com/${encodeURIComponent(u)}/`}>@{u}</Ext>;
const day = (s) => fmtDate(savedDate(s) / 1000);

export function Followers({ demo, archive, saved, viewId, onView, onChange }) {
  const route = useRoute();
  const others = archive ? inSection(archive, "followers").filter((d) => !d.files.some((f) => isFollowersFile(f) || isFollowingFile(f))) : [];
  const i = saved.findIndex((s) => s.id === viewId), at = i < 0 ? saved.length - 1 : i, snap = saved[at];
  const wanted = others.some((d) => d.key === route.key && d.count) ? route.key : "";
  const [tab, setTab] = useState(wanted ? "other" : "main");
  const [seenKey, setSeenKey] = useState(wanted);
  if (wanted !== seenKey) { setSeenKey(wanted); if (wanted) setTab("other"); }
  const showOther = others.length > 0 && (tab === "other" || !snap);
  return (
    <>
      {others.length > 0 && snap && <div style={{ marginBottom: 18 }}><Segmented label="Lists" value={showOther ? "other" : "main"} onChange={setTab} options={[["main", "Followers and following"], ["other", "Other lists"]]} /></div>}
      {showOther ? <DatasetSection archive={archive} section="followers" active={route.key} sets={others} />
        : snap && <><Snapshot key={snap.id} snap={snap} prev={saved[at - 1]} linked={Boolean(archive)} demo={demo} /><Saved demo={demo} saved={saved} current={snap} onView={onView} onChange={onChange} /></>}
    </>
  );
}

const LISTS = [
  ["notFollowingBack", "Don't follow you back", "People you follow who don't follow you."],
  ["fans", "You don't follow back", "People who follow you that you don't follow."],
  ["followers", "Followers", "Everyone who followed you when you made this export."],
  ["following", "Following", "Everyone you followed when you made this export."],
];

function Snapshot({ snap, prev, linked, demo }) {
  const a = useMemo(() => {
    const newest = (l) => [...l].sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0));
    const r = analyze(snap);
    return { ...r, lists: { notFollowingBack: r.notFollowingBack, fans: r.fans, followers: newest(snap.followers), following: newest(snap.following) } };
  }, [snap]);
  const both = snap.hasFollowers && snap.hasFollowing;
  const usable = LISTS.filter(([k]) => (k === "followers" ? snap.hasFollowers : k === "following" ? snap.hasFollowing : both));
  const [list, setList] = useState(usable[0][0]), [query, setQuery] = useState(""), [sort, setSort] = useState("date"), [only, setOnly] = useState("all");
  const look = useAccounts(demo);
  const q = useDeferredValue(query);
  const known = look.accounts, all = a.lists[list];
  const filters = useMemo(() => personFilters(all, known), [all, known]);
  const filter = filters.find((f) => f.id === only) || filters[0];
  const rows = useMemo(() => {
    const parts = terms(q.replace(/^\s*@/, ""));
    const text = ([u]) => fold([u, known[u]?.wiki?.name, known[u]?.wiki?.about].filter(Boolean).join("\n"));
    return sortPeople(all.filter((p) => filter.test(known[p[0]]) && (!parts.length || hits(text(p), parts))), known, sort);
  }, [all, q, known, sort, filter.id]);
  const names = useMemo(() => all.map(([u]) => u), [all]);
  const looked = names.some((u) => known[u]), key = `${list}|${q}|${sort}|${filter.id}|${looked}`;
  const sheet = () => toCsv([["Username", "Date (UTC)", "Profile", "Name", "Known as", "About", "Verified on Wikidata", "Followers on Wikidata", "Followers as of"], ...rows.map(([u, ts]) => {
    const i = known[u], w = i?.wiki || {};
    return [u, ts ? new Date(ts * 1000).toISOString() : "", `https://www.instagram.com/${u}/`, w.name || "", fame(i)?.label || "", w.about || "", w.verified ? "Yes" : "", audience(i) ?? "", w.asOf || ""];
  })]);
  return (
    <>
      <section className="stats" aria-label="Totals">
        {snap.hasFollowers && <Stat icon={Users} label="Followers" value={fmt(a.followers)} />}
        {snap.hasFollowing && <Stat icon={UserPlus} label="Following" value={fmt(a.following)} />}
        {both && <><Stat icon={ArrowLeftRight} label="Follow each other" value={fmt(a.mutual)} /><Stat icon={UserX} label="Don't follow you back" value={fmt(a.notFollowingBack.length)} /><Stat icon={UserMinus} label="You don't follow back" value={fmt(a.fans.length)} /></>}
      </section>
      {!both && <p className="muted small">This export only has your {snap.hasFollowers ? "followers" : "following list"}, so there's nothing to compare it with.</p>}
      {prev && <Changes prev={prev} snap={snap} look={look} />}
      <section className="panel">
        <div style={{ marginBottom: 14 }}><Segmented label="Which list" value={list} onChange={setList} options={usable} /></div>
        <p className="muted small">{LISTS.find(([k]) => k === list)[2]}</p>
        <LookUp look={look} names={names} />
        <Tools search={<Search label={looked ? "Search people" : "Search usernames"} value={query} onChange={setQuery} />} changed={key} status={rows.length === all.length ? plural(all.length, "person", "people") : `${fmt(rows.length)} of ${plural(all.length, "person", "people")}`} onReset={query || filter.id !== "all" ? () => { setQuery(""); setOnly("all"); } : null}>
          {filters.length > 1 && <Picker label="Show" value={filter.id} onChange={setOnly} options={filters.map((f) => [f.id, `${f.label} (${fmt(f.count)})`])} />}
          <Picker label="Sort by" value={sort} onChange={setSort} options={sortsFor(looked)} />
          <Downloads items={[["Spreadsheet (CSV)", () => saveCsv(sheet(), LISTS.find(([k]) => k === list)[1])]]} />
        </Tools>
        {rows.length ? <Virtual key={key} items={rows} min={looked ? 320 : 240} gap={0} estimate={looked ? 96 : 57} className={`people${looked ? " rich" : ""}`} label={LISTS.find(([k]) => k === list)[1]} where={([, ts]) => (sort === "date" || sort === "old") && ts ? fmtMonth(monthOf(ts)) : ""}>{([u, ts]) => (
          <div className="who-row"><div className="person"><Profile u={u} /><PersonInfo info={known[u]} /></div>{ts && <time dateTime={new Date(ts * 1000).toISOString()} title={fmtDateTime(ts)}>{fmtDate(ts)}<span>{ago(ts)}</span></time>}{linked && <Btn icon kind="quiet" size="1" href={to("who", u)} aria-label={`Everything about @${u}`} title="Everything in your export about this account"><History size={16} /></Btn>}</div>
        )}</Virtual> : <p className="empty">Nobody matches.</p>}
      </section>
    </>
  );
}

function Changes({ prev, snap, look }) {
  const c = useMemo(() => compare(prev, snap), [prev, snap]);
  const fol = prev.hasFollowers && snap.hasFollowers, ing = prev.hasFollowing && snap.hasFollowing;
  const groups = [fol && ["New followers", c.gained, ""], fol && ["Unfollowed you", c.lost, ""], ing && ["You followed", c.startedFollowing, ""], ing && ["You unfollowed", c.stoppedFollowing, ""]].filter(Boolean);
  if (!groups.length) return null;
  const names = [...new Set([c.lost, c.gained, c.startedFollowing, c.stoppedFollowing].flat())];
  return (
    <Panel title={`Since your export from ${day(prev)}`}>
      {names.length > 0 && <LookUp look={look} names={names} brief />}
      <div className="change-grid">
        {groups.map(([title, names, color]) => (
          <div key={title}><h3><span className={color}>{fmt(names.length)}</span>{title}</h3>
            {names.length ? <ul className="plain" tabIndex={0} aria-label={title}>{names.map((u) => <li key={u}><Profile u={u} /><PersonInfo info={look.accounts[u]} /></li>)}</ul> : <p className="muted small">Nobody</p>}</div>
        ))}
      </div>
      <p className="muted small" style={{ margin: "14px 0 0" }}>People who deleted or deactivated their account, or blocked you, also count as unfollowed.</p>
    </Panel>
  );
}

function Saved({ demo, saved, current, onView, onChange }) {
  return (
    <Panel title="Saved for comparison" side={<Confirm title="Delete all saved lists?" text="This deletes the followers and following lists from every export saved in this browser, and what was looked up about the people in them. Your export files aren't touched." action="Delete all" onConfirm={() => { onChange([]); if (!demo) clearAccounts(); }}><Btn kind="danger" size="1">Delete all</Btn></Confirm>}>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Exported</th><th>Followers</th><th>Following</th><th><span className="sr">Actions</span></th></tr></thead>
          <tbody>{[...saved].reverse().map((s) => (
            <tr key={s.id}><td>{day(s)}</td><td>{s.hasFollowers ? fmt(s.followers.length) : "–"}</td><td>{s.hasFollowing ? fmt(s.following.length) : "–"}</td>
              <td className="acts">{s === current ? <span className="muted" >Showing</span> : <Btn size="1" onClick={() => onView(s.id)}>Show</Btn>}
                <Confirm title={`Delete the lists from ${day(s)}?`} text="Later exports can no longer be compared with this one. Your export file isn't touched." action="Delete" onConfirm={() => onChange(saved.filter((x) => x !== s))}><Btn kind="danger" size="1" aria-label={`Delete the lists from ${day(s)}`}>Delete</Btn></Confirm></td></tr>
          ))}</tbody>
        </table>
      </div>
      <p className="muted small" style={{ margin: "12px 0 0" }}>Only followers and following, and anything you looked up about them, are saved in this browser. Clearing its site data deletes them too.</p>
    </Panel>
  );
}

// Any part of the export as a searchable list, gallery or details sheet, whichever fits what's in it.
import { Info } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { headline, loadDataset, monthOf } from "../../lib/archive.js";
import { bytes, compact, fmt, fmtDate, fmtDateTime, fmtMonth, fmtTime, plural } from "../../lib/format.js";
import { mediaEntries, recordsCsv, saveCsv, saveJson, saveZip } from "../../lib/download.js";
import { facets, monthsIn, narrow, terms } from "../../lib/search.js";
import { Btn, Downloads, Marked, Notice, Picker, Search, Segmented, Tools } from "../ui.jsx";
import { Virtual } from "../Virtual.jsx";
import { Ext, Fields, FieldValue } from "./Fields.jsx";
import { Details } from "./Details.jsx";
import { Thumb } from "./Media.jsx";
import { to } from "./route.js";

const FIRST = /^(posts|liked posts|personal information)$/i;
export const inSection = (archive, section) => archive.datasets.filter((d) => d.section === section)
  .sort((a, b) => FIRST.test(b.name) - FIRST.test(a.name) || b.count - a.count || a.name.localeCompare(b.name));

/** A section: a chip for each part, and the chosen one below. */
export function DatasetSection({ archive, section, active, sets = inSection(archive, section) }) {
  const full = sets.filter((d) => d.count), empty = sets.filter((d) => !d.count);
  const ds = full.find((d) => d.key === active) || full[0];
  return (
    <>
      {full.length > 1 && <nav className="chips" aria-label="Lists in this section">{full.map((d) => <a key={d.key} href={to(section, d.key)} aria-current={d === ds ? "true" : undefined}>{d.name}<span>{compact(d.count)}</span></a>)}</nav>}
      {ds && <Dataset key={ds.key} archive={archive} ds={ds} />}
      {empty.length > 0 && <p className="muted small" style={{ marginTop: 28 }}>Included in the export but empty: {empty.map((d) => d.name).join(", ")}.</p>}
    </>
  );
}

const TYPES = [["image", "Photos"], ["video", "Videos"], ["text", "Without media"], ["other", "Other files"]];
const NONE = { query: "", year: 0, month: 0, type: "", account: "" };

/** Search, filters and order for a list of records: {state, set, shown, parts, ...}. */
export function useNarrow(records) {
  const [state, setState] = useState({ ...NONE, sort: "new" });
  const set = (part) => setState((s) => ({ ...s, ...part }));
  const late = useDeferredValue(state);
  const f = useMemo(() => facets(records), [records]);
  const months = useMemo(() => (state.year ? monthsIn(records, state.year) : []), [records, state.year]);
  const shown = useMemo(() => narrow(records, late), [records, late]);
  const parts = useMemo(() => terms(late.query), [late.query]);
  const filtered = Object.keys(NONE).some((k) => late[k]);
  return { state, set, shown, parts, months, facets: f, filtered, key: JSON.stringify(late), reset: () => set(NONE) };
}

export const NarrowSearch = ({ n, name }) => <Search label={`Search ${name.toLowerCase()}`} value={n.state.query} onChange={(query) => n.set({ query })} />;

export function NarrowTools({ n }) {
  const { state, set, months, facets: { years, types, accounts } } = n;
  const kinds = TYPES.filter(([t]) => types.get(t)), repeat = accounts.length > 1 && accounts[0][1] > 1;
  const pick = (k, number) => (v) => set({ [k]: v === "all" ? (number ? 0 : "") : number ? Number(v) : v });
  return (
    <>
      {years.length > 1 && <Picker label="Year" value={String(state.year || "all")} onChange={(v) => set({ year: v === "all" ? 0 : Number(v), month: 0 })} options={[["all", "All years"], ...years.map((y) => [y, y])]} />}
      {months.length > 1 && <Picker label="Month" value={String(state.month || "all")} onChange={pick("month", true)} options={[["all", "All months"], ...months.map((m) => [m, fmtMonth(m)])]} />}
      {kinds.length > 1 && <Picker label="Type" value={state.type || "all"} onChange={pick("type")} options={[["all", "All types"], ...kinds.map(([t, l]) => [t, `${l} (${compact(types.get(t))})`])]} />}
      {repeat && <Picker label="Account" value={state.account || "all"} onChange={pick("account")} options={[["all", "All accounts"], ...accounts.slice(0, 200).map(([a, c]) => [a, `@${a} (${compact(c)})`])]} />}
      <Picker label="Sort by" value={state.sort} onChange={(sort) => set({ sort })} options={[...(years.length ? [["new", "Newest first"], ["old", "Oldest first"]] : [["new", "Original order"]]), ["name", "A to Z"], ...(repeat ? [["account", "Most frequent account"]] : [])]} />
    </>
  );
}

const whenOf = (r) => (r.when ? fmtMonth(monthOf(r.when)) : "");
export const RecordList = ({ archive, records, parts, onOpen, ...rest }) => (
  <Virtual items={records} where={whenOf} estimate={62} className="records" {...rest}>{(r) => <Row archive={archive} r={r} parts={parts} onOpen={onOpen} />}</Virtual>
);
export const Gallery = ({ archive, records, name, onOpen, ...rest }) => (
  <Virtual items={records} where={whenOf} min={(w) => (w < 560 ? 105 : 158)} gap={6} estimate={(w, cols) => (w - 6 * (cols - 1)) / cols} {...rest}>{(r, i) => (r.media.length
    ? <Thumb archive={archive} uri={r.media[0].uri} count={r.media.length} date={r.when} label={`${r.title.slice(0, 80) || name}, ${fmtDate(r.when)}`} onClick={() => onOpen(r, i)} />
    : <button type="button" className="thumb words" onClick={() => onOpen(r, i)}>{headline(r).text.slice(0, 90)}</button>)}</Virtual>
);

const EMPTY = [];
export function Dataset({ archive, ds }) {
  const [state, setState] = useState({}), [open, setOpen] = useState(null), [look, setLook] = useState("");
  useEffect(() => {
    let live = true;
    loadDataset(archive, ds).then((records) => live && setState({ records }), (e) => live && setState({ error: e.message }));
    return () => { live = false; };
  }, [archive, ds]);
  const { error } = state, records = state.records || EMPTY, n = useNarrow(records), { shown } = n;
  const files = useMemo(() => mediaEntries(archive, shown), [archive, shown]);

  if (error) return <Notice warn title={`${ds.name} couldn't be read`}>{error}</Notice>;
  if (!state.records) return <p className="empty">Loading {ds.name.toLowerCase()}…</p>;
  const withMedia = records.filter((r) => r.media.length).length;
  const gallery = look ? look === "grid" : records.length > 1 && withMedia > records.length * .6;
  const sheet = !withMedia && records.length <= 6 && records.some((r) => r.fields.length > 1);
  const downloads = <Downloads items={[
    ["Spreadsheet (CSV)", () => saveCsv(recordsCsv(shown), ds.name)], ["Data (JSON)", () => saveJson(shown, ds.name)],
    files.length > 0 && [`Media (ZIP, ${plural(files.length, "file")})`, () => saveZip(files, ds.name), bytes(files.reduce((a, e) => a + e.size, 0))]]} />;
  if (sheet) return <>{<div className="toolbar">{downloads}</div>}{shown.map((r, i) => <Sheet key={i} archive={archive} r={r} onOpen={setOpen} />)}{open && <Details archive={archive} records={shown} index={shown.indexOf(open)} name={ds.name} onClose={() => setOpen(null)} />}</>;
  return (
    <>
      <Tools search={records.length > 1 && <NarrowSearch n={n} name={ds.name} />} changed={n.key} onReset={n.filtered ? n.reset : null} status={n.filtered ? `${fmt(shown.length)} of ${plural(records.length, "item")}` : summary(ds, records)}>
        {records.length > 1 && <NarrowTools n={n} />}
        {withMedia > 0 && <Segmented label="View as" value={gallery ? "grid" : "list"} onChange={setLook} options={[["grid", "Grid"], ["list", "List"]]} />}
        {downloads}
      </Tools>
      {!shown.length ? <p className="empty">Nothing matches. Try another word, or clear the filters.</p>
        : gallery ? <Gallery key={n.key} archive={archive} records={shown} name={ds.name} onOpen={setOpen} label={ds.name} />
        : <RecordList key={n.key} archive={archive} records={shown} parts={n.parts} onOpen={setOpen} label={ds.name} />}
      {open && <Details archive={archive} records={shown} index={shown.indexOf(open)} name={ds.name} onClose={() => setOpen(null)} />}
    </>
  );
}

function summary(ds, records) {
  const n = plural(records.length, "item");
  if (!ds.from) return n;
  const a = fmtDate(ds.from), b = fmtDate(ds.to);
  return a === b ? `${n}, ${a}` : `${n}, ${a} to ${b}`;
}

// Likes carry a thumbs-up on every row, which says nothing the list's name doesn't.
const isLikeMark = (f) => !f.label && /^[\p{Emoji_Presentation}\p{Extended_Pictographic}\ufe0f]{1,3}$/u.test(f.value);

export function Row({ archive, r, parts, onOpen, source }) {
  const { text, fields: all } = headline(r);
  const fields = all.filter((f) => !isLikeMark(f));
  const shown = <Marked text={text} parts={parts} />;
  const extra = r.group && r.group !== text ? [{ label: "", value: r.group }, ...fields] : fields;
  return (
    <div className={`rec${r.media.length ? " pic" : ""}`}>
      {r.media.length > 0 && <Thumb archive={archive} uri={r.media[0].uri} label="Open media" onClick={() => onOpen(r)} />}
      <div className="main">
        {source}{r.href ? <Ext href={r.href}>{shown}</Ext> : extra.length ? <b>{shown}</b> : shown}
        {extra.length > 0 && <div className="meta">{extra.filter((f) => f.value !== r.href).map((f, i) => <span key={i}>{f.label && `${f.label}: `}{parts?.length && !f.href && !f.when ? <Marked text={f.value} parts={parts} /> : <FieldValue f={f} />}</span>)}</div>}
      </div>
      <div className="end">
        {r.when && <time dateTime={new Date(r.when * 1000).toISOString()}>{fmtDate(r.when)}<span>{fmtTime(r.when)}</span></time>}
        <Btn icon kind="quiet" size="1" aria-label={`Details for ${text.slice(0, 60)}`} onClick={() => onOpen(r)}><Info size={17} /></Btn>
      </div>
    </div>
  );
}

function Sheet({ archive, r, onOpen }) {
  const title = r.title || r.group;
  return (
    <section className="sheet">
      {title && <h3>{r.href && r.title ? <Ext href={r.href}>{title}</Ext> : title}</h3>}
      {r.when && !r.media.length && !r.fields.some((f) => f.when === r.when) && <p className="muted small">{fmtDateTime(r.when)}</p>}
      {r.media.length > 0 && <div className="gallery" style={{ marginBottom: 12 }}>{r.media.map((m) => <Thumb key={m.uri} archive={archive} uri={m.uri} label="Open media" onClick={() => onOpen(r)} />)}</div>}
      <Fields fields={r.fields} />
      <Btn size="1" onClick={() => onOpen(r)}><Info size={14} aria-hidden="true" />All details</Btn>
    </section>
  );
}

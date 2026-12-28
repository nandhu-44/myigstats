// Every file in the export, including ones no other section shows.
import { Download } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { kindOf } from "../../lib/archive.js";
import { saveEntry, saveZip } from "../../lib/download.js";
import { bytes, fmtDateTime, plural } from "../../lib/format.js";
import { Btn, Downloads, Notice, Picker, Search, Segmented, Tools } from "../ui.jsx";
import { fold, hits, terms } from "../../lib/search.js";
import { Virtual } from "../Virtual.jsx";
import { Details } from "./Details.jsx";

const KINDS = [["all", "All"], ["image", "Photos"], ["video", "Videos"], ["audio", "Audio"], ["file", "Data and other"]];

const ORDERS = { name: () => 0, big: (a, b) => b.size - a.size, small: (a, b) => a.size - b.size, old: (a, b) => (a.modified || Infinity) - (b.modified || Infinity) || 0, new: (a, b) => (b.modified || 0) - (a.modified || 0) };
const asRecord = (e) => ({ title: "", when: null, href: null, group: "", media: [{ uri: e.path, title: "" }], fields: [] });

export function Files({ archive }) {
  const [kind, setKind] = useState("all"), [query, setQuery] = useState(""), [order, setOrder] = useState("name"), [open, setOpen] = useState(null);
  const all = useMemo(() => [...archive.entries.values()].sort((a, b) => ORDERS[order](a, b) || a.path.localeCompare(b.path)), [archive, order]);
  const q = useDeferredValue(query);
  const parts = useMemo(() => terms(q), [q]);
  const list = useMemo(() => all.filter((e) => (kind === "all" || kindOf(e.path) === kind) && hits(fold(e.path), parts)), [all, kind, parts]);
  const records = useMemo(() => list.map(asRecord), [list]);
  const size = useMemo(() => list.reduce((n, e) => n + e.size, 0), [list]);
  return (
    <>
      {archive.problems.length > 0 && <Notice warn title={`${plural(archive.problems.length, "file")} couldn't be read`}>{archive.problems.map((p) => <div key={p.path}>{p.path}: {p.message}</div>)}</Notice>}
      <Tools search={<Search label="Search file names" value={query} onChange={setQuery} />} changed={`${kind}|${q}|${order}`} status={`${plural(list.length, "file")}, ${bytes(size)}`} onReset={query || kind !== "all" ? () => { setQuery(""); setKind("all"); } : null}>
        <Segmented label="Type" value={kind} onChange={setKind} options={KINDS} />
        <Picker label="Order" value={order} onChange={setOrder} options={[["name", "By name"], ["big", "Largest first"], ["small", "Smallest first"], ["new", "Newest first"], ["old", "Oldest first"]]} />
        <Downloads items={[["These files (ZIP)", () => saveZip(list, `export-${kind}`), bytes(size)]]} />
      </Tools>
      {!list.length ? <p className="empty">No files match.</p> : <Virtual key={`${kind}|${q}|${order}`} items={list} estimate={45} label="Files">{(e) => (
        <div className="file"><button type="button" className="path" onClick={() => setOpen(e)}>{e.path}</button><span className="wide-only">{e.modified ? fmtDateTime(e.modified / 1000) : ""}</span><span className="size">{bytes(e.size)}</span>
          <Btn icon kind="quiet" size="1" aria-label={`Download ${e.path}`} onClick={() => saveEntry(e)}><Download size={16} /></Btn></div>
      )}</Virtual>}
      {open && <Details archive={archive} records={records} index={list.indexOf(open)} name="File" onClose={() => setOpen(null)} />}
    </>
  );
}

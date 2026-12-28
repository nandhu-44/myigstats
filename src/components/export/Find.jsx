// One search over the whole export: every list and every conversation.
import { MessageCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { monthOf, SECTIONS } from "../../lib/archive.js";
import { recordsCsv, saveCsv } from "../../lib/download.js";
import { compact, fmtDate, fmtMonth, fmtTime, plural } from "../../lib/format.js";
import { searchAll, terms } from "../../lib/search.js";
import { Btn, Downloads, Marked, Picker, Search, Tools } from "../ui.jsx";
import { Virtual } from "../Virtual.jsx";
import { Row } from "./Datasets.jsx";
import { Details } from "./Details.jsx";
import { to } from "./route.js";

// Kept while the export is open, so coming back from a result doesn't lose the search.
let last = null;
const sectionOf = (f) => (f.thread ? "messages" : f.ds.section);

export function Find({ archive }) {
  const kept = last?.archive === archive ? last : null;
  const [query, setQuery] = useState(kept?.query || ""), [found, setFound] = useState(kept?.found || []), [progress, setProgress] = useState(null), [ran, setRan] = useState(kept?.query || "");
  const [section, setSection] = useState("all"), [year, setYear] = useState("all"), [sort, setSort] = useState("new"), [open, setOpen] = useState(null);
  const box = useRef(null);
  useEffect(() => { box.current?.querySelector("input")?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const q = query.trim();
    if (q === ran && !progress) return;
    let live = true;
    const wait = setTimeout(async () => {
      if (q.length < 2) { last = null; setFound([]); setRan(q); setProgress(null); return; }
      const all = [];
      let drawn = performance.now();
      setRan(q); setFound([]); setSection("all"); setYear("all"); setProgress([0, 1]);
      await searchAll(archive, q, {
        stopped: () => !live, onFound: (f) => { for (const x of f) all.push(x); },
        onProgress: (n, total) => { if (live && performance.now() - drawn > 250) { drawn = performance.now(); setFound([...all]); setProgress([n, total]); } },
      });
      if (!live) return;
      last = { archive, query: q, found: all }; setFound(all); setProgress(null);
    }, 350);
    return () => { live = false; clearTimeout(wait); };
  }, [archive, query]);

  const parts = useMemo(() => terms(ran), [ran]);
  const sections = useMemo(() => { const n = new Map(); for (const f of found) n.set(sectionOf(f), (n.get(sectionOf(f)) || 0) + 1); return Object.entries(SECTIONS).filter(([id]) => n.has(id)).map(([id, name]) => [id, `${name} (${compact(n.get(id))})`]); }, [found]);
  const years = useMemo(() => [...new Set(found.filter((f) => f.when).map((f) => new Date(f.when * 1000).getFullYear()))].sort((a, b) => b - a), [found]);
  const shown = useMemo(() => found.filter((f) => (section === "all" || sectionOf(f) === section) && (year === "all" || (f.when && new Date(f.when * 1000).getFullYear() === Number(year))))
    .sort((a, b) => (sort === "old" ? (a.when ?? Infinity) - (b.when ?? Infinity) || 0 : (b.when ?? 0) - (a.when ?? 0))), [found, section, year, sort]);
  const records = useMemo(() => shown.map((f) => f.record), [shown]);
  const filtered = section !== "all" || year !== "all";
  return (
    <div ref={box}>
      <Tools search={<Search size="3" label="Search messages, posts, comments, likes…" value={query} onChange={setQuery} />} changed={`${ran}|${section}|${year}|${sort}`} onReset={filtered ? () => { setSection("all"); setYear("all"); } : null}
        status={progress ? `Searching… ${plural(found.length, "result")} so far (${Math.round((progress[0] / progress[1]) * 100)}%)` : ran.length > 1 ? plural(shown.length, "result") : ""}>
        {sections.length > 1 && <Picker label="Section" value={section} onChange={setSection} options={[["all", "Everywhere"], ...sections]} />}
        {years.length > 1 && <Picker label="Year" value={year} onChange={setYear} options={[["all", "All years"], ...years.map((y) => [y, y])]} />}
        {found.length > 1 && <Picker label="Sort by" value={sort} onChange={setSort} options={[["new", "Newest first"], ["old", "Oldest first"]]} />}
        {found.length > 0 && !progress && <Downloads items={[["Spreadsheet (CSV)", () => saveCsv(recordsCsv(records), `search-${ran}`)]]} />}
      </Tools>
      {ran.length < 2 ? <p className="empty">Looks through every message, comment, post, like, search and setting in the export. Put words in "quotes" to find an exact phrase.</p>
        : !shown.length ? !progress && <p className="empty">Nothing in this export matches.</p>
        : <Virtual key={`${ran}|${section}|${year}|${sort}`} items={shown} estimate={72} className="records" label="Results" where={(f) => (f.when ? fmtMonth(monthOf(f.when)) : "")}>{(f, i) => (f.thread
          ? <div className="rec"><div className="main"><div className="source"><MessageCircle size={13} aria-hidden="true" />{f.thread.title}</div><b>{f.from || "Unknown"}</b>: <Marked text={f.record.title || f.record.fields.find((x) => x.label === "Shared text")?.value || f.record.href || "Message"} parts={parts} /></div>
            <div className="end"><time>{fmtDate(f.when)}<span>{fmtTime(f.when)}</span></time><Btn size="1" href={to("messages", f.thread.key, f.when)}>Open chat</Btn></div></div>
          : <Row archive={archive} r={f.record} parts={parts} source={<div className="source">{f.ds.name}</div>} onOpen={() => setOpen(i)} />)}</Virtual>}
      {open !== null && records[open] && <Details archive={archive} records={records} index={open} name="Result" onClose={() => setOpen(null)} />}
    </div>
  );
}

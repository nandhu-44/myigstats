// Everything known about one item: its media at full size, every date, link and field, facts about the file,
// downloads, and the original data. Arrow keys move through an item's media, then on to the next item.
import { Dialog } from "@radix-ui/themes";
import { Check, ChevronLeft, ChevronRight, Copy, Download, ExternalLink, FolderDown, History, MapPin, X } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { accountOf, duration, findMedia, fixAll, kindOf, mimeOf } from "../../lib/archive.js";
import { fileName, mediaEntries, saveEntry, saveZip } from "../../lib/download.js";
import { ago, bytes, fmt, fmtFull } from "../../lib/format.js";
import { Btn, useTask } from "../ui.jsx";
import { Ext, FieldValue } from "./Fields.jsx";
import { Media } from "./Media.jsx";
import { to } from "./route.js";

export function CopyBtn({ text, children }) {
  const [done, setDone] = useState(false);
  const copy = () => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, () => {});
  return <Btn size="1" onClick={copy}>{done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{done ? "Copied" : children}</Btn>;
}

const When = ({ sec }) => <>{fmtFull(sec)} <span className="muted">({ago(sec)})</span></>;
const Row = ({ label, children }) => <><dt>{label}</dt><dd>{children}</dd></>;

/** Coordinates in the fields, if the photo or login has them. */
function place(fields) {
  const get = (re) => Number(fields.find((f) => re.test(f.label))?.value || NaN);
  const lat = get(/latitude/i), lon = get(/longitude/i);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=13/${lat}/${lon}` : null;
}

export function Details({ archive, records, index = 0, name = "Item", onClose }) {
  const [at, setAt] = useState({ r: index, m: 0 });
  const [facts, setFacts] = useState({});
  const [run, busy, failed] = useTask();
  const record = records[at.r], n = record.media.length, item = record.media[at.m], entry = item && findMedia(archive, item.uri);
  const files = n > 1 ? mediaEntries(archive, [record]) : [];
  const has = { prev: at.m > 0 || at.r > 0, next: at.m < n - 1 || at.r < records.length - 1 };
  function go(d) {
    if (d > 0 ? !has.next : !has.prev) return;
    setFacts({});
    if (at.m + d >= 0 && at.m + d < n) setAt({ r: at.r, m: at.m + d });
    else { const r = at.r + d; setAt({ r, m: d < 0 ? Math.max(0, records[r].media.length - 1) : 0 }); }
  }
  // Each photo in a carousel repeats its camera details.
  const fields = record.fields.filter((f, i, all) => all.findIndex((x) => x.label === f.label && x.of === f.of && x.value === f.value && x.when === f.when) === i);
  const caption = record.title || item?.title, map = place(record.fields), kind = entry && kindOf(entry.path);
  const arrows = (
    <>
      <Btn icon className="nav prev" aria-label="Previous" disabled={!has.prev} onClick={() => go(-1)}><ChevronLeft /></Btn>
      <Btn icon className="nav next" aria-label="Next" disabled={!has.next} onClick={() => go(1)}><ChevronRight /></Btn>
    </>
  );
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Content className={`box${item ? "" : " textonly"}`} maxWidth={item ? "1120px" : "620px"} aria-describedby={undefined}
        onKeyDown={(e) => { if (e.target.closest("video, audio, pre")) return; if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}>
        <Dialog.Title className="sr">{name} details</Dialog.Title>
        <div className="box-in">
          {item && (
            <div className="stage">
              <Media key={item.uri} archive={archive} uri={item.uri} alt={caption || "From your export"} controls onFacts={setFacts} />
              {(has.prev || has.next) && arrows}
              {n > 1 && <span className="count">{at.m + 1} of {n}</span>}
            </div>
          )}
          <div className="info">
            <div className="info-top">
              <span className="muted small">{name}{records.length > 1 && ` ${fmt(at.r + 1)} of ${fmt(records.length)}`}</span>
              <span className="info-nav">{!item && records.length > 1 && arrows}<Dialog.Close><Btn icon kind="quiet" aria-label="Close"><X size={18} /></Btn></Dialog.Close></span>
            </div>
            {caption && <p className="caption">{caption}</p>}
            {item?.title && item.title !== caption && <p className="caption">{item.title}</p>}
            <div className="info-actions">
              {entry && <Btn kind="primary" size="1" disabled={busy} onClick={() => run(() => saveEntry(entry))}><Download size={14} aria-hidden="true" />Download {kind === "file" ? "file" : kind === "image" ? "photo" : kind}</Btn>}
              {files.length > 1 && <Btn size="1" disabled={busy} onClick={() => run(() => saveZip(files, `${name}-${at.r + 1}`))}><FolderDown size={14} aria-hidden="true" />Download all {files.length}</Btn>}
              {record.href && <Btn size="1" href={record.href} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" />{/instagram\.com/.test(record.href) ? "Open on Instagram" : "Open link"}</Btn>}
              {accountOf(record) && <Btn size="1" href={to("who", accountOf(record))} onClick={onClose}><History size={14} aria-hidden="true" />All about @{accountOf(record)}</Btn>}
              {record.href && <CopyBtn text={record.href}>Copy link</CopyBtn>}
              {map && <Btn size="1" href={map} target="_blank" rel="noopener noreferrer"><MapPin size={14} aria-hidden="true" />Open map</Btn>}
            </div>
            {failed && <p className="down small">{failed}</p>}
            <dl>
              {record.when && <Row label="Date"><When sec={record.when} /></Row>}
              {item?.when && item.when !== record.when && <Row label="File added"><When sec={item.when} /></Row>}
              {record.group && <Row label="List">{record.group}</Row>}
              {fields.map((f, i) => <Fragment key={i}>{f.of && f.of !== fields[i - 1]?.of && <dt className="of">{f.of}</dt>}<Row label={f.label || "Value"}>{f.value ? <FieldValue f={{ ...f, when: null }} /> : <When sec={f.when} />}{f.value && f.when ? <><br /><When sec={f.when} /></> : null}</Row></Fragment>)}
              {record.href && !record.fields.some((f) => f.value === record.href) && <Row label="Link"><Ext href={record.href}>{record.href}</Ext></Row>}
            </dl>
            {item && (
              <>
                <h3>File</h3>
                <dl>
                  <Row label="Name">{fileName(item.uri)}</Row>
                  {entry ? (
                    <>
                      <Row label="Type">{mimeOf(entry.path)}</Row>
                      <Row label="Size">{bytes(entry.size)}</Row>
                      {facts.width > 0 && <Row label="Dimensions">{facts.width} × {facts.height}</Row>}
                      {facts.seconds > 0 && Number.isFinite(facts.seconds) && <Row label="Length">{duration(facts.seconds)}</Row>}
                      {entry.modified && <Row label="File date">{fmtFull(entry.modified / 1000)}</Row>}
                      <Row label="Location in export">{entry.path}</Row>
                    </>
                  ) : <Row label="Status">Not in the export you opened</Row>}
                </dl>
              </>
            )}
            {record.raw !== undefined && <details className="raw"><summary><ChevronRight aria-hidden="true" />Original data</summary><Raw data={record.raw} /></details>}
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}

function Raw({ data }) {
  const text = useMemo(() => JSON.stringify(fixAll(data), null, 2), [data]);
  return <><pre tabIndex={0}>{text}</pre><CopyBtn text={text}>Copy data</CopyBtn></>;
}

// Choosing an export: a ZIP (or several parts), JSON files, or an unzipped folder, by button or by dropping.
import { Progress } from "@radix-ui/themes";
import { ChevronRight, FileArchive, Lock, Play, RotateCw, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Preview } from "./Preview.jsx";
import { fmt } from "../../lib/format.js";
import { Btn, Notice } from "../basics.jsx";
import { ExportSteps } from "../ExportSteps.jsx";

/** Every file in a dropped folder, with its path. */
async function walk(entry, out) {
  if (entry.isFile) {
    const file = await new Promise((ok, no) => entry.file(ok, no));
    file.path = entry.fullPath.replace(/^\//, "");
    out.push(file);
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const e of batch) await walk(e, out);
    }
  }
  return out;
}

export function OpenFile({ saves, onChoose = () => {}, onOpen, progress, error, compact }) {
  const zip = useRef(null), folder = useRef(null), help = useRef(null);
  const [over, setOver] = useState(false), [steps, setSteps] = useState(!compact);
  const showSteps = () => { help.current.open = true; help.current.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); help.current.querySelector("summary").focus({ preventScroll: true }); };
  const [waiting, setWaiting] = useState(false);
  // React doesn't pass on a file input's "cancel".
  useEffect(() => { const stop = () => setWaiting(false), inputs = [zip.current, folder.current]; inputs.forEach((i) => i.addEventListener("cancel", stop)); return () => inputs.forEach((i) => i.removeEventListener("cancel", stop)); }, []);
  const choose = (input) => () => { onChoose(); setWaiting(true); input.current.click(); };
  const pick = (e) => { setWaiting(false); const files = [...e.target.files]; e.target.value = ""; onOpen(files, files[0]?.name); };
  async function drop(e) {
    e.preventDefault(); setOver(false);
    const items = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    const files = [...e.dataTransfer.files];
    if (!items.some((i) => i.isDirectory)) return onOpen(files, files[0]?.name);
    const out = [];
    for (const i of items) await walk(i, out);
    onOpen(out, items[0].name);
  }
  return (
    <>
      <section className="open">
        <h1>Open your Instagram export</h1>
        <p className="lead">Get your Wrapped, see who unfollowed you, and search your messages, likes, and full history.</p>
        <div className={`drop${over ? " over" : ""}`} aria-busy={!!progress} onDragOver={(e) => { e.preventDefault(); if (!over) onChoose(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <span className="drop-icon"><FileArchive aria-hidden="true" /></span>
          {progress ? (
            <div role="status">
              <strong>Reading your export</strong>
              <Progress size="2" my="3" value={progress.total ? (progress.done / progress.total) * 100 : undefined} aria-label="Reading your export" />
              <div className="muted small num">{progress.total ? `${fmt(progress.done)} of ${fmt(progress.total)} data files` : "Listing files"}</div>
            </div>
          ) : (
            <>
              <strong>Drop your export here</strong>
              <span className="muted small">Drop your Instagram ZIP (single or multi-part), or <button type="button" className="as-link" onClick={choose(folder)}>pick an unzipped folder</button>.</span>
              <div className="actions">
                <Btn kind="primary" size="3" onClick={choose(zip)}><Upload size={16} aria-hidden="true" />Choose files</Btn>
                <Btn size="3" href="/demo"><Play size={16} aria-hidden="true" />Try the demo</Btn>
              </div>
              {waiting ? <p className="sample" role="status">Opening your file… Large exports can take a moment.</p> : <p className="sample">No export yet? <button type="button" onClick={showSteps}>See how to get one</button></p>}
            </>
          )}
          <input ref={zip} type="file" accept=".zip,.json,application/zip,application/json" multiple hidden onChange={pick} data-testid="files" />
          <input ref={folder} type="file" webkitdirectory="" hidden onChange={pick} />
        </div>
        <p className="safe"><Lock size={15} aria-hidden="true" /><span>Your file is read in this browser and never uploaded.{saves && <> Only your Instagram username is saved on our server, to count users and prevent misuse. <a href="/privacy">Privacy</a></>}{compact && " To see everything in an export again, open its file."}</span></p>
      </section>
      {error && <Notice warn title={error.title || "That export couldn't be opened"}>{error.message || "That file couldn't be read."}{error.reload && <p className="notice-act"><Btn onClick={() => location.reload()}><RotateCw size={15} aria-hidden="true" />Reload the page</Btn></p>}</Notice>}
      {!progress && !compact && <Preview />}
      {!progress && (
        <details className="steps" ref={help} open={steps} onToggle={(e) => setSteps(e.currentTarget.open)}>
          <summary aria-expanded={steps}><ChevronRight aria-hidden="true" />How to get your export</summary>
          <ExportSteps />
          <p>Instagram emails you when it's ready, which can take a day or more for a full export. Download the ZIP and open it here.</p>
          <p><strong>Want it faster?</strong> For unfollowers, export only <strong>Followers and following</strong>. For everything else, set <strong>Media quality</strong> to <strong>Lower</strong>. <a href="/guides/export-taking-too-long">More tips</a></p>
          <p className="muted small" style={{ margin: 0 }}>Do this again in a few weeks to see who followed and unfollowed you in between.</p>
        </details>
      )}
    </>
  );
}

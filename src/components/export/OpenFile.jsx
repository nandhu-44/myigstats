// Choosing an export: a ZIP (or several parts), JSON files, or an unzipped folder, by button or by dropping.
import { Progress } from "@radix-ui/themes";
import { ChevronRight, FileArchive, Lock, Play, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Preview } from "./Preview.jsx";
import { fmt } from "../../lib/format.js";
import { Btn, Notice } from "../basics.jsx";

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
        <p className="lead">Get your Wrapped, see who unfollowed you, and look through everything Instagram has kept.</p>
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
              <span className="muted small">The ZIP from Instagram, any size. If it came in parts, add them together. <button type="button" className="as-link" onClick={choose(folder)}>An unzipped folder</button> works too.</span>
              <div className="actions">
                <Btn kind="primary" size="3" onClick={choose(zip)}><Upload size={16} aria-hidden="true" />Choose files</Btn>
                <Btn size="3" href="/demo"><Play size={16} aria-hidden="true" />Try the demo</Btn>
              </div>
              {waiting ? <p className="sample" role="status">Your device is handing over the file. A big one can take a minute.</p> : <p className="sample">No export yet? <button type="button" onClick={showSteps}>See how to get one</button></p>}
            </>
          )}
          <input ref={zip} type="file" accept=".zip,.json,application/zip,application/json" multiple hidden onChange={pick} data-testid="files" />
          <input ref={folder} type="file" webkitdirectory="" hidden onChange={pick} />
        </div>
        <p className="safe"><Lock size={15} aria-hidden="true" /><span>Your file is read in this browser and never uploaded.{saves && <> Only your Instagram username is saved on our server, to count users and prevent misuse. <a href="/privacy">Privacy</a></>}{compact && " To see everything in an export again, open its file."}</span></p>
      </section>
      {error && <Notice warn title="That export couldn't be opened">{error}</Notice>}
      {!progress && !compact && <Preview />}
      {!progress && (
        <details className="steps" ref={help} open={steps} onToggle={(e) => setSteps(e.currentTarget.open)}>
          <summary aria-expanded={steps}><ChevronRight aria-hidden="true" />How to get your export</summary>
          <p>Rather follow pictures? <a href="/guides/download-instagram-data">See each step drawn</a>.</p>
          <ol>
            <li>In Instagram, open your profile, then the menu, then <strong>Accounts Center</strong>.</li>
            <li>Open <strong>Your information and permissions</strong>, then <strong>Export your information</strong> (<strong>Download your information</strong> in some versions), then <strong>Create export</strong>.</li>
            <li>Pick your Instagram account, then <strong>Export to device</strong>.</li>
            <li>Keep all information selected to see everything here, or pick less to get it sooner (below).</li>
            <li>Set <strong>Date range</strong> to <strong>All time</strong> and <strong>Format</strong> to <strong>JSON</strong>. HTML exports can't be read here. Then <strong>Start export</strong>.</li>
            <li>Instagram emails you when it's ready, which can take a day or more for a full export. Download the ZIP and open it here.</li>
          </ol>
          <h3>Get it sooner</h3>
          <p>The more you ask for, the longer Instagram takes. A smaller export is often ready much earlier:</p>
          <ul>
            <li><strong>Only want unfollowers?</strong> Select just <strong>Followers and following</strong>, with <strong>All time</strong>. This is the quickest.</li>
            <li><strong>Only want this year's Wrapped?</strong> Set <strong>Date range</strong> to the last year. Its followers list can be incomplete, so don't use it for unfollowers.</li>
            <li><strong>Don't need sharp photos and videos?</strong> Set <strong>Media quality</strong> to <strong>Lower</strong>. Your stats stay the same.</li>
          </ul>
          <p>You can start a small one now and a full one as well, then open each when it arrives. More in <a href="/guides/export-taking-too-long">why exports take so long</a>.</p>
          <p className="muted small" style={{ margin: 0 }}>Do this again in a few weeks to see who followed and unfollowed you in between.</p>
        </details>
      )}
    </>
  );
}

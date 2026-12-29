// Photos, videos and audio from the export. A file is only read when it comes into view, and released when it leaves the page.
import { FileQuestion, Images, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { findMedia, kindOf } from "../../lib/archive.js";
import { fmtDate, fmtDateTime } from "../../lib/format.js";

// Unpacking is limited to a few files at a time, so scrolling through a gallery doesn't fill the memory.
let running = 0;
const waiting = [];
async function limited(job) {
  if (running >= 4) await new Promise((r) => waiting.push(r));
  else running++;
  try { return await job(); }
  finally { const next = waiting.shift(); if (next) next(); else running--; }
}

/** {url, failed} for an archive entry, once `on` is true. */
function useUrl(entry, on = true) {
  const [state, setState] = useState({});
  useEffect(() => {
    if (!entry || !on) return;
    let url = null, live = true;
    limited(async () => (live ? entry.blob() : null)).then((blob) => {
      if (!live || !blob) return;
      url = URL.createObjectURL(blob);
      setState({ url });
    }, () => live && setState({ failed: true }));
    return () => { live = false; if (url) URL.revokeObjectURL(url); setState({}); };
  }, [entry, on]);
  return state;
}

/** The media itself. `fallback` shows while loading, when it's missing, or when the browser can't show the format. */
export function Media({ archive, uri, alt = "", fallback = null, controls = false, on = true, style, size, onFacts }) {
  const entry = findMedia(archive, uri);
  const { url, failed } = useUrl(entry, on);
  const [broken, setBroken] = useState(false);
  if (!entry || failed || broken || !url) {
    if (!controls) return fallback;
    if (entry && !failed && !broken) return <span>Loading…</span>;
    return <span style={{ padding: 24, textAlign: "center" }}>{entry ? "This browser can't show this file. Download it to open it in another app." : "This file isn't in the export you opened. If the export came in parts, open them together."}</span>;
  }
  const kind = kindOf(entry.path), fail = () => setBroken(true);
  if (kind === "image") return <img src={url} alt={alt} width={size} height={size} style={style} onError={fail} onLoad={(e) => onFacts?.({ width: e.target.naturalWidth, height: e.target.naturalHeight })} />;
  const meta = (e) => onFacts?.({ width: e.target.videoWidth, height: e.target.videoHeight, seconds: e.target.duration });
  if (kind === "video") return <video src={controls ? url : `${url}#t=0.1`} style={style} controls={controls} muted={!controls} playsInline preload="metadata" onError={fail} onLoadedMetadata={meta} />;
  if (kind === "audio") return controls ? <audio src={url} controls onError={fail} onLoadedMetadata={meta} /> : fallback;
  return fallback || <span>{entry.path.split("/").pop()}</span>;
}

const BIG = 60e6;

/** A square button with a preview. */
export function Thumb({ archive, uri, label, count = 1, date, onClick }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "300px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  const entry = findMedia(archive, uri), kind = kindOf(uri);
  const icon = kind === "video" ? <Play aria-hidden="true" /> : entry ? null : <FileQuestion aria-hidden="true" />;
  return (
    <button className="thumb" ref={ref} type="button" onClick={onClick} aria-label={label || "Open"}>
      {/* Unpacking a very large video only for a preview isn't worth it. */}
      <Media archive={archive} uri={uri} on={seen && !(kind === "video" && entry?.size > BIG)} fallback={icon} />
      {(count > 1 || kind === "video") && <span className="badge">{count > 1 ? <><Images aria-hidden="true" />{count}</> : <Play aria-label="Video" />}</span>}
      {date && <span className="date"><span className="long">{fmtDateTime(date)}</span><span className="short">{fmtDate(date)}</span></span>}
    </button>
  );
}

// The Wrapped story: one slide, and the full-screen player around it. It works like an Instagram story: tap the sides to
// move, hold to pause, swipe, or use the arrow keys.
import { Dialog } from "@radix-ui/themes";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Copy, Download, Eye, EyeOff, Pause, Play, RotateCcw, Share2, Volume2, VolumeX, X } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { save, saveZip, slug } from "../../lib/download.js";
import { createMusic } from "../../lib/music.js";
import { shades } from "../../lib/shades.js";
import { COLS, look, moveTo, ROWS, squareAt, waitFor, WIPE } from "../../lib/wipe.js";
import { HIDDEN, pieces, trim } from "../../lib/wrapped.js";
import { drawSlide, FORMATS, MARK, TONES } from "../../lib/wrapped-image.js";
import { looseRaw } from "../../lib/zip.js";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Text where hidden names are blurred bars. The name itself isn't in there (see hideName). */
const Txt = ({ children }) => String(children).split(new RegExp(`(${HIDDEN})`)).map((p, i) => (p === HIDDEN ? <span key={i} className="ws-hidden"><span className="sr">hidden name</span></span> : p));

/** Counts the first number in a text up from zero, once. Screen readers and `still` slides get the final text. */
function Count({ children, still }) {
  const text = String(children), found = /\d[\d,]*/.exec(text), goal = found && !/^\d{4}$/.test(found[0]) ? Number(found[0].replace(/,/g, "")) : 0; // four digits without a comma are a year
  const spot = useRef(null), [part, setPart] = useState(() => (still || goal < 20 || calm() ? 1 : 0));
  useEffect(() => {
    if (part === 1) return;
    let frame, begun = null; const wait = 1000 * parseFloat(getComputedStyle(spot.current).getPropertyValue("--wait") || 0);
    const step = (now) => { begun ??= now; const x = Math.min(1, Math.max(0, now - begun - wait) / 1100); /* the slide is still coming in */ setPart(x); if (x < 1) frame = requestAnimationFrame(step); };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  if (part === 1 || !found) return <Txt>{text}</Txt>;
  const shown = Math.round(goal * (1 - (1 - part) ** 3)), number = found[0].includes(",") ? shown.toLocaleString("en-US") : String(shown);
  return <><span className="sr" ref={spot}>{text}</span><span aria-hidden="true">{text.slice(0, found.index)}<span className="ws-count"><span>{found[0]}</span><span>{number}</span></span>{text.slice(found.index + found[0].length)}</span></>;
}

// Wait for the squares to cover the old slide first (--wait, set by the player).
const late = (ms) => `calc(var(--wait, 0s) + ${ms}ms)`;
const Badge = ({ pixels }) => <span className="ws-badge" aria-hidden="true">{pixels.map((v, i) => <i key={i} className={v ? `c${v}` : ""} style={{ animationDelay: late((i % 8 + Math.floor(i / 8)) * 35) }} />)}</span>;
const Cells = ({ counts, cols, className }) => { const level = shades(counts); return <div className={className} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, animationDelay: late(0), "--cols": cols, "--rows": Math.ceil(counts.length / cols) }} aria-hidden="true">{counts.map((n, i) => <i key={i} className={`c${level(n)}`} />)}</div>; };

export const Slide = memo(function Slide({ slide: full, still }) {
  // Long names leave less room, so pieces are dropped until it all fits.
  const box = useRef(null), [less, setLess] = useState(0), slide = trim(full, less);
  useLayoutEffect(() => { if (less < pieces(full) && box.current.scrollHeight > box.current.clientHeight + 1) setLess(less + 1); }, [less, full]);
  const longest = Math.max(1, ...(slide.big || "").split(/\s+/).map((w) => (w.includes(HIDDEN) ? 7 : [...w].length)));
  const [first, ...tiles] = slide.bento || [];
  return (
    <div className={`ws ${slide.tone}${still ? " still" : ""}`}>
      <p className="ws-title">{slide.title}</p>
      <div className="ws-body" ref={box}><div className="ws-mid">
        {slide.badge && !slide.bento && <Badge pixels={slide.badge} />}
        {slide.big && <p className="ws-big" style={{ "--fit": Math.min(17.5, 124 / longest, 330 / Math.max(1, slide.big.length)) }}><Count still={still}>{slide.big}</Count></p>}
        <p className="ws-mark">{MARK}</p>
        {slide.text && <p className="ws-text"><Txt>{slide.text}</Txt></p>}
        {first && <dl className="ws-bento"><div className="lead"><Badge pixels={slide.badge} /><dt>{first[0]}</dt><dd>{first[1]}</dd></div>{tiles.map(([k, v], i) => <div key={k} className={i === tiles.length - 1 && tiles.length % 2 ? "full" : ""}><dt>{k}</dt><dd style={{ "--n": [...String(v)].length }}><Count still={still}>{v}</Count></dd></div>)}</dl>}
        {slide.stats?.length > 0 && <dl className="ws-stats">{slide.stats.map(([k, v]) => <div key={k}><dd><Count still={still}>{v}</Count></dd><dt>{k}</dt></div>)}</dl>}
        {slide.cells && <Cells {...slide.cells} className="ws-cells" />}
        {slide.heat && <div><Cells counts={slide.heat} cols={24} className="ws-cells heat" /><div className="ws-hours" aria-hidden="true"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span></div></div>}
        {slide.list?.length > 0 && <ul className="ws-list">{slide.list.map(([name, value, share], i) => <li key={i} className={share === undefined ? "fact" : ""}><span><Txt>{name}</Txt></span><b><Txt>{value}</Txt></b>{share !== undefined && <i><u style={{ width: `${share ? Math.max(10, share * 100) : 0}%`, animationDelay: late(250 + i * 90) }} /></i>}</li>)}</ul>}
        {slide.tags?.list.length > 0 && <div className="ws-tags"><p>{slide.tags.label}</p><ul>{slide.tags.list.map((x, i) => <li key={i} style={{ animationDelay: late(250 + i * 70) }}><Txt>{x}</Txt></li>)}</ul></div>}
        {slide.note && <p className="ws-note"><Txt>{slide.note}</Txt></p>}
      </div></div>
    </div>
  );
});

const LOOKS = ["transform", "clipPath", "borderRadius", "zIndex"];
/** Puts a slide where look() says it is. */
function place(el, l, W, H, front) {
  const s = el.style;
  s.transform = `translate(${(l.x || 0) * W}px, ${(l.y || 0) * H}px) rotate(${l.turn || 0}deg) scale(${l.size ?? 1})`;
  s.clipPath = l.circle !== undefined ? `circle(${l.circle * Math.hypot(W, H) / 2}px at 50% 50%)` : l.shape ? `polygon(${l.shape.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(",")})` : "";
  s.borderRadius = l.round ? `${l.round * W * .06}px` : ""; s.zIndex = front ? 1 : 0;
  s.setProperty("--dim", l.dim || 0);
}
const settle = (el) => { for (const k of LOOKS) el.style[k] = ""; el.style.removeProperty("--dim"); };

/** Squares in the new slide's color, growing over the old slide (see wipe.js). Backwards they come from the other corner. */
function Squares({ tone, back }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current, c = el.getContext("2d"), w = el.width / COLS, h = el.height / ROWS;
    let frame, begun = null;
    c.fillStyle = TONES[tone].bg;
    const step = (now) => {
      begun ??= now;
      const k = (now - begun) / 1000;
      c.clearRect(0, 0, el.width, el.height); c.beginPath();
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const e = squareAt(back ? COLS - 1 - x : x, back ? ROWS - 1 - y : y, k), a = w * e + (e === 1 ? 1 : 0), b = h * e + (e === 1 ? 1 : 0);
        if (e) c.rect(x * w + (w - a) / 2, y * h + (h - b) / 2, a, b);
      }
      c.fill();
      if (k < WIPE) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} className="wrap-squares" width={COLS * 40} height={ROWS * 40} aria-hidden="true" />;
}

const SOUND = "igfstats.sound", SECONDS = 9;
const soundOn = () => { try { return localStorage.getItem(SOUND) !== "off"; } catch { return true; } };
const pictureName = (year, slide, format) => `my-ig-stats-${slug(`${year}-${slide.id}-${format}`)}.png`;

/** `periods` are [[key, name], ...], for the year picker. `hide` leaves out everyone's names. */
export function Player({ story, year, periods, onYear, hide, onHide, onClose }) {
  const [at, setAt] = useState(0), [way, setWay] = useState("next"), [paused, setPaused] = useState(false), [holding, setHolding] = useState(false), [sound, setSound] = useState(soundOn), [sharing, setSharing] = useState(false), [picking, setPicking] = useState(false), [said, setSaid] = useState("");
  const end = at >= story.length, slide = story[Math.min(at, story.length - 1)], last = end, box = useRef(null), fill = useRef(null), music = useRef(null), stopped = paused || holding || sharing || picking;
  const go = useCallback((d) => { setWay(d > 0 ? "next" : "prev"); setAt((i) => Math.max(0, Math.min(story.length, i + d))); }, [story.length]); // the share screen comes after the last slide

  // The slide that's leaving stays until the new one covers it. This is worked out while drawing, not after: if the old
  // slide were gone for even one step, it would be built again, with its numbers counting up from zero.
  const shown = `${year}-${slide.id}`, first = useRef(shown), [now, setNow] = useState({ shown, slide }), [old, setOld] = useState(null);
  if (now.shown !== shown || now.slide !== slide) {
    setNow({ shown, slide });
    setOld(now.shown === shown || end || calm() ? null : now);
  }
  useEffect(() => {
    if (!old) return;
    const timer = setTimeout(() => setOld(null), WIPE * 1000 + 150);
    return () => clearTimeout(timer);
  }, [old]);

  // Moves both slides through the change. Going back plays the move that led here the other way round.
  const number = way === "prev" ? at + 1 : at, leaving = useRef(null), coming = useRef(null);
  useLayoutEffect(() => {
    const a = leaving.current, b = coming.current;
    if (!old || !a || !b || !look(number, 0)) return;
    const { clientWidth: W, clientHeight: H } = b;
    let frame, begun = null;
    const step = (now) => {
      begun ??= now;
      const l = look(number, (now - begun) / 1000, way === "prev" ? -1 : 1);
      place(a, l.old, W, H, l.top === "old"); place(b, l.new, W, H, l.top === "new");
      if (now - begun < WIPE * 1000) frame = requestAnimationFrame(step); else settle(b);
    };
    step(performance.now()); frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); settle(b); };
  }, [old]);

  // A timer, not a CSS animation: those are switched off for people who ask for less motion, and the story has to go on.
  const spent = useRef(0);
  useEffect(() => { spent.current = 0; if (fill.current) fill.current.style.transform = ""; }, [at, year]);
  useEffect(() => {
    if (stopped || last) return;
    let frame = 0, before = performance.now();
    const tick = (now) => {
      spent.current += Math.min(now - before, 250); before = now; // a tab in the background doesn't count
      const part = spent.current / (SECONDS * 1000);
      if (fill.current) fill.current.style.transform = `scaleX(${Math.min(1, part)})`;
      if (part >= 1) go(1); else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [at, year, stopped, last, go]);

  useEffect(() => {
    const m = music.current = createMusic(), away = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", away);
    return () => { document.removeEventListener("visibilitychange", away); m.close(); };
  }, []);
  const quiet = !sound || paused || holding;
  useEffect(() => { if (quiet) music.current.pause(); else music.current.play(); }, [quiet]);
  const toggleSound = () => { try { localStorage.setItem(SOUND, sound ? "off" : "on"); } catch { /* lasts until the story closes */ } setSound(!sound); };

  // On the window, because the button that has focus can disappear between slides.
  useEffect(() => {
    const key = (e) => {
      if (sharing || picking) return;
      if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "m") toggleSound();
      else if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); setPaused((p) => !p); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  // Touch and mouse: a tap moves, holding pauses, a sideways swipe moves and a swipe down closes.
  const press = useRef(null);
  const down = (e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); press.current = { x: e.clientX, y: e.clientY, held: false, timer: setTimeout(() => { press.current.held = true; setHolding(true); }, 220) }; };
  const up = (e) => {
    const p = press.current; press.current = null;
    if (!p) return;
    clearTimeout(p.timer); setHolding(false);
    const dx = e.clientX - p.x, dy = e.clientY - p.y, r = e.currentTarget.getBoundingClientRect();
    if (e.type === "pointercancel") return;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    else if (dy > 90) onClose();
    else if (!p.held && Math.abs(dx) < 12 && Math.abs(dy) < 12) go(e.clientX - r.left < r.width * .33 ? -1 : 1);
  };

  const tell = (text) => { setSaid(text); setTimeout(() => setSaid((s) => (s === text ? "" : s)), 2600); };
  const draw = () => drawSlide(slide, "story");
  async function download() { try { const name = pictureName(year, slide, "story"); save(await draw(), name); tell("Saved"); } catch { tell("That didn't work. Try Share instead."); } }
  // Browsers want the picture promised at the moment of the click, not after it's drawn.
  async function copy() { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": draw() })]); tell("Copied. Paste it into a chat."); } catch { tell("This browser can't copy pictures. Use Download."); } }

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Content className={`wrap-box ${end ? "ink" : slide.tone}`} maxWidth="none" aria-describedby={undefined} onOpenAutoFocus={(e) => { e.preventDefault(); box.current.focus(); }}
        onEscapeKeyDown={(e) => { if (sharing || picking) { e.preventDefault(); setSharing(false); setPicking(false); } }}>
        <Dialog.Title className="sr">Wrapped, {end ? "share" : `slide ${at + 1} of ${story.length}`}</Dialog.Title>
        <div className={`wrap-stage${holding ? " holding" : ""}`} ref={box} tabIndex={-1}>
          {end ? <ShareScreen key={String(year)} story={story} year={year} hide={hide} onHide={onHide} onAgain={() => { setWay("prev"); setPaused(false); setAt(0); }} /> : <>
          {/* The old slide keeps its key, so it stays as it is instead of being built again. */}
          <div className="wrap-slide" aria-live="polite">
            {old && old.shown !== shown && <div key={old.shown} ref={leaving} className="wrap-in wrap-old" aria-hidden="true"><Slide slide={old.slide} /></div>}
            {old && old.shown !== shown && moveTo(number) === "squares" && <Squares key={`squares-${shown}`} tone={slide.tone} back={way === "prev"} />}
            <div key={shown} ref={coming} className={`wrap-in${old && moveTo(number) === "squares" ? " over" : ""}`} style={{ "--wait": first.current === shown ? "0s" : `${waitFor(number)}s` }}><Slide slide={slide} /></div>
          </div>
          <div className="wrap-touch" onPointerDown={down} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} aria-hidden="true" />
          </>}
          <div className={`wrap-top${picking ? " over" : ""}`}>
            <div className="wrap-bars" aria-hidden="true">{[...story, { id: "share" }].map((s, i) => <i key={s.id}><u key={i === at ? "on" : "off"} ref={i === at ? fill : undefined} className={i < at || (i === at && last) ? "full" : ""} /></i>)}</div>
            <div className="wrap-ctl">
              {periods.length > 1 && <button type="button" className="wide" aria-expanded={picking} onClick={() => setPicking(!picking)}>{periods.find(([k]) => k === year)?.[1]}<ChevronDown size={16} aria-hidden="true" className={picking ? "turned" : ""} /></button>}
              <span />
              {!last && <button type="button" className="wide" onClick={() => setPaused(!paused)}>{paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{paused ? "Play" : "Pause"}</button>}
              <button type="button" onClick={toggleSound} aria-pressed={sound} aria-label="Music" title={sound ? "Turn music off" : "Turn music on"}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
              <button type="button" onClick={onClose} aria-label="Close"><X size={22} /></button>
            </div>
          </div>
          {!end && <div className="wrap-foot">
            <button type="button" onClick={() => onHide(!hide)} className={hide ? "on" : ""}>{hide ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}{hide ? "Show names" : "Hide names"}</button>
            <button type="button" onClick={copy}><Copy aria-hidden="true" />Copy image</button>
            <button type="button" onClick={download}><Download aria-hidden="true" />Download</button>
            <button type="button" onClick={() => setSharing(true)}><Share2 aria-hidden="true" />Share</button>
          </div>}
          <p className="wrap-said" role="status">{said && <span><Check size={15} aria-hidden="true" />{said}</span>}</p>
          {picking && <>
            <div className="wrap-shade" onClick={() => setPicking(false)} />
            <div className="wrap-years" role="group" aria-label="Year">{periods.map(([k, name]) => <button key={k} type="button" autoFocus={k === year} aria-pressed={k === year} onClick={() => { setPicking(false); if (k !== year) { setAt(0); setWay("next"); onYear(String(k)); } box.current.focus(); }}>{name}</button>)}</div>
          </>}
          {sharing && <ShareSheet story={story} at={at} year={year} hide={hide} onHide={onHide} onClose={() => { setSharing(false); box.current.focus(); }} />}
        </div>
        <button type="button" className="wrap-go prev" aria-label="Previous" disabled={!at || sharing || picking} onClick={() => go(-1)}><ChevronLeft size={24} /></button>
        <button type="button" className="wrap-go next" aria-label="Next" disabled={end || sharing || picking} onClick={() => go(1)}><ChevronRight size={24} /></button>
      </Dialog.Content>
    </Dialog.Root>
  );
}

const SAMPLE = typeof File === "function" ? new File([""], "a.png", { type: "image/png" }) : null;
const canShare = (files) => typeof navigator.canShare === "function" && navigator.canShare({ files });

/** Size, names and the buttons, for the chosen slides. `children` go above them, and `aside` next to the names. */
function ShareControls({ story, picked, year, hide, onHide, aside, children }) {
  const [format, setFormat] = useState("story"), [music, setMusic] = useState(true), [files, setFiles] = useState(null), [done, setDone] = useState(""), [error, setError] = useState("");
  const f = FORMATS[format], all = picked === "all", app = canShare([SAMPLE]);
  const chosen = all ? story : [story[picked]], get = async () => { const out = []; for (const s of chosen) out.push(new File([await drawSlide(s, format)], `${all ? `${story.indexOf(s) + 1}-` : ""}${pictureName(year, s, format)}`, { type: "image/png" })); return out; };
  // Drawn ahead of time, since browsers only allow sharing right after a click. The one that's picked goes first.
  useEffect(() => {
    let live = true;
    setFiles(null); setDone(""); setError("");
    get().then((out) => live && setFiles(out)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [format, picked, story]);
  const act = (job, text) => async () => { setError(""); setDone(""); try { await job(); setDone(text); } catch (e) { if (e.name !== "AbortError") setError("That didn't work in this browser. Try Download instead."); } };
  const share = act(() => navigator.share({ files }), ""), copy = act(() => navigator.clipboard.write([new ClipboardItem({ "image/png": drawSlide(story[picked], format) })]), "Copied. Paste it into a chat.");
  const keep = act(async () => { const files = await get(); if (files.length === 1) save(files[0], files[0].name); else await saveZip(files.map((x) => ({ path: x.name, modified: new Date(), raw: () => looseRaw(x) })), `my-ig-stats-${year}-${format}`); }, all ? "Saved as a ZIP." : "Saved.");
  return (
    <>
      {children}
      <div className="ws-row"><label className="ws-hide"><input type="checkbox" checked={hide} onChange={(e) => onHide(e.target.checked)} />Hide names</label>{aside}</div>
      <div className="ws-pick">{Object.entries(FORMATS).map(([k, x]) => <button key={k} type="button" aria-pressed={k === format} onClick={() => setFormat(k)}><i style={{ aspectRatio: `${x.width} / ${x.height}` }} /><b>{x.name}</b></button>)}</div>
      <p>{f.width} × {f.height}. For {f.hint}.</p>
      <div className="ws-acts">
        {app && <button type="button" className="strong" aria-disabled={!files} onClick={files ? share : undefined}><Share2 size={17} aria-hidden="true" />Send to an app</button>}
        <button type="button" className={app ? "" : "strong"} onClick={keep}><Download size={17} aria-hidden="true" />{all ? `Download all ${story.length}` : "Download"}</button>
        {!all && typeof ClipboardItem === "function" && <button type="button" onClick={copy}><Copy size={17} aria-hidden="true" />Copy image</button>}
      </div>
      <Video key={`${format}-${music}`} {...{ story, year, format, music, setMusic }} />
      <p role="status">{error || done}</p>
    </>
  );
}

/** The whole story as a video. `key` it by everything that changes the result. */
function Video({ story, year, format, music, setMusic }) {
  const [part, setPart] = useState(null), [file, setFile] = useState(null), [error, setError] = useState(""), job = useRef(null);
  useEffect(() => { setFile(null); return () => job.current?.abort(); }, [story]);
  async function make() {
    const stop = job.current = new AbortController(); setError(""); setPart(0);
    try {
      const { makeVideo } = await import("../../lib/wrapped-video.js"), name = `my-ig-stats-${slug(`${year}-${format}`)}.mp4`;
      const made = new File([await makeVideo(story, { format, music, signal: stop.signal, onProgress: (x) => !stop.signal.aborted && setPart(x) })], name, { type: "video/mp4" });
      stop.signal.throwIfAborted(); setFile(made); save(made, name);
    } catch (e) { if (!stop.signal.aborted) setError(e.message || "The video couldn't be made."); }
    if (job.current === stop) { job.current = null; setPart(null); }
  }
  const busy = part !== null, send = async () => { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== "AbortError") setError("That didn't work in this browser. The video is in your downloads."); } };
  return (
    <div className="ws-video">
      <div className="ws-row"><span><b>Whole story as a video</b></span><label className="ws-hide"><input type="checkbox" checked={music} disabled={busy} onChange={(e) => setMusic(e.target.checked)} />Music</label></div>
      <div className="ws-acts">
        {busy ? <><span className="ws-part" role="progressbar" aria-label="Making the video" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${part})` }} /><span>{part ? `Making video, ${Math.round(part * 100)}%` : "Preparing…"}</span></span><button type="button" onClick={() => job.current?.abort() || setPart(null)}>Cancel</button></>
          : <><button type="button" onClick={() => (file ? save(file, file.name) : make())}><Clapperboard size={17} aria-hidden="true" />{file ? "Download again" : "Download video"}</button>{file && canShare([file]) && <button type="button" onClick={send}><Share2 size={17} aria-hidden="true" />Send video</button>}</>}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

/** Over a slide: share that one, or all of them. */
function ShareSheet({ story, at, year, hide, onHide, onClose }) {
  const [picked, setPicked] = useState(at), first = useRef(null);
  useEffect(() => { first.current.focus(); }, []);
  return (
    <div className="wrap-share" role="group" aria-label="Share">
      <div className="ws-head"><strong>Share</strong><button type="button" ref={first} onClick={onClose} aria-label="Close sharing"><X size={20} /></button></div>
      <ShareControls {...{ story, picked, year, hide, onHide }}>
        <div className="ws-pick two"><button type="button" aria-pressed={picked !== "all"} onClick={() => setPicked(at)}>This slide</button><button type="button" aria-pressed={picked === "all"} onClick={() => setPicked("all")}>All {story.length} slides</button></div>
      </ShareControls>
    </div>
  );
}

/** A slide in miniature: its own picture, which is needed for sharing anyway. */
function Thumb({ slide }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let live = true, made = null;
    drawSlide(slide, "story", { later: true }).then((b) => { if (live) setUrl(made = URL.createObjectURL(b)); }).catch(() => {});
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [slide]);
  return <span className="ws-thumb" style={{ background: TONES[slide.tone].bg }}>{url && <img src={url} alt="" decoding="async" />}</span>;
}

/** The last screen of the story: every slide in miniature, to pick one or all and send them off. */
function ShareScreen({ story, year, hide, onHide, onAgain }) {
  const [picked, setPicked] = useState(story.length - 1), row = useRef(null);
  useEffect(() => { row.current.scrollLeft = row.current.scrollWidth; }, []);
  return (
    <div className="wrap-share full" role="group" aria-label="Share your Wrapped">
      <div className="ws-head"><strong>{year === "all" ? "Share your Wrapped" : `Share your ${year}`}</strong><button type="button" className="again" onClick={onAgain}><RotateCcw size={16} aria-hidden="true" />Watch again</button></div>
      <ShareControls {...{ story, picked, year, hide, onHide }} aside={<button type="button" className="ws-all" aria-pressed={picked === "all"} onClick={() => setPicked(picked === "all" ? story.length - 1 : "all")}>{picked === "all" ? <Check size={16} aria-hidden="true" /> : null}{picked === "all" ? `All ${story.length} slides picked` : `Pick all ${story.length} slides`}</button>}>
        <div className="ws-thumbs" ref={row}>{story.map((s, i) => <button key={s.id} type="button" aria-pressed={picked === i || picked === "all"} aria-label={s.title} onClick={() => setPicked(i)}><Thumb slide={s} /></button>)}</div>
      </ShareControls>
    </div>
  );
}

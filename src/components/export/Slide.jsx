// One Wrapped slide.
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { shades } from "../../lib/shades.js";
import { HIDDEN, MARK, pieces, trim } from "../../lib/slide.js";

const MOTION = "igfstats.motion";
/** Whether this device asks for less motion, and what was chosen here about it: "on", "off" or null. */
export const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const motionChoice = () => { try { return localStorage.getItem(MOTION); } catch { return null; } };
export const chooseMotion = (on) => { try { localStorage.setItem(MOTION, on ? "on" : "off"); } catch { /* storage is blocked, so it stays as the device asks */ } };
/** True when Wrapped should keep still. */
export const calm = () => lessMotion() && motionChoice() !== "on";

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

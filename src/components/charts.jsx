// Plain SVG charts: one axis each, thin marks, a recessive grid and a tooltip. They draw at the size of
// their container, so labels stay readable on a phone.
import { useEffect, useRef, useState } from "react";
import { compact, fmt, fmtDayNumber } from "../lib/format.js";
import { shades } from "../lib/shades.js";

export const Shades = () => <span className="shades" aria-hidden="true">Less{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`l${l}`} />)}More</span>;

function niceTicks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min, raw = span / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}

function useWidth(initial = 1000) {
  const ref = useRef(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function Axis({ ticks, yAt, width, pad }) {
  return ticks.map((t) => (
    <g key={t}>
      <line className={t === 0 ? "baseline" : "gridline"} x1={pad.l} x2={width - pad.r} y1={yAt(t)} y2={yAt(t)} />
      <text x={pad.l - 8} y={yAt(t) + 4} textAnchor="end">{compact(Math.abs(t))}</text>
    </g>
  ));
}

function XLabels({ rows, xAt, y }) {
  const last = rows.length - 1;
  const idx = rows.length < 3 ? rows.map((_, i) => i) : [0, Math.floor(last / 2), last];
  return idx.map((i) => (
    <text key={i} x={xAt(i)} y={y} textAnchor={last === 0 ? "middle" : i === 0 ? "start" : i === last ? "end" : "middle"}>{rows[i].label}</text>
  ));
}

function Tip({ x, y, width, children }) {
  // Pulled inwards near the edges so it never leaves the chart.
  const shift = x < 90 ? "0" : x > width - 90 ? "-100%" : "-50%";
  return <div className="tip" style={{ left: x, top: Math.max(y, 30), transform: `translate(${shift}, calc(-100% - 10px))` }}>{children}</div>;
}

const pointer = (set, pick) => ({
  onPointerMove: (e) => set(pick(e.clientX - e.currentTarget.getBoundingClientRect().left)),
  onPointerDown: (e) => set(pick(e.clientX - e.currentTarget.getBoundingClientRect().left)),
  onPointerLeave: () => set(null),
});

/** Bars over time. `rows` are {label, full, pos}. Taller bars are also a stronger color. */
export function BarChart({ rows, name, height = 200 }) {
  const [ref, width] = useWidth();
  const [sel, setSel] = useState(null);
  const pad = { t: 8, r: 8, b: 26, l: 46 }, iw = width - pad.l - pad.r, ih = height - pad.t - pad.b;
  const maxPos = Math.max(0, ...rows.map((r) => r.pos || 0)); const level = shades(rows.map((r) => r.pos));
  const ticks = niceTicks(0, Math.max(maxPos, 4)), lo = 0, hi = ticks.at(-1);
  const yAt = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  const slot = iw / rows.length, gap = slot > 5 ? 2 : slot > 2 ? 1 : 0, bw = Math.min(40, Math.max(.5, slot - gap));
  const xAt = (i) => pad.l + i * slot + slot / 2;
  const s = sel != null ? rows[sel] : null;
  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${name}, ${rows[0].full} to ${rows.at(-1).full}`}
        {...pointer(setSel, (x) => { const i = Math.floor((x - pad.l) / slot); return i >= 0 && i < rows.length ? i : null; })}>
        <Axis {...{ ticks, yAt, width, pad }} />
        <XLabels rows={rows} xAt={xAt} y={height - 6} />
        {rows.map((r, i) => (
          r.pos > 0 && <rect key={i} className={`l${level(r.pos)}${sel == null || sel === i ? "" : " dim"}`} x={xAt(i) - bw / 2} width={bw} y={yAt(r.pos)} height={yAt(0) - yAt(r.pos)} rx={Math.min(3, bw / 3)} />
        ))}
        <rect width={width} height={height} fill="transparent" />
      </svg>
      {s && <Tip x={xAt(sel)} y={yAt(s.pos || 0)} width={width}><div>{s.full}</div><b>{fmt(s.pos)}</b> {name.toLowerCase()}</Tip>}
    </div>
  );
}

/** Ranked amounts. `rows` are {name, value, amount?, href?}. */
export function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value)), level = shades(rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((r) => {
        const Row = r.href ? "a" : "div";
        const ext = r.href?.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {};
        return (
          <Row className="bar-row" key={r.key ?? r.name} href={r.href} {...ext}>
            <span className="name">{r.name}</span>
            <span className="track"><span className={`fill l${level(r.value)}`} style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} /></span>
            <span className="amount">{r.amount ?? fmt(r.value)}</span>
          </Row>
        );
      })}
    </div>
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hour = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

/** Weekday by hour. `hours` has 168 counts, from Sunday at midnight. Stronger color means more. */
export function Heatmap({ hours, name }) {
  const [sel, setSel] = useState(null);
  const max = Math.max(1, ...hours), top = hours.indexOf(max), at = sel ?? top, level = shades([...hours]);
  return (
    <div className="heat" onPointerLeave={() => setSel(null)}>
      <p className="totals">{sel === null && "Most active: "}<b>{DAYS[Math.floor(at / 24)]}, {hour(at % 24)} to {hour((at + 1) % 24)}</b>{fmt(hours[at])} {name}<Shades /></p>
      <div className="heat-grid" role="img" aria-label={`${name} by weekday and hour. Most active ${DAYS[Math.floor(top / 24)]} at ${hour(top % 24)}.`}>
        {DAYS.map((d, i) => [<span key={d} className="heat-day">{d}</span>, ...Array.from({ length: 24 }, (_, h) => {
          const n = hours[i * 24 + h];
          return <i key={d + h} className={`l${level(n)}`} onPointerEnter={() => setSel(i * 24 + h)} onPointerDown={() => setSel(i * 24 + h)} />;
        })])}
        <span />{[0, 6, 12, 18].map((h) => <span key={h} className="heat-hour">{hour(h)}</span>)}
      </div>
    </div>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A year of days, one column a week. `days` maps a day (counted from 1970, see dayOf in archive.js) to a count. */
export function Calendar({ days, year, name, onPick }) {
  const [sel, setSel] = useState(null);
  const first = Date.UTC(year, 0, 1) / 86400e3, end = Date.UTC(year + 1, 0, 1) / 86400e3, lead = (first + 4) % 7;
  const list = Array.from({ length: end - first }, (_, i) => first + i), counts = list.map((d) => days.get(d) || 0), level = shades(counts);
  const total = counts.reduce((a, b) => a + b, 0), busy = counts.filter(Boolean).length;
  return (
    <div className="calendar" onPointerLeave={() => setSel(null)}>
      <p className="totals">{sel === null ? <span><b>{fmt(total)}</b> {name} on {fmt(busy)} days in {year}</span> : <span><b>{fmtDayNumber(sel)}</b> {fmt(days.get(sel) || 0)} {name}</span>}<Shades /></p>
      <div className="cal-scroll">
        <div className="cal-grid" role="img" aria-label={`${name} each day of ${year}: ${fmt(total)} on ${fmt(busy)} days`}>
          {MONTHS.map((m, i) => <span key={m} className="cal-month" style={{ gridColumn: Math.floor((Date.UTC(year, i, 1) / 86400e3 - first + lead) / 7) + 2 }}>{m}</span>)}
          {["Mon", "Wed", "Fri"].map((d, i) => <span key={d} className="cal-day" style={{ gridRow: i * 2 + 3 }}>{d}</span>)}
          {list.map((d, i) => <i key={d} className={`l${level(counts[i])}`} style={{ gridColumn: Math.floor((i + lead) / 7) + 2, gridRow: ((i + lead) % 7) + 2 }} onPointerEnter={() => setSel(d)} onClick={() => counts[i] && onPick?.(d)} />)}
        </div>
      </div>
    </div>
  );
}

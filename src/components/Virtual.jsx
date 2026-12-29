// Long lists and grids that show everything: only the rows near the screen exist in the page, so 40,000 items
// scroll as easily as 40 and the scrollbar reaches the oldest one.
import { useVirtualizer, useWindowVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { fmt } from "../lib/format.js";
import { BAR, Btn } from "./ui.jsx";

/** The list's width and how far down the page it starts, kept current as things around it change size. */
function usePlace(ref, inside) {
  const [place, setPlace] = useState({ width: 0, top: 0 });
  useLayoutEffect(() => {
    const read = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect(), width = r.width, top = inside ? 0 : Math.round(r.top + window.scrollY);
      setPlace((p) => (p.width === width && p.top === top ? p : { width, top }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(ref.current); ro.observe(document.body);
    return () => ro.disconnect();
  }, [inside]);
  return place;
}

/**
 * `children(item, index)` draws one item. `min` makes a grid with columns at least that wide (a number, or a function
 * of the list's width). `scroller` is a ref to a scrolling box; without it the page scrolls. `where(item)` names the
 * place in the list, such as a date, for the marker shown while scrolling. `api` gets {toIndex, toStart, toEnd}.
 * Give it a `key` that changes with the filters, so it starts over.
 */
export function Virtual(props) {
  const ref = useRef(null), place = usePlace(ref, Boolean(props.scroller)), List = props.scroller ? InBox : OnPage;
  // The rows start only once the place is known. By then the page has gone back up after a filter changed (see Tools).
  return <div ref={ref} className="virtual">{place.width > 0 && <List {...props} box={ref} place={place} />}</div>;
}

function useGrid({ items, min, gap = 0 }, width) {
  const need = typeof min === "function" ? min(width) : min;
  const cols = need && width ? Math.max(1, Math.floor((width + gap) / (need + gap))) : 1;
  return { cols, rows: Math.ceil(items.length / cols) };
}

const sizer = ({ estimate = 60 }, place, grid) => () => (typeof estimate === "function" ? estimate(place.width, grid.cols) : estimate);

function OnPage({ place, ...props }) {
  const grid = useGrid(props, place.width);
  const v = useWindowVirtualizer({ count: grid.rows, estimateSize: sizer(props, place, grid), overscan: 6, scrollMargin: place.top, gap: props.gap || 0, scrollPaddingStart: 80 + BAR });
  return <Rows {...props} v={v} grid={grid} margin={place.top} />;
}

function InBox({ place, ...props }) {
  const grid = useGrid(props, place.width);
  const v = useVirtualizer({ count: grid.rows, getScrollElement: () => props.scroller.current, estimateSize: sizer(props, place, grid), overscan: 8, gap: props.gap || 0, paddingStart: props.pad || 0, paddingEnd: props.marker === false ? props.pad || 0 : 64 }); // room for the marker, so it never covers the last item
  return <Rows {...props} v={v} grid={grid} margin={0} />;
}

function Rows({ scroller, items, children, where, api, v, box, grid, margin, gap = 0, className = "", label, start, marker = true, plain }) {
  const { cols } = grid, rows = v.getVirtualItems();
  const toRow = useCallback((row, align) => v.scrollToIndex(row, { align }), [v]);
  // The ends are plain scrolling, repeated for a moment because rows are only measured once they're near.
  const frame = useRef(0);
  const toEdge = (end) => {
    cancelAnimationFrame(frame.current);
    const el = scroller ? scroller.current : document.scrollingElement;
    let left = 12;
    const step = () => {
      el.scrollTop = !end ? (scroller ? 0 : Math.max(0, margin - 160 - BAR)) : scroller ? el.scrollHeight : margin + box.current.offsetHeight - window.innerHeight + 90;
      if (--left) frame.current = requestAnimationFrame(step);
    };
    step();
  };
  useEffect(() => { const stop = () => cancelAnimationFrame(frame.current); for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, stop, { passive: true }); return () => { stop(); for (const e of ["wheel", "touchstart", "keydown"]) removeEventListener(e, stop); }; }, []);
  const go = { toIndex: (i, align = "start") => toRow(Math.floor(i / cols), align), toStart: () => toEdge(false), toEnd: () => toEdge(true) };
  useImperativeHandle(api, () => go);
  // Rows change height when the column count does.
  useEffect(() => { v.measure(); }, [cols]);
  const began = useRef(false);
  useLayoutEffect(() => {
    if (began.current || !rows.length) return;
    began.current = true;
    if (start >= items.length - 1 && items.length > 1) go.toEnd(); else if (start !== undefined) go.toIndex(start, "center");
  }, [rows.length]);
  const roles = plain ? [{}, () => ({})] : [{ role: "list", "aria-label": label }, (i) => ({ role: "listitem", "aria-setsize": items.length, "aria-posinset": i + 1 })];
  return (
    <>
      <div className={`v-list ${className}`} style={{ height: v.getTotalSize() }} {...roles[0]}>
        {rows.map((row) => (
          <div key={row.key} data-index={row.index} ref={v.measureElement} className="v-row" role={plain ? undefined : "presentation"}
            style={{ transform: `translateY(${row.start - margin}px)`, ...(cols > 1 && { display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, columnGap: gap }) }}>
            {items.slice(row.index * cols, (row.index + 1) * cols).map((x, i) => { const at = row.index * cols + i; return <div className="v-item" key={at} {...roles[1](at)}>{children(x, at)}</div>; })}
          </div>
        ))}
      </div>
      {marker && <Marker scroller={scroller} v={v} items={items} cols={cols} rows={grid.rows} margin={margin} where={where} go={go} />}
    </>
  );
}

/** True for a moment after scrolling, or moving the pointer over the list. */
function useAwake(offset, scroller) {
  const [awake, setAwake] = useState(true), timer = useRef(0);
  const wake = useCallback(() => { setAwake(true); clearTimeout(timer.current); timer.current = setTimeout(() => setAwake(false), 1800); }, []);
  useEffect(wake, [offset]);
  useEffect(() => {
    const el = scroller ? scroller.current : window;
    el.addEventListener("pointermove", wake, { passive: true });
    return () => { el.removeEventListener("pointermove", wake); clearTimeout(timer.current); };
  }, []);
  return awake;
}

/** Where you are in a long list, with buttons to jump to either end. Fades away when nothing moves. */
function Marker({ scroller, v, items, cols, rows, margin, where, go }) {
  const range = v.range, height = v.scrollRect?.height || 0, offset = v.scrollOffset || 0, awake = useAwake(offset, scroller);
  if (!range || rows < 12 || v.getTotalSize() < height * 1.6) return null;
  const inside = !margin, first = v.getVirtualItemForOffset(offset + (inside ? 8 : 90 + BAR))?.index ?? 0, ended = offset + height >= margin + v.getTotalSize() - 4, at = ended ? items.length - 1 : Math.min(items.length - 1, first * cols);
  if (!inside && offset + height < margin + 120) return null;
  return (
    <div className={`marker${inside ? " inside" : ""}${awake ? "" : " asleep"}`} role="group" aria-label="Position in the list">
      <Btn icon kind="quiet" size="1" aria-label="Jump to the first" title="Jump to the first" onClick={go.toStart}><ArrowUp size={16} /></Btn>
      <span>{where && <b>{where(items[at])}</b>}{fmt(at + 1)} of {fmt(items.length)}</span>
      <Btn icon kind="quiet" size="1" aria-label="Jump to the last" title="Jump to the last" onClick={go.toEnd}><ArrowDown size={16} /></Btn>
    </div>
  );
}

// Draws one Wrapped slide as a picture, in the sizes Instagram and WhatsApp use. The same slides, in the same order
// from top to bottom, as Slide in Wrapped.jsx.
import { shades } from "./shades.js";
import { HIDDEN, pieces, trim } from "./wrapped.js";

const RAMP = ["#1c1c1c", "#9d174d", "#e11d48", "#f43f5e", "#fdba74"];
export const TONES = {
  ink: { bg: "#0a0a0a", fg: "#ffffff", soft: "#a3a3a3", bar: "#f43f5e", track: "#242424", tile: "#1a1a1a", cells: RAMP },
  rose: { bg: "#d0163f", fg: "#ffffff", soft: "#ffe1e6", bar: "#ffffff", track: "#a81235", tile: "#b61238", cells: RAMP },
  cobalt: { bg: "#1b3a8f", fg: "#ffffff", soft: "#c3d6ff", bar: "#fdba74", track: "#2a4ea8", tile: "#24459c", cells: ["#24459c", "#3b62c4", "#5b8df0", "#93bbff", "#fdba74"] },
  plum: { bg: "#2e1021", fg: "#ffffff", soft: "#eab4c6", bar: "#f43f5e", track: "#4a1c36", tile: "#41182f", cells: ["#41182f", "#9d174d", "#e11d48", "#f43f5e", "#fdba74"] },
  paper: { bg: "#f7f7f7", fg: "#141414", soft: "#5c5c5c", bar: "#e11d48", track: "#e2e2e2", tile: "#e4e4e4", cells: RAMP },
};
/**
 * `top` and `bottom` are kept clear. On a story, Instagram puts its own bar and reply box there. `scale` shrinks
 * everything a little, so the shorter pictures still hold a whole slide.
 */
export const FORMATS = {
  story: { name: "Story", hint: "Instagram and Facebook stories, WhatsApp status", width: 1080, height: 1920, scale: 1, top: 270, bottom: 300 },
  post: { name: "Post", hint: "Instagram posts and carousels", width: 1080, height: 1350, scale: .84, top: 90, bottom: 90 },
  square: { name: "Square", hint: "WhatsApp chats, profile grids, X", width: 1080, height: 1080, scale: .7, top: 80, bottom: 80 },
};
const PAD = 96, FONT = '"Schibsted Grotesk Variable", system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';

/** In the middle of every slide, between the headline and the rest, so it stays in any crop. */
export const MARK = "My IG Stats by @_nandhu_kn";
const SITE = "myigstats.vercel.app";

const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

/** A slide on its own canvas. `draw(k)` paints it as it looks `k` seconds after appearing, or finished without `k`. */
export async function slidePainter(slide, format = "story") {
  const f = FORMATS[format], W = f.width / f.scale, H = f.height / f.scale, room = W - PAD * 2, t = TONES[slide.tone];
  await Promise.all([document.fonts.load(`800 100px ${FONT}`), document.fonts.load(`500 40px ${FONT}`)]).catch(() => {});
  const canvas = Object.assign(document.createElement("canvas"), { width: f.width, height: f.height }), c = canvas.getContext("2d");
  c.scale(f.scale, f.scale); c.textBaseline = "alphabetic";
  const top = f.top / f.scale, floor = H - f.bottom / f.scale, limit = floor - 84;

  // How far along something is that starts after `wait` seconds. `rise` fades a piece in while it moves up a little.
  let k = Infinity;
  const at = (wait, long = .55) => (k === Infinity ? 1 : ease((k - wait) / long));
  const rise = (wait, piece) => { const e = at(wait); if (e === 1) return piece(); c.save(); c.globalAlpha *= e; c.translate(0, (1 - e) * 44); const out = piece(); c.restore(); return out; };
  /** The first number in a text on its way up. Years, which have four digits and no comma, and small numbers just appear. */
  const counted = (text, wait) => { const e = at(wait, 1.1); return e === 1 ? text : String(text).replace(/\d[\d,]*/, (x) => { const n = Number(x.replace(/,/g, "")); return n < 20 || /^\d{4}$/.test(x) ? x : x.includes(",") ? Math.round(n * e).toLocaleString("en-US") : String(Math.round(n * e)); }); };

  // Measuring text is the slow part, and the same texts come back for every frame of a video. `dry` measures without drawing.
  let size = 0, style = "", dry = false;
  const known = new Map(), once = (key, make) => { let v = known.get(key); if (v === undefined) known.set(key, v = make()); return v; };
  const measure = (text) => once(`${style}|${c.letterSpacing}|${text}`, () => c.measureText(text).width);
  const font = (px, weight = 500) => { size = px; style = `${weight} ${px}`; c.font = `${weight} ${px}px ${FONT}`; };
  // Hidden names are blocks (see hideName), drawn as a blurred bar as wide as three letters are tall.
  const parts = (text) => String(text).split(new RegExp(`(${HIDDEN})`)).filter(Boolean), wide = (text) => parts(text).reduce((w, p) => w + (p === HIDDEN ? size * 3 : measure(p)), 0);
  // Blurring is slow, so each bar is blurred once and then copied.
  const blurred = (size, color) => once(`bar|${size}|${color}`, () => {
    const b = Object.assign(document.createElement("canvas"), { width: Math.ceil(size * 3.8 * f.scale), height: Math.ceil(size * 1.8 * f.scale) }), d = b.getContext("2d");
    d.scale(b.width / (size * 3.8), b.height / (size * 1.8)); d.fillStyle = color; if ("filter" in d) d.filter = `blur(${size * .09 * f.scale}px)`;
    d.beginPath(); d.roundRect(size * .48, size * .5, size * 2.84, size * .74, size * .2); d.fill();
    return b;
  });
  const put = (text, x, y) => {
    for (const p of parts(text)) {
      if (p !== HIDDEN) { if (!dry) c.fillText(p, x, y); x += measure(p); continue; }
      if (!dry) { const b = blurred(size, c.fillStyle), alpha = c.globalAlpha; c.globalAlpha = alpha * .6; c.drawImage(b, x - size * .4, y - size * 1.2, size * 3.8, size * 1.8); c.globalAlpha = alpha; }
      x += size * 3;
    }
  };
  const box = (x, y, w, h, r) => { if (dry) return; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const wrap = (text, max = room) => {
    const lines = [];
    let line = "";
    for (const word of String(text).split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (wide(next) <= max || !line) line = next; else { lines.push(line); line = word; } }
    return line ? [...lines, line] : lines;
  };
  const cut = (text, max) => { if (wide(text) <= max) return text; let s = [...String(text)]; while (s.length && wide(`${s.join("")}…`) > max) s = s.slice(0, -1); return `${s.join("")}…`; };
  const write = (text, y, px, weight, color, lead) => { font(px, weight); c.fillStyle = color; for (const l of wrap(text)) { y += px * lead; put(l, PAD, y - px * (lead - 1) * .6); } return y; };
  const fit = (text, from, weight, lines, width) => { const px = once(`fit|${from}|${weight}|${lines}|${width}|${c.letterSpacing}|${text}`, () => fitted(text, from, weight, lines, width)); font(px, weight); return px; };
  const fitted = (text, px, weight, lines, width) => { for (font(px, weight); px > 26 && (wrap(text, width).length > lines || wrap(text, width).some((l) => wide(l) > width)); font(px -= 4, weight)); return px; };
  const cell = (x, y, s, e) => { const w = s * e, d = (s - w) / 2; box(x + d, y + d, w, w, w * .22); };
  const badge = (pixels, x, y, px) => { const s = px / 8; pixels.forEach((v, i) => { const e = at(.1 + (i % 8 + Math.floor(i / 8)) * .04, .3); if (v && e) { c.fillStyle = t.cells[v]; cell(x + (i % 8) * s, y + Math.floor(i / 8) * s, s * .9, e); } }); };

  function body(s, y) {
    if (s.badge && !s.bento) { badge(s.badge, PAD, y + 10, 330); y += 380; }
    if (s.big) { const px = fit(s.big, 190, 800, 3, room); c.letterSpacing = "-0.03em"; y = rise(.05, () => write(s.big, y + 6, px, 800, t.fg, 1.03)); c.letterSpacing = "0px"; }
    y += s.big ? 68 : 40; rise(.12, () => { font(28, 600); c.fillStyle = t.soft; c.fillText(MARK, PAD, y); }); y += 10;
    if (s.text) y = rise(.2, () => write(s.text, y + 16, 46, 500, t.fg, 1.32));
    if (s.bento) y = bento(s, y + 26);
    if (s.stats?.length) {
      y += 40; const w = (room - 20) / 2;
      s.stats.forEach(([label, value], i) => {
        const x = PAD + (i % 2) * (w + 20), yy = y + Math.floor(i / 2) * 164;
        rise(.3 + i * .08, () => {
          c.fillStyle = t.tile; box(x, yy, w, 144, 24); fit(value, 62, 800, 1, w - 56); c.fillStyle = t.fg; put(counted(value, .3 + i * .08), x + 28, yy + 74);
          font(32, 500); c.fillStyle = t.soft; put(cut(label, w - 56), x + 28, yy + 118);
        });
      });
      y += Math.ceil(s.stats.length / 2) * 164 - 20;
    }
    if (s.cells) y = grid(s.cells, y + 40, format === "square" ? 200 : 330);
    if (s.heat) {
      y += 40; const step = room / 24, level = shades(s.heat);
      s.heat.forEach((n, i) => { const e = at(.35 + (i % 24) * .025 + Math.floor(i / 24) * .03, .3); if (e) { c.fillStyle = t.cells[level(n)]; cell(PAD + (i % 24) * step, y + Math.floor(i / 24) * step, step * .86, e); } });
      y += step * 7; rise(.5, () => { font(28, 500); c.fillStyle = t.soft; ["12 AM", "6 AM", "12 PM", "6 PM"].forEach((x, i) => c.fillText(x, PAD + i * 6 * step, y + 34)); }); y += 40;
    }
    if (s.list?.length) y += 14;
    (s.list || []).forEach(([name, value, share], i) => {
      const wait = (s.heat ? .8 : .35) + i * .1;
      y += share === undefined ? 72 : 78;
      rise(wait, () => {
        font(42, 700); c.fillStyle = t.fg; const v = cut(value, room * .62), used = wide(v), now = share === undefined ? v : counted(v, wait); put(now, W - PAD - wide(now), y);
        font(42, share === undefined ? 500 : 600); c.fillStyle = share === undefined ? t.soft : t.fg; put(cut(name, room - used - 36), PAD, y);
        if (share !== undefined) { c.fillStyle = t.track; box(PAD, y + 22, room, 14, 7); c.fillStyle = t.bar; box(PAD, y + 22, room * (share && Math.max(.1, share)) * at(wait + .1, .8), 14, 7); }
      });
      if (share !== undefined) y += 36;
    });
    if (s.tags?.list.length) {
      y += 78; rise(.6, () => { font(34, 500); c.fillStyle = t.soft; c.fillText(s.tags.label, PAD, y); }); y += 24;
      let x = PAD; font(36, 600);
      s.tags.list.forEach((tag, i) => { const text = cut(tag, room - 48), w = wide(text) + 48; if (x > PAD && x + w > W - PAD) { x = PAD; y += 80; } rise(.7 + i * .08, () => { c.fillStyle = t.tile; box(x, y, w, 66, 33); c.fillStyle = t.fg; put(text, x + 24, y + 46); }); x += w + 14; });
      y += 66;
    }
    if (s.note) y = rise(.9, () => write(s.note, y + 36, 33, 500, t.soft, 1.36));
    return y;
  }
  function grid({ cols, counts }, y, tall) {
    const rows = Math.ceil(counts.length / cols), step = Math.min(room / cols, tall / rows), level = shades(counts);
    counts.forEach((n, i) => { const e = at(.45 + ((i % cols) / cols) * .6 + (Math.floor(i / cols) / rows) * .4, .3); if (e) { c.fillStyle = t.cells[level(n)]; cell(PAD + (i % cols) * step, y + Math.floor(i / cols) * step, step * .85, e); } });
    return y + rows * step;
  }
  function bento(s, y) {
    const w = (room - 20) / 2, [[label, name], ...rest] = s.bento, last = rest.length % 2 ? rest.pop() : null;
    rise(.05, () => {
      c.fillStyle = "#d0163f"; box(PAD, y, room, 270, 32);
      c.fillStyle = "#2e1021"; box(PAD + 24, y + 24, 222, 222, 24); badge(s.badge, PAD + 50, y + 50, 174);
      font(34, 600); c.fillStyle = "#ffe1e6"; c.fillText(label, PAD + 282, y + 74);
      const px = fit(name, 70, 800, 2, room - 320); c.fillStyle = "#ffffff"; wrap(name, room - 320).forEach((l, i) => put(l, PAD + 282, y + 100 + px * .86 + i * px * 1.04));
    });
    y += 290;
    const tile = ([label, v], x, wd, i) => rise(.25 + i * .09, () => { c.fillStyle = t.tile; box(x, y, wd, 158, 28); font(31, 500); c.fillStyle = t.soft; put(cut(label, wd - 56), x + 28, y + 54); fit(v, 54, 750, 1, wd - 56); c.fillStyle = t.fg; put(counted(v, .25 + i * .09), x + 28, y + 118); });
    rest.forEach((x, i) => { tile(x, PAD + (i % 2) * (w + 20), w, i); if (i % 2) y += 178; });
    if (last) { tile(last, PAD, room, rest.length); y += 178; }
    return y - 20;
  }

  const paint = (n, down) => { c.fillStyle = t.bg; c.fillRect(0, 0, W, H); return body(trim(slide, n), write(slide.title, top, 56, 650, t.soft, 1.2) + 14 + down); };
  dry = true;
  let less = 0, end = paint(0, 0);
  while (end > limit && less < pieces(slide)) end = paint(++less, 0);
  // Whatever room is left goes around the middle, so short slides don't hang from the top.
  const down = Math.max(0, (limit - end) / 2);
  dry = false;
  function draw(seconds = Infinity) {
    k = seconds; paint(less, down);
    font(34, 700); c.fillStyle = t.fg; c.fillText("My IG Stats", PAD, floor);
    font(32, 500); c.fillStyle = t.soft; c.fillText(SITE, W - PAD - wide(SITE), floor);
  }
  draw();
  return { canvas, draw, color: t.bg };
}

const picture = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The picture couldn't be made."))), "image/png"));
const made = new WeakMap(); // slide -> {format: {promise, run}}
const waiting = [];
let busy = false;
async function next() {
  if (busy) return;
  busy = true;
  while (waiting.length) { await new Promise((ok) => setTimeout(ok)); await waiting.shift()?.(); }
  busy = false;
}

/**
 * A slide as a PNG. Each is made once, one at a time so the page stays smooth; asking again gives the same one. The
 * latest one asked for goes first, unless it can wait (`later`), as the small previews can.
 */
export function drawSlide(slide, format = "story", { later = false } = {}) {
  let mine = made.get(slide);
  if (!mine) made.set(slide, mine = {});
  let job = mine[format];
  if (!job) {
    job = mine[format] = {};
    job.promise = new Promise((ok, no) => { job.run = () => slidePainter(slide, format).then(({ canvas }) => picture(canvas)).then(ok, (e) => { delete mine[format]; no(e); }); });
    waiting.push(job.run);
  }
  const at = waiting.indexOf(job.run);
  if (!later && at > 0) waiting.unshift(...waiting.splice(at, 1));
  next();
  return job.promise;
}

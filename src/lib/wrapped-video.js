// The whole Wrapped story as an MP4, made in the browser: nothing is uploaded. Loaded only when someone asks for one.
import { AudioBufferSource, BufferTarget, canEncodeAudio, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output } from "mediabunny";
import { BAR, bar, room } from "./music.js";
import { FORMATS, slidePainter } from "./wrapped-image.js";
import { COLS, look, ROWS, shownAt, squareAt, waitFor, WIPE } from "./wipe.js";

const FPS = 30, RATE = 48000, SLIDE = BAR * 1.5, LAST = BAR * 2; // slides change on the beat
const MOVING = 2.6; // after this many seconds a slide has settled and doesn't need painting again

export const videoLength = (n) => SLIDE * (n - 1) + LAST;

/** The same tune as in the story, faded out at the end. */
async function song(seconds) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), out = ctx.createGain();
  out.gain.value = .95; out.gain.setValueAtTime(.95, seconds - 2.2); out.gain.linearRampToValueAtTime(0, seconds - .05);
  out.connect(ctx.destination);
  const parts = room(ctx, out);
  for (let i = 0; i * BAR < seconds; i++) bar(ctx, parts, i, i * BAR);
  return ctx.startRendering();
}

/** One moment of the change to slide `i` (see wipe.js), the way Story.jsx does it with styles. */
function change(c, i, k, before, slide, W, H) {
  const now = look(i, k);
  if (!now) {
    c.drawImage(before.canvas, 0, 0);
    const w = W / COLS, h = H / ROWS; c.fillStyle = slide.color; c.beginPath();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const e = squareAt(x, y, k), a = w * e + (e === 1 ? 1 : 0), b = h * e + (e === 1 ? 1 : 0); if (e) c.roundRect(x * w + (w - a) / 2, y * h + (h - b) / 2, a, b, (1 - e) * w * .4); }
    c.fill(); c.globalAlpha = shownAt(k); c.drawImage(slide.canvas, 0, 0); c.globalAlpha = 1;
    return;
  }
  c.fillStyle = "#0a0a0a"; c.fillRect(0, 0, W, H);
  for (const which of now.top === "new" ? ["old", "new"] : ["new", "old"]) {
    const l = now[which];
    c.save(); c.translate(W / 2 + (l.x || 0) * W, H / 2 + (l.y || 0) * H); c.rotate(((l.turn || 0) * Math.PI) / 180); c.scale(l.size ?? 1, l.size ?? 1); c.translate(-W / 2, -H / 2);
    c.beginPath();
    if (l.circle !== undefined) c.arc(W / 2, H / 2, l.circle * Math.hypot(W, H) / 2, 0, 7);
    else if (l.shape) l.shape.forEach(([x, y], n) => (n ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H)));
    else c.roundRect(0, 0, W, H, (l.round || 0) * W * .06);
    c.clip(); c.drawImage((which === "new" ? slide : before).canvas, 0, 0);
    if (l.dim) { c.globalAlpha = l.dim; c.fillStyle = "#000"; c.fillRect(0, 0, W, H); }
    c.restore();
  }
}

/** `onProgress` gets 0 to 1. Aborting `signal` stops it with an AbortError. */
export async function makeVideo(slides, { format = "story", music = true, onProgress = () => {}, signal } = {}) {
  const { width, height } = FORMATS[format], seconds = videoLength(slides.length);
  const codec = typeof VideoEncoder === "function" && await getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width, height, bitrate: 8e6 });
  if (!codec) throw new Error("This browser can't make videos. Try a recent Chrome, Edge or Safari.");
  const canvas = Object.assign(document.createElement("canvas"), { width, height }), c = canvas.getContext("2d", { alpha: false });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const picture = new CanvasSource(canvas, { codec, bitrate: 8e6, keyFrameInterval: 2 });
  output.addVideoTrack(picture, { frameRate: FPS });
  let sound = null, tune = null;
  if (music) {
    // Not every browser can write AAC, the one sound format every app plays, so those load an encoder for it.
    if (!(await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: RATE, bitrate: 160e3 }))) (await import("@mediabunny/aac-encoder")).registerAacEncoder();
    tune = await song(seconds);
    sound = new AudioBufferSource({ codec: "aac", bitrate: 160e3 });
    output.addAudioTrack(sound);
  }
  try {
    await output.start();
    if (sound) { await sound.add(tune); sound.close(); }
    const frames = Math.round(seconds * FPS);
    let now = -1, slide = null, before = null, settled = false;
    for (let f = 0; f < frames; f++) {
      signal?.throwIfAborted();
      const time = f / FPS, i = Math.min(slides.length - 1, Math.floor(time / SLIDE + 1e-6)), k = time - i * SLIDE;
      if (i !== now) { before = slide; before?.draw(); slide = await slidePainter(slides[i], format); now = i; settled = false; }
      if (!settled) {
        const wiping = before && k < WIPE, inside = before ? k - waitFor(i) : k;
        if (inside > MOVING) { slide.draw(); settled = true; } else slide.draw(Math.max(0, inside));
        if (wiping) change(c, i, k, before, slide, width, height);
        else c.drawImage(slide.canvas, 0, 0);
      }
      await picture.add(f / FPS, 1 / FPS);
      if (f % 6 === 0) { onProgress(f / frames); await new Promise((ok) => setTimeout(ok)); }
    }
    await output.finalize();
  } catch (e) { if (output.state !== "finalized") await output.cancel().catch(() => {}); throw e; }
  onProgress(1);
  return new Blob([output.target.buffer], { type: "video/mp4" });
}

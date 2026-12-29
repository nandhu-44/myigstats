// The whole Wrapped story as an MP4, made in the browser: nothing is uploaded. Loaded only when someone asks for one.
import { AudioBufferSource, BufferTarget, canEncodeAudio, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output } from "mediabunny";
import { BAR, bar, room } from "./music.js";
import { FORMATS, slidePainter } from "./wrapped-image.js";
import { COLS, COVERED, ROWS, WIPE, wipeAt } from "./wipe.js";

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
        const wiping = before && k < WIPE, inside = before ? k - COVERED : k;
        if (inside > MOVING) { slide.draw(); settled = true; } else slide.draw(Math.max(0, inside));
        if (wiping) {
          c.drawImage(before.canvas, 0, 0);
          const w = width / COLS, h = height / ROWS; c.fillStyle = slide.color;
          for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
            const e = wipeAt(i, x, y, k), a = w * e + (e === 1 ? 1 : 0), b = h * e + (e === 1 ? 1 : 0);
            if (e) { c.beginPath(); c.roundRect(x * w + (w - a) / 2, y * h + (h - b) / 2, a, b, (1 - e) * w * .4); c.fill(); }
          }
          c.globalAlpha = Math.min(1, Math.max(0, (k - COVERED) / (WIPE - COVERED))); c.drawImage(slide.canvas, 0, 0); c.globalAlpha = 1;
        } else c.drawImage(slide.canvas, 0, 0);
      }
      await picture.add(f / FPS, 1 / FPS);
      if (f % 6 === 0) { onProgress(f / frames); await new Promise((ok) => setTimeout(ok)); }
    }
    await output.finalize();
  } catch (e) { if (output.state !== "finalized") await output.cancel().catch(() => {}); throw e; }
  onProgress(1);
  return new Blob([output.target.buffer], { type: "video/mp4" });
}

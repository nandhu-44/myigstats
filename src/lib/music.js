// Background music for Wrapped: a slow lo-fi hip-hop beat. It's played by the browser from the notes below, so it's
// original, nothing is downloaded, and it never runs out.
const BEAT = 60 / 82, STEP = BEAT / 4, BAR = BEAT * 4, SWING = .22; // every second sixteenth lands late
// Bass note and electric piano chord for each bar, as MIDI numbers: Cmaj9, Am7, Fmaj9, G6, Cmaj9, Em7, Fmaj9, G sus.
const SONG = [[36, [64, 67, 71, 74]], [45, [64, 67, 72, 76]], [41, [64, 67, 69, 72]], [43, [62, 67, 71, 76]], [36, [64, 67, 71, 74]], [40, [62, 67, 71, 74]], [41, [64, 67, 69, 72]], [43, [62, 67, 69, 72]]];
// The tune, in steps of a sixteenth: [step, note], on the major pentatonic, with room around it.
const TUNE = { 0: [[4, 79], [6, 81], [8, 84], [11, 81]], 1: [[4, 79], [7, 76]], 2: [[4, 81], [6, 79], [8, 76], [11, 74]], 3: [[6, 76], [8, 79]], 4: [[4, 79], [6, 81], [8, 84], [11, 88]], 5: [[4, 86], [7, 83], [10, 79]], 6: [[4, 81], [8, 84]], 7: [[4, 81], [6, 79]] };
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

/** Repeatable small differences, so it sounds played, not programmed. From -1 to 1. */
const human = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };

/** The instruments' shared effects. Returns where to send each part. */
function room(ctx, out) {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, freq, to, q = .5) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; };
  const wobble = (rate, depth, param) => { const o = ctx.createOscillator(); o.frequency.value = rate; o.connect(gain(depth, param)); o.start(); };
  const noise = (seconds, make) => { const b = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = make(i, d.length); } return b; };

  const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -16; glue.ratio.value = 3; glue.attack.value = .02; glue.release.value = .2;
  glue.connect(filter("lowpass", 12000, out));
  const hall = ctx.createConvolver(); hall.buffer = noise(1.6, (i, n) => (Math.random() * 2 - 1) * (1 - i / n) ** 3.5); hall.connect(gain(.3, glue));

  // The keys go through a warm, slightly drifting tape: soft overdrive, a dull top and a little pitch wobble.
  const tape = ctx.createDelay(.1), warm = ctx.createWaveShaper(), duck = gain(1, tape);
  tape.delayTime.value = .02; wobble(.55, .0011, tape.delayTime); wobble(5.2, .00007, tape.delayTime);
  warm.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.7) / 1.1);
  tape.connect(filter("lowpass", 4200, warm)); warm.connect(gain(1.15, glue)); warm.connect(gain(.5, hall));

  const lead = gain(1), echo = ctx.createDelay(2), again = gain(.36, echo);
  echo.delayTime.value = STEP * 3; lead.connect(gain(1.1, glue)); lead.connect(hall); lead.connect(echo); echo.connect(filter("lowpass", 1800, again)); echo.connect(gain(.35, glue));
  const kit = filter("lowpass", 9500, glue); kit.connect(gain(.12, hall));

  // Vinyl: quiet hiss with a crackle now and then.
  const vinyl = ctx.createBufferSource(); let pop = 0;
  vinyl.buffer = noise(4, () => { pop = Math.random() < .00005 ? (Math.random() * 2 - 1) * 1.6 : pop * .86; return pop + (Math.random() * 2 - 1) * .05; });
  vinyl.loop = true; vinyl.connect(filter("bandpass", 2600, gain(.055, out), .4)); vinyl.start();
  return { keys: duck, duck: duck.gain, lead, kit, bass: filter("lowpass", 420, glue), hiss: noise(1, () => Math.random() * 2 - 1) };
}

/** One electric piano note: a sine whose bite comes from a second one and fades quickly. */
function key(ctx, to, freq, at, long, level) {
  const o = ctx.createOscillator(), m = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
  o.frequency.value = freq; m.frequency.value = freq * 2; m.connect(depth).connect(o.frequency);
  depth.gain.setValueAtTime(freq * (.5 + level * 6), at); depth.gain.setTargetAtTime(freq * .12, at, .16);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .006); g.gain.setTargetAtTime(level * .35, at + .01, .45); g.gain.setTargetAtTime(0, at + long, .09);
  o.connect(g).connect(to); for (const x of [o, m]) { x.start(at); x.stop(at + long + .7); }
}
function hit(ctx, to, hiss, { at, type, freq, level, fall, q = .8 }) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = hiss; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(level, at); g.gain.setTargetAtTime(0, at, fall);
  s.connect(f).connect(g).connect(to); s.start(at, .3 + .3 * human(at)); s.stop(at + fall * 8);
}
function thump(ctx, to, at, from, down, level, fall, type = "sine") {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(down, at + .07);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .003); g.gain.setTargetAtTime(0, at + .02, fall);
  o.connect(g).connect(to); o.start(at); o.stop(at + fall * 8);
}

/** Schedules bar `i`. Two bars of keys alone, then the beat comes in. */
export function bar(ctx, parts, i, at) {
  const [low, chord] = SONG[i % 8], drums = i >= 2, fill = i % 8 === 7;
  const t = (step, loose = .005) => Math.max(0, at + step * STEP + (step % 2 ? SWING * STEP : 0) + human(i * 16 + step) * loose);

  // Keys: a long chord on one, and a softer answer after two.
  chord.forEach((n, k) => key(ctx, parts.keys, hz(n), t(0) + k * .014, BEAT * 2.1, .1 + .012 * human(i + k)));
  chord.slice(1).forEach((n, k) => key(ctx, parts.keys, hz(n), t(i % 2 ? 11 : 10) + k * .01, BEAT * 1.1, .066 + .01 * human(i * 3 + k)));
  if (i >= 4) for (const [step, n] of TUNE[(i - 4) % 8] || []) key(ctx, parts.lead, hz(n), t(step, .012), STEP * 2.6, .052);
  if (!drums) return;

  const kicks = fill ? [0, 7, 10, 15] : i % 2 ? [0, 3, 10] : [0, 7, 10];
  for (const s of kicks) {
    const x = t(s, .003);
    thump(ctx, parts.kit, x, 135, 55, s ? .27 : .33, .06);
    parts.duck.setTargetAtTime(.78, x, .012); parts.duck.setTargetAtTime(1, x + .09, .11);
  }
  for (const s of [4, 12]) { const x = t(s, .004) + .008; hit(ctx, parts.kit, parts.hiss, { at: x, type: "bandpass", freq: 1900, level: .5, fall: .045, q: .6 }); thump(ctx, parts.kit, x, 230, 175, .16, .035, "triangle"); }
  if (i % 4 === 3) hit(ctx, parts.kit, parts.hiss, { at: t(15), type: "bandpass", freq: 1700, level: .09, fall: .03 });
  for (let s = 0; s < 16; s += 2) hit(ctx, parts.kit, parts.hiss, { at: t(s, .006), type: "highpass", freq: 6800, level: (s % 4 ? .17 : .11) * (1 + .25 * human(i * 7 + s)), fall: s === 14 && i % 4 === 1 ? .075 : .016 });
  for (const s of i % 2 ? [7, 13] : [5]) hit(ctx, parts.kit, parts.hiss, { at: t(s, .006), type: "highpass", freq: 7200, level: .04, fall: .012 });

  // Bass: with the kick, and a step up at the end of the bar.
  for (const [s, n, long] of [[0, low, 2.2], [i % 2 ? 3 : 7, low, .8], [10, low + (i % 4 === 3 ? 7 : 0), 1.1], ...(i % 2 ? [[14, low + 12, .4]] : [])]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), x = t(s, .003);
    o.type = "triangle"; o.frequency.setValueAtTime(hz(n) * .97, x); o.frequency.setTargetAtTime(hz(n), x, .015);
    g.gain.setValueAtTime(0, x); g.gain.linearRampToValueAtTime(.12, x + .012); g.gain.setTargetAtTime(0, x + long * BEAT * .55, .09);
    o.connect(g).connect(parts.bass); o.start(x); o.stop(x + long * BEAT + .6);
  }
}
export { BAR, room };

/** A player: play() fades in, pause() fades out, close() ends it. Must first be played from a click. */
export function createMusic() {
  let ctx = null, master, parts = null, next = 0, i = 0, timer = 0, off = 0, setup = 0;
  const more = () => { if (!parts) return; while (next < ctx.currentTime + BAR * 1.2) { bar(ctx, parts, i++, next); next += BAR; } };
  const fade = (to, time) => { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(to, ctx.currentTime, time); };
  return {
    play() {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!ctx) { ctx = new Ctx(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); setup = setTimeout(() => { parts = room(ctx, master); next = ctx.currentTime + .1; more(); }, 350); } // starting it needs the click, but the instruments can wait until the first slide is up
      clearTimeout(off); clearInterval(timer);
      ctx.resume().catch(() => {});
      more(); timer = setInterval(more, 700); fade(.6, .4);
    },
    pause() { if (!ctx) return; fade(0, .12); clearInterval(timer); clearTimeout(off); off = setTimeout(() => ctx.suspend(), 600); },
    close() { if (!ctx) return; fade(0, .12); clearInterval(timer); clearTimeout(off); clearTimeout(setup); const c = ctx; ctx = null; setTimeout(() => c.close(), 600); },
  };
}

// Opens an export and works out its Wrapped, on several cores and off the page's own thread. Without workers it still
// works, only slower.
import { finishScan, openArchive, scanArchive, shareOut } from "./archive.js";
import { finishGather, gather, shareJobs } from "./wrapped.js";

const HANDS = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency || 2) - 1));

function hand() {
  const w = new Worker(new URL("./reader-worker.js", import.meta.url), { type: "module" }), open = new Map();
  let n = 0;
  w.onmessage = ({ data: { id, progress, result, error } }) => {
    const job = open.get(id);
    if (!job) return;
    if (progress !== undefined) return job.onProgress(progress);
    open.delete(id);
    if (error) job.no(new Error(error)); else job.ok(result);
  };
  // The worker itself couldn't start or ran out of memory.
  w.onerror = (e) => { e.preventDefault(); for (const job of open.values()) job.no(Object.assign(new Error("worker"), { broken: true })); open.clear(); };
  return { ask: (job, data, onProgress = () => {}) => new Promise((ok, no) => { open.set(++n, { ok, no, onProgress }); w.postMessage({ id: n, job, ...data }); }), stop: () => w.terminate() };
}

/** Runs one job per list, and adds up how far they all are. */
const all = (hands, job, lists, total, onProgress) => { const at = lists.map(() => 0); return Promise.all(lists.map((data, i) => hands[i].ask(job, data, (n) => { at[i] = n; onProgress(at.reduce((a, b) => a + b, 0), total); }))); };

/** Like scanArchive, from the chosen files. The archive's `wrapped(onProgress)` gives its Wrapped, which starts right away. */
export async function openExport(files, onProgress = () => {}) {
  const entries = await openArchive(files);
  let hands = [], archive;
  const stop = () => { hands.forEach((h) => h.stop()); hands = []; };
  try {
    const lists = shareOut(entries, HANDS), total = lists.reduce((n, l) => n + l.length, 0);
    onProgress(0, total);
    hands = lists.map(hand);
    // A path set on a file doesn't survive the trip to a worker, and photos aren't needed there.
    const sent = files.map((file) => ({ file, path: file.path || file.webkitRelativePath || file.name })).filter(({ path }) => !/\.(jpe?g|png|webp|gif|heic|mp4|mov|webm|m4a|aac|mp3|wav|srt)$/i.test(path));
    await Promise.all(hands.map((h) => h.ask("open", { files: sent })));
    archive = finishScan(entries, await all(hands, "scan", lists.map((paths) => ({ paths })), total, onProgress));
  } catch (e) {
    stop();
    if (!e.broken && e.name !== "ReferenceError" && e.name !== "DataCloneError" && e.name !== "SecurityError") throw e;
    archive = await scanArchive(entries, onProgress);
  }

  let part = 0, tell = () => {};
  const work = async () => {
    const report = (n, total) => tell(part = n / total);
    if (hands.length) try {
      const thin = { me: archive.me, profile: archive.profile, datasets: [], threads: archive.threads.map(({ key, title, people, gone }) => ({ key, title, people, gone })) };
      const lists = shareJobs(archive, hands.length).map((jobs) => jobs.map(({ ds, t }) => (ds ? { ds: { key: ds.key, section: ds.section, files: ds.files } } : { t: { key: t.key, title: t.title, people: t.people, gone: t.gone, files: t.files } })));
      return finishGather(await all(hands, "gather", lists.map((jobs) => ({ jobs, archive: thin })), lists.reduce((n, l) => n + l.length, 0), report));
    } catch { /* do it here instead */ } finally { stop(); }
    return gather(archive, { onProgress: report });
  };
  const wrapped = work();
  wrapped.catch(() => {}); // whoever asks for it hears about it
  archive.wrapped = (onProgress) => { tell = onProgress; onProgress(part); return wrapped; };
  return archive;
}

// Reads an export away from the page, so the page never freezes. reader.js starts a few of these and shares out the work.
import { openArchive, scanFiles } from "./archive.js";
import { gatherPart } from "./wrapped.js";

let entries = null;
const slowly = (f) => { let last = 0; return (n) => { const now = performance.now(); if (now - last > 80) { last = now; f(n); } }; };
self.onmessage = async ({ data: { id, job, ...x } }) => {
  const onProgress = slowly((n) => self.postMessage({ id, progress: n }));
  try {
    if (job === "open") { entries = await openArchive(x.files.map(({ file, path }) => Object.assign(file, { path }))); self.postMessage({ id, result: true }); }
    else if (job === "scan") self.postMessage({ id, result: await scanFiles(entries, x.paths, onProgress) });
    else self.postMessage({ id, result: await gatherPart({ ...x.archive, entries }, x.jobs, { onProgress }) });
  } catch (e) { self.postMessage({ id, error: e?.message || "That file couldn't be read." }); }
};

// Random access to ZIP files of any size. A full Instagram export runs to gigabytes, so the archive is
// never loaded: the file list is read from the end of the ZIP, and each file is read only when asked for.

const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50, END64 = 0x06064b50, LOCATOR64 = 0x07064b50;
const DAMAGED = "This ZIP file looks damaged. Try downloading the export again.";

// Far more than any real export has. A ZIP that claims more is broken, or made to use up memory.
const MAX_FILES = 2_000_000, MAX_LIST = 512 * 2 ** 20;

/**
 * A file's path with nothing in it that could lead outside the folder it's unpacked to: no "." or "..", no drive ("C:"),
 * no leading slash, no control characters.
 */
export function safePath(path) {
  const clean = String(path).replace(/[\x00-\x1f\x7f]/g, "").replace(/\\/g, "/");
  const parts = clean.split("/").map((p) => p.replace(/^(\s*[a-z]:)+/i, ""));
  return parts.filter((p) => p && !/^\s*\.{1,2}\s*$/.test(p)).join("/");
}

const read = async (blob, start, end) => new DataView(await blob.slice(start, end).arrayBuffer());
const u64 = (v, o) => Number(v.getBigUint64(o, true));

/** A DOS date and time from a ZIP header, read as local time like the zip tools that wrote it. */
function dosDate(time, date) {
  if (date <= 33) return null; // 1 January 1980 is what tools write when they don't know the date.
  const d = new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function isZip(blob) {
  if (blob.size < 22) return false;
  const sig = (await read(blob, 0, 4)).getUint32(0, true);
  return sig === LOCAL || sig === END;
}

/** Lists a ZIP's files: [{name, method, compressedSize, size, offset, modified}]. Reads ZIP64 too (over 4 GB or 65,535 files). */
export async function listZip(blob) {
  const tailStart = Math.max(0, blob.size - 22 - 65535 - 20);
  const tail = await read(blob, tailStart, blob.size);
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== END) e--;
  if (e < 0) throw new Error("This ZIP is incomplete or isn't a ZIP file. Check that the download finished, then try again.");

  let count = tail.getUint16(e + 10, true), cdSize = tail.getUint32(e + 12, true), cdStart = tail.getUint32(e + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdStart === 0xffffffff) {
    if (e < 20 || tail.getUint32(e - 20, true) !== LOCATOR64) throw new Error(DAMAGED);
    const at = u64(tail, e - 12);
    const v = await read(blob, at, at + 56);
    if (v.byteLength < 56 || v.getUint32(0, true) !== END64) throw new Error(DAMAGED);
    count = u64(v, 32); cdSize = u64(v, 40); cdStart = u64(v, 48);
  }

  // These come from the file, so check them before reading that much. Each file takes at least 46 bytes in the list.
  if (![count, cdSize, cdStart].every(Number.isSafeInteger) || cdStart + cdSize > blob.size || cdSize > MAX_LIST || count > MAX_FILES || count * 46 > cdSize) throw new Error(DAMAGED);

  const cd = await read(blob, cdStart, cdStart + cdSize);
  const dec = new TextDecoder();
  const files = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== CENTRAL) throw new Error(DAMAGED);
    const nameLen = cd.getUint16(p + 28, true), extraLen = cd.getUint16(p + 30, true), commentLen = cd.getUint16(p + 32, true);
    if (p + 46 + nameLen + extraLen + commentLen > cd.byteLength) throw new Error(DAMAGED);
    const f = {
      name: dec.decode(new Uint8Array(cd.buffer, p + 46, nameLen)),
      method: cd.getUint16(p + 10, true),
      crc: cd.getUint32(p + 16, true),
      compressedSize: cd.getUint32(p + 20, true),
      size: cd.getUint32(p + 24, true),
      offset: cd.getUint32(p + 42, true),
      modified: dosDate(cd.getUint16(p + 12, true), cd.getUint16(p + 14, true)),
    };
    // Values that don't fit in 32 bits move to the ZIP64 extra field, in this order.
    for (let x = p + 46 + nameLen, end = x + extraLen; x + 4 <= end; x += 4 + cd.getUint16(x + 2, true)) {
      if (cd.getUint16(x, true) !== 1) continue;
      let q = x + 4;
      const stop = Math.min(end, q + cd.getUint16(x + 2, true));
      for (const k of ["size", "compressedSize", "offset"]) if (f[k] === 0xffffffff) {
        if (q + 8 > stop) throw new Error(DAMAGED);
        f[k] = u64(cd, q); q += 8;
      }
      break;
    }
    files.push(f);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

/** One file's bytes as they are in the ZIP, still compressed. Only the header is read; the data is a view. */
export async function zipEntryRaw(blob, f, type = "") {
  const v = await read(blob, f.offset, f.offset + 30);
  if (v.byteLength < 30 || v.getUint32(0, true) !== LOCAL) throw new Error(DAMAGED);
  const start = f.offset + 30 + v.getUint16(26, true) + v.getUint16(28, true);
  return { data: blob.slice(start, start + f.compressedSize, type), method: f.method, crc: f.crc, size: f.size };
}

/** One file from listZip as a Blob. Stored files (most photos and videos) are a view into the ZIP, not a copy. */
export async function zipEntryBlob(blob, f, type = "") {
  const { data } = await zipEntryRaw(blob, f, type);
  if (f.method === 0) return data;
  if (f.method !== 8) throw new Error("This file uses a compression method the browser can't read.");
  const out = await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
  return out.slice(0, out.size, type);
}

// ------------------------------------------------------------------------------------------ writing

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });

/** A file outside a ZIP, in the form makeZip takes. Reads it once for the checksum. */
export async function looseRaw(blob) {
  let c = 0xffffffff;
  const reader = blob.stream().getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (const b of value) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  }
  return { data: blob, method: 0, crc: ~c >>> 0, size: blob.size };
}

/**
 * Packs files into a ZIP. `files` are [{path, modified, raw()}]. Files from an export keep their compressed bytes,
 * as views into the original, so packing gigabytes takes almost no memory.
 */
export async function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  if (files.length > 65534) throw new Error("That's too many files for one ZIP. Narrow the list first.");
  for (const f of files) {
    const { data, method, crc, size } = await f.raw(), name = enc.encode(safePath(f.path) || "file");
    const d = f.modified && f.modified.getFullYear() >= 1980 ? f.modified : new Date(1980, 0, 1);
    const head = (sig, len, at) => {
      const v = new DataView(new ArrayBuffer(len));
      v.setUint32(0, sig, true); v.setUint16(at - 2, 20, true); v.setUint16(at, 0x800, true); v.setUint16(at + 2, method, true);
      v.setUint16(at + 4, (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), true);
      v.setUint16(at + 6, ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), true);
      v.setUint32(at + 8, crc, true); v.setUint32(at + 12, data.size, true); v.setUint32(at + 16, size, true); v.setUint16(at + 20, name.length, true);
      return v;
    };
    const c = head(CENTRAL, 46, 8);
    c.setUint16(4, 20, true); c.setUint32(42, offset, true);
    parts.push(head(LOCAL, 30, 6), name, data); central.push(c, name);
    offset += 30 + name.length + data.size;
    if (offset > 0xfffffff0) throw new Error("That's more than 4 GB, too much for one ZIP. Narrow the list first.");
  }
  const cdSize = central.reduce((n, p) => n + p.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, END, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}

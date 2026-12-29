// What drawing a Wrapped slide needs, on the page or as a picture.
/** In the middle of every slide, between the headline and the rest, so it stays in any crop. */
export const MARK = "My IG Stats by @_nandhu_kn";

export const HIDDEN = "██████";

/** The same slide with `n` pieces fewer, for when it doesn't fit: rows go first, then tags, then the note. */
export function trim(slide, n) {
  if (!n) return slide;
  const rows = slide.list?.length || 0, tags = slide.tags?.list.length || 0;
  return { ...slide, list: slide.list?.slice(0, Math.max(0, rows - n)), tags: slide.tags && n - rows < tags ? { ...slide.tags, list: slide.tags.list.slice(0, tags - Math.max(0, n - rows)) } : null, note: n > rows + tags ? "" : slide.note };
}
export const pieces = (slide) => (slide.list?.length || 0) + (slide.tags?.list.length || 0) + (slide.note ? 1 : 0);

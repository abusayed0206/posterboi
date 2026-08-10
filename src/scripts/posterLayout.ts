/**
 * Shared layout math for natural-size edge-fill poster collage.
 * Individual posters keep their true aspect ratio R = 230/345.
 * Edge strips filled by duplicating the middle column (clipped to strip width).
 */

export const POSTER_RATIO = 230 / 345; // ≈ 0.6667

// Letterboxd's poster CDN live-resizes on request, but (empirically confirmed):
// - it rejects any crop whose w:h isn't an *exact* 230:345, no rounding slack — so h
//   must be a multiple of 3 (w = h*2/3 is only ever an integer when it is);
// - the max resolution it'll serve varies per poster (presumably tied to that film's
//   actual source art), so there's no single safe ceiling — callers must be ready for
//   a sized request to fail and fall back to the default crop (see proxy.ts / posterPreview.ts).
const MIN_POSTER_SOURCE_H = 345; // previous hardcoded "large" crop — floor so nothing regresses

/**
 * Rewrites a Letterboxd poster URL's embedded crop size to fetch a source
 * image no smaller than targetH, at an exact 230:345 ratio (the CDN rejects
 * anything else). Not guaranteed to succeed — see note above.
 */
export function sizedPosterUrl(url: string, targetH: number): string {
  const h = Math.max(MIN_POSTER_SOURCE_H, Math.round(Math.round(targetH) / 3) * 3);
  const w = (h / 3) * 2;
  return url.replace(/-0-\d+-0-\d+-crop/, `-0-${w}-0-${h}-crop`);
}

export interface EdgeFillOption {
  rows: number;
  maxCols: number;
  count: number;
}

export interface PosterLayout {
  rows: number;
  maxCols: number;
  coreCount: number;
  posterH: number;
  posterW: number;
  coreGridW: number;
  coreOffsetX: number;
  stripW: number;
  edgeCol: number;
}

/**
 * Returns every valid edge-fill option (rows × maxCols ≤ availableCount),
 * sorted ascending by count. Rows capped at 12; stops when count exceeds availableCount.
 */
export function getEdgeFillOptions(
  width: number,
  height: number,
  availableCount: number,
): EdgeFillOption[] {
  const options: EdgeFillOption[] = [];
  for (let rows = 1; rows <= 12; rows++) {
    const posterH = height / rows;
    const posterW = posterH * POSTER_RATIO;
    const maxCols = Math.max(1, Math.floor(width / posterW));
    const count = rows * maxCols;
    if (count > availableCount) break;
    options.push({ rows, maxCols, count });
  }
  return options;
}

/**
 * Compute the full edge-fill geometry for a given row count.
 */
export function computeEdgeFillLayout(
  width: number,
  height: number,
  rows: number,
): PosterLayout {
  const posterH = height / rows;
  const posterW = posterH * POSTER_RATIO;
  const maxCols = Math.max(1, Math.floor(width / posterW));
  const coreCount = rows * maxCols;
  const coreGridW = maxCols * posterW;
  const coreOffsetX = (width - coreGridW) / 2;
  const stripW = coreOffsetX;
  const edgeCol = Math.floor((maxCols - 1) / 2);
  return { rows, maxCols, coreCount, posterH, posterW, coreGridW, coreOffsetX, stripW, edgeCol };
}

/**
 * Look up the rows for a given core count. Returns null if count is not offered.
 */
export function rowsForCount(
  width: number,
  height: number,
  count: number,
): number | null {
  const options = getEdgeFillOptions(width, height, count);
  for (const opt of options) {
    if (opt.count === count) return opt.rows;
  }
  // Fallback: find closest offered count ≤ requested count
  let bestRows: number | null = null;
  for (let rows = 1; rows <= 12; rows++) {
    const posterH = height / rows;
    const posterW = posterH * POSTER_RATIO;
    const maxCols = Math.max(1, Math.floor(width / posterW));
    const optCount = rows * maxCols;
    if (optCount <= count) bestRows = rows;
  }
  return bestRows;
}

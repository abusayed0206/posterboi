/**
 * Shared layout math for natural-size edge-fill poster collage.
 * Individual posters keep their true aspect ratio R = 230/345.
 * Edge strips filled by duplicating the middle column (clipped to strip width).
 */

export const POSTER_RATIO = 230 / 345; // ≈ 0.6667

// Letterboxd's poster CDN doesn't live-resize to arbitrary dimensions — despite an
// exact 230:345 ratio being necessary, most exact-ratio heights still 403 outright.
// It only honors a small, fixed set of heights, confirmed by testing every value
// below against 10+ posters (including low-res 2026 promo art and old TV specials) —
// every one of these passed on every poster; everything tried in between (400, 500,
// 600, 800, 1000, 1200, 2000, 2400, 2700...) failed on most or all of them.
const SAFE_POSTER_HEIGHTS = [345, 450, 690, 750, 900, 1500, 1800, 3000];

/**
 * Rewrites a Letterboxd poster URL's embedded crop size to the smallest confirmed-safe
 * height that's still >= targetH (see SAFE_POSTER_HEIGHTS), so the request should
 * always succeed rather than needing a fallback for an arbitrary/rejected size.
 */
export function sizedPosterUrl(url: string, targetH: number): string {
  const h = SAFE_POSTER_HEIGHTS.find((candidate) => candidate >= targetH) ?? SAFE_POSTER_HEIGHTS.at(-1)!;
  const w = (h / 3) * 2;
  return url.replace(/-0-\d+-0-\d+-crop/, `-0-${w}-0-${h}-crop`);
}

// wsrv.nl (formerly images.weserv.nl) fetches, resizes, and re-serves an image with
// Access-Control-Allow-Origin: * — a CORS-safe, long-cached image proxy that isn't us,
// so drawing posters into a canvas for the PNG download no longer costs a Workers request
// per poster. It caches at its own edge (and Cloudflare's edge in front of it), so repeat
// requests for the same poster+size never even reach Letterboxd again within maxage.
const WSRV_MAX_AGE = '24d';

/**
 * Builds a wsrv.nl URL that fetches a Letterboxd poster (at a CDN-safe source size, see
 * sizedPosterUrl) and resizes it to exactly w×h — pixel-perfect for a canvas draw, with
 * no need to route the request through our own Worker.
 */
export function wsrvPosterUrl(posterUrl: string, w: number, h: number): string {
  const source = sizedPosterUrl(posterUrl, h);
  const params = new URLSearchParams({
    url: source,
    w: String(Math.round(w)),
    h: String(Math.round(h)),
    fit: 'cover',
    maxage: WSRV_MAX_AGE,
  });
  return `https://wsrv.nl/?${params.toString()}`;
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

/**
 * Shared layout math for edge-to-edge poster collage.
 * Zero gaps, zero padding, zero header/footer bands.
 * Every offered count tiles the canvas exactly.
 */

export const POSTER_RATIO = 230 / 345; // ≈ 0.6667

export interface PosterLayout {
  cols: number;
  rows: number;
}

/**
 * Compute the cell aspect ratio for a given grid on a canvas.
 * cellAspect = (width/cols) / (height/rows) = (width * rows) / (height * cols)
 */
function cellAspect(width: number, height: number, cols: number, rows: number): number {
  return (width * rows) / (height * cols);
}

/**
 * For a given count, find the best full-grid divisor pair (cols × rows == count)
 * where cols ∈ [2..12], rows ∈ [1..12]. "Best" = closest to the balanced target
 * cols ≈ sqrt(count * width / (R * height)). Returns { cols, rows }.
 */
function bestDivisorPair(count: number, width: number, height: number): PosterLayout {
  const R = POSTER_RATIO;
  const targetCols = Math.sqrt(count * width / (R * height));
  const maxCols = Math.min(12, count);
  let bestCols = 2;
  let bestDist = Infinity;
  for (let cols = 2; cols <= maxCols; cols++) {
    if (count % cols !== 0) continue;
    const rows = count / cols;
    if (rows < 1 || rows > 12) continue;
    const dist = Math.abs(cols - targetCols);
    if (dist < bestDist) {
      bestDist = dist;
      bestCols = cols;
    }
  }
  return { cols: bestCols, rows: count / bestCols };
}

/**
 * Returns every count ≤ availableCount whose best full grid has
 * |cellAspect - R| / R ≤ tolerance (default 25%), sorted ascending.
 */
export function getFillGridCounts(
  width: number,
  height: number,
  availableCount: number,
  tolerance = 0.25,
): number[] {
  const R = POSTER_RATIO;
  const counts = new Set<number>();

  for (let cols = 2; cols <= 12; cols++) {
    for (let rows = 1; rows <= 12; rows++) {
      const n = cols * rows;
      if (n > availableCount) continue;
      const ca = cellAspect(width, height, cols, rows);
      const mismatch = Math.abs(ca - R) / R;
      if (mismatch <= tolerance) {
        counts.add(n);
      }
    }
  }

  return Array.from(counts).sort((a, b) => a - b);
}

/**
 * Largest fill count ≤ availableCount.
 */
export function computeMaxFillPosters(width: number, height: number, availableCount: number): number {
  const fillCounts = getFillGridCounts(width, height, availableCount);
  return fillCounts.length > 0 ? fillCounts[fillCounts.length - 1] : 0;
}

/**
 * Compute the best fill layout for a count (balanced divisor, cols×rows == count).
 * Used by both preview and download.
 */
export function computeFillLayout(width: number, height: number, count: number): PosterLayout {
  if (count <= 0) return { cols: 1, rows: 1 };
  return bestDivisorPair(count, width, height);
}

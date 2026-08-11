/**
 * Live scaled poster preview.
 * Natural-size edge-fill: posters at true aspect ratio, edge strips with duplicates.
 */

import { computeEdgeFillLayout, rowsForCount, sizedPosterUrl } from './posterLayout';

export interface PreviewEntry {
  title: string;
  poster: string | null;
}

export function renderPosterPreview(
  container: HTMLElement,
  entries: PreviewEntry[],
  username: string,
  config: { width: number; height: number; count: number },
): void {
  container.innerHTML = '';

  if (config.count === 0) {
    container.innerHTML = '<p class="preview-empty">No posters to preview.</p>';
    return;
  }

  // Resolve rows for this count
  const rows = rowsForCount(config.width, config.height, config.count);
  if (rows === null) {
    container.innerHTML = '<p class="preview-empty">Invalid count for this size.</p>';
    return;
  }

  const layout = computeEdgeFillLayout(config.width, config.height, rows);

  // Scale to fit both container width AND viewport height
  const containerWidth = container.clientWidth || 900;
  const maxHeight = Math.max(window.innerHeight * 0.75, 300);
  const scale = Math.min(containerWidth / config.width, maxHeight / config.height);
  const displayW = Math.min(Math.round(config.width * scale), 900);
  const displayH = Math.round(config.height * scale);

  // Scale all geometry
  const sPosterH = layout.posterH * scale;
  const sPosterW = layout.posterW * scale;
  const sCoreOffsetX = layout.coreOffsetX * scale;
  // Fetch at the display's actual pixel density so HiDPI screens stay crisp.
  const posterFetchH = sPosterH * (window.devicePixelRatio || 1);

  // Build exactly coreCount tiles: real entries first, then empty placeholders
  const tiles: { poster: string | null; title: string }[] = [];
  for (let i = 0; i < layout.coreCount; i++) {
    const entry = entries[i];
    if (entry) {
      tiles.push({ poster: entry.poster, title: entry.title });
    } else {
      tiles.push({ poster: null, title: '' });
    }
  }

  // Build DOM
  const wrap = document.createElement('div');
  wrap.className = 'preview-wrap';

  const label = document.createElement('div');
  label.className = 'preview-label';
  const edgeFillNote = layout.stripW > 0 ? ' + EDGE FILL' : '';
  label.textContent = `PREVIEW \u2014 ${config.width}\u00d7${config.height} \u2022 ${layout.coreCount} POSTERS \u2022 ${layout.rows}\u00d7${layout.maxCols}${edgeFillNote}`;
  wrap.appendChild(label);

  const frame = document.createElement('div');
  frame.className = 'preview-frame';
  frame.style.width = `${displayW}px`;
  frame.style.height = `${displayH}px`;
  frame.style.position = 'relative';
  frame.style.overflow = 'hidden';

  // Edge fill first (behind core grid) — core tiles paint over the overlap
  if (layout.stripW > 0) {
    const edgeCol = layout.edgeCol;
    const edgeCount = layout.rows;

    // Left strip: column at x=0, naturally clipped by core grid overlapping it
    for (let row = 0; row < edgeCount; row++) {
      const idx = row * layout.maxCols + edgeCol;
      if (idx >= tiles.length) break;
      const tile = tiles[idx];

      const el = document.createElement('div');
      el.style.position = 'absolute';
      el.style.left = '0px';
      el.style.top = `${row * sPosterH}px`;
      el.style.width = `${sPosterW}px`;
      el.style.height = `${sPosterH}px`;
      el.style.overflow = 'hidden';

      if (tile.poster) {
        const img = document.createElement('img');
        img.src = sizedPosterUrl(tile.poster, posterFetchH);
        // This poster's source art may not support the requested resolution — fall
        // back to the default crop rather than showing a broken image.
        img.onerror = () => {
          img.onerror = null;
          img.src = tile.poster!;
        };
        img.alt = tile.title;
        img.loading = 'lazy';
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'fill';
        el.appendChild(img);
      } else if (tile.title) {
        el.style.backgroundColor = '#ffffff';
        const span = document.createElement('span');
        span.style.color = '#a3a09a';
        span.style.fontSize = '0.7rem';
        span.textContent = tile.title.toUpperCase();
        el.appendChild(span);
      }

      frame.appendChild(el);
    }

    // Right strip: column at x=(width-posterW), naturally clipped by core grid
    for (let row = 0; row < edgeCount; row++) {
      const idx = row * layout.maxCols + edgeCol;
      if (idx >= tiles.length) break;
      const tile = tiles[idx];

      const el = document.createElement('div');
      el.style.position = 'absolute';
      el.style.left = `${displayW - sPosterW}px`;
      el.style.top = `${row * sPosterH}px`;
      el.style.width = `${sPosterW}px`;
      el.style.height = `${sPosterH}px`;
      el.style.overflow = 'hidden';

      if (tile.poster) {
        const img = document.createElement('img');
        img.src = sizedPosterUrl(tile.poster, posterFetchH);
        // This poster's source art may not support the requested resolution — fall
        // back to the default crop rather than showing a broken image.
        img.onerror = () => {
          img.onerror = null;
          img.src = tile.poster!;
        };
        img.alt = tile.title;
        img.loading = 'lazy';
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'fill';
        el.appendChild(img);
      } else if (tile.title) {
        el.style.backgroundColor = '#ffffff';
        const span = document.createElement('span');
        span.style.color = '#a3a09a';
        span.style.fontSize = '0.7rem';
        span.textContent = tile.title.toUpperCase();
        el.appendChild(span);
      }

      frame.appendChild(el);
    }
  }

  // Core grid: absolutely positioned tiles (painted on top, clips edge strips)
  for (let row = 0; row < layout.rows; row++) {
    for (let col = 0; col < layout.maxCols; col++) {
      const idx = row * layout.maxCols + col;
      if (idx >= tiles.length) break;
      const tile = tiles[idx];

      const el = document.createElement('div');
      el.style.position = 'absolute';
      el.style.left = `${sCoreOffsetX + col * sPosterW}px`;
      el.style.top = `${row * sPosterH}px`;
      el.style.width = `${sPosterW}px`;
      el.style.height = `${sPosterH}px`;
      el.style.overflow = 'hidden';

      if (tile.poster) {
        const img = document.createElement('img');
        img.src = sizedPosterUrl(tile.poster, posterFetchH);
        // This poster's source art may not support the requested resolution — fall
        // back to the default crop rather than showing a broken image.
        img.onerror = () => {
          img.onerror = null;
          img.src = tile.poster!;
        };
        img.alt = tile.title;
        img.loading = 'lazy';
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'fill';
        el.appendChild(img);
      } else if (tile.title) {
        el.style.backgroundColor = '#ffffff';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'center';
        const span = document.createElement('span');
        span.style.color = '#a3a09a';
        span.style.fontSize = '0.7rem';
        span.style.fontWeight = '500';
        span.style.textAlign = 'center';
        span.style.padding = '4px';
        span.style.wordBreak = 'break-word';
        span.textContent = tile.title.toUpperCase();
        el.appendChild(span);
      }

      frame.appendChild(el);
    }
  }

  wrap.appendChild(frame);
  container.appendChild(wrap);
}

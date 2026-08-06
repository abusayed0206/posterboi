/**
 * Live scaled poster preview.
 * Edge-to-edge poster collage — zero gaps, zero padding, zero header/footer.
 */

import { computeFillLayout } from './posterLayout';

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

  // Build exactly config.count tiles: real entries first, then empty placeholders
  const tiles: { poster: string | null; title: string }[] = [];
  for (let i = 0; i < config.count; i++) {
    const entry = entries[i];
    if (entry) {
      tiles.push({ poster: entry.poster, title: entry.title });
    } else {
      tiles.push({ poster: null, title: '' });
    }
  }

  // Scale to fit both container width AND viewport height
  const containerWidth = container.clientWidth || 900;
  const maxHeight = Math.max(window.innerHeight * 0.75, 300);
  const scale = Math.min(containerWidth / config.width, maxHeight / config.height);
  const displayW = Math.min(Math.round(config.width * scale), 900);
  const displayH = Math.round(config.height * scale);

  const { cols, rows } = computeFillLayout(config.width, config.height, config.count);

  // Build DOM
  const wrap = document.createElement('div');
  wrap.className = 'preview-wrap';

  const label = document.createElement('div');
  label.className = 'preview-label';
  label.textContent = `PREVIEW \u2014 ${config.width}\u00d7${config.height} \u2022 ${config.count} POSTERS \u2022 ${cols}\u00d7${rows}`;
  wrap.appendChild(label);

  const frame = document.createElement('div');
  frame.className = 'preview-frame';
  frame.style.width = `${displayW}px`;
  frame.style.height = `${displayH}px`;

  // Grid — edge-to-edge, no gap, no padding
  const grid = document.createElement('div');
  grid.className = 'preview-grid';
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;

  for (const tile of tiles) {
    const el = document.createElement('div');
    el.className = 'preview-tile';
    if (tile.poster) {
      const img = document.createElement('img');
      img.src = tile.poster;
      img.alt = tile.title;
      img.loading = 'lazy';
      el.appendChild(img);
    } else if (tile.title) {
      el.classList.add('preview-tile--placeholder');
      const span = document.createElement('span');
      span.className = 'preview-tile-title';
      span.textContent = tile.title.toUpperCase();
      el.appendChild(span);
    }
    grid.appendChild(el);
  }

  frame.appendChild(grid);
  wrap.appendChild(frame);
  container.appendChild(wrap);
}

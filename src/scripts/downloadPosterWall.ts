/**
 * Configurable poster-wall canvas compositor.
 * Natural-size edge-fill: posters at true aspect ratio, edge strips with duplicates.
 * Fetches poster images through wsrv.nl (CORS-safe, long-cached, not our own Worker),
 * composites them on a canvas, and triggers a PNG download.
 */

import { computeEdgeFillLayout, rowsForCount, wsrvPosterUrl } from './posterLayout';

interface DownloadEntry {
  title: string;
  poster: string | null;
}

export interface DownloadConfig {
  width: number;
  height: number;
  count: number;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

async function loadImage(url: string, targetW: number, targetH: number): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = wsrvPosterUrl(url, targetW, targetH);
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function drawPlaceholder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, title: string, fontScale: number) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#a3a09a';
  const fs = clamp(Math.round(10 * fontScale), 7, 18);
  ctx.font = `500 ${fs}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapText(ctx, title.toUpperCase(), w - 10);
  const lineH = fs * 1.4;
  const startY = y + h / 2 - (lines.length * lineH) / 2 + lineH / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, x + w / 2, startY + i * lineH);
  });
}

export async function downloadPosterWall(
  entries: DownloadEntry[],
  username: string,
  config: DownloadConfig,
): Promise<void> {
  const { width: cw, height: ch, count } = config;

  if (count === 0) {
    alert('No posters to download.');
    return;
  }

  // Resolve rows for this count
  const rows = rowsForCount(cw, ch, count);
  if (rows === null) {
    alert('Invalid count for this size.');
    return;
  }

  const layout = computeEdgeFillLayout(cw, ch, rows);
  const { posterH, posterW, maxCols, coreOffsetX, stripW, edgeCol } = layout;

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

  // Create canvas
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    alert('Could not create download canvas.');
    return;
  }

  // Load images (only entries that have posters)
  const entriesWithPosters = tiles
    .map((t, i) => ({ tile: t, idx: i }))
    .filter((e) => e.tile.poster);
  const imageMap = new Map<number, HTMLImageElement>();
  const loadPromises = entriesWithPosters.map(async (e) => {
    const img = await loadImage(e.tile.poster!, posterW, posterH);
    if (img) imageMap.set(e.idx, img);
  });
  await Promise.all(loadPromises);

  // Draw core grid — natural size, no crop, no stretch
  for (let row = 0; row < layout.rows; row++) {
    for (let col = 0; col < maxCols; col++) {
      const idx = row * maxCols + col;
      if (idx >= tiles.length) break;
      const x = coreOffsetX + col * posterW;
      const y = row * posterH;
      const img = imageMap.get(idx);

      if (img) {
        ctx.drawImage(img, x, y, posterW, posterH);
      } else {
        drawPlaceholder(ctx, x, y, posterW, posterH, tiles[idx].title || '', cw / 1920);
      }
    }
  }

  // Edge fill: duplicate the middle column on both sides (clipped to strip)
  if (stripW > 0) {
    // Left strip
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, stripW, ch);
    ctx.clip();
    for (let row = 0; row < layout.rows; row++) {
      const idx = row * maxCols + edgeCol;
      if (idx >= tiles.length) break;
      const x = 0; // flush against canvas edge
      const y = row * posterH;
      const img = imageMap.get(idx);

      if (img) {
        ctx.drawImage(img, x, y, posterW, posterH);
      } else {
        drawPlaceholder(ctx, x, y, posterW, posterH, tiles[idx].title || '', cw / 1920);
      }
    }
    ctx.restore();

    // Right strip
    ctx.save();
    ctx.beginPath();
    ctx.rect(cw - stripW, 0, stripW, ch);
    ctx.clip();
    for (let row = 0; row < layout.rows; row++) {
      const idx = row * maxCols + edgeCol;
      if (idx >= tiles.length) break;
      const x = cw - posterW; // flush against canvas edge
      const y = row * posterH;
      const img = imageMap.get(idx);

      if (img) {
        ctx.drawImage(img, x, y, posterW, posterH);
      } else {
        drawPlaceholder(ctx, x, y, posterW, posterH, tiles[idx].title || '', cw / 1920);
      }
    }
    ctx.restore();
  }

  // Subtle branding watermark — bottom-right, small, semi-transparent
  const scale = cw / 1920;
  const brandFs = clamp(Math.round(14 * scale), 8, 22);
  ctx.save();
  ctx.font = `700 ${brandFs}px "Space Grotesk", sans-serif`;
  ctx.fillStyle = '#00a862';
  ctx.globalAlpha = 0.55;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('posterboi', cw - Math.round(12 * scale), ch - Math.round(8 * scale));
  ctx.restore();

  // Export
  canvas.toBlob((blob) => {
    if (!blob) {
      alert('Failed to generate image.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `posterboi-${username}-${cw}x${ch}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

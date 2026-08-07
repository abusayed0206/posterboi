// scripts/generate-pwa-screenshots.mjs
// Generates branded PWA screenshots into public/screenshots/:
//   - screenshot-wide.png   1280x800   (form_factor: 'wide')
//   - screenshot-narrow.png 750x1334   (form_factor: 'narrow')
// Runs automatically via `npm run prebuild` (before `astro build`).
//
// Light brand palette: bg #faf9f6, surface #ffffff, border #e8e6e1,
// text #1a1a1a, muted #7a7770, dim #a3a09a, accent #00a862, accent-dim #008f53.
// Fonts: Space Grotesk (wordmark) + JetBrains Mono (hint). Falls back to
// generic fonts when not installed — acceptable for generated previews.

import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = join(ROOT, 'public');
const SCREENSHOTS_DIR = join(PUBLIC_DIR, 'screenshots');

mkdirSync(SCREENSHOTS_DIR, { recursive: true });

// Poster palette: a mix of accent + muted tones for a clean, on-brand grid.
const POSTER_COLORS = ['#00a862', '#008f53', '#7a7770', '#a3a09a', '#e8e6e1', '#1a1a1a'];

// Deterministic pseudo-random so the grid looks the same every build.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// Build an SVG poster grid. `cols`/`rows` define the grid; each cell is a
// rounded rectangle with a small "title" bar to read as a poster.
function buildGrid(x, y, w, h, cols, rows, gap, seed) {
  const rand = seeded(seed);
  const cellW = (w - gap * (cols - 1)) / cols;
  const cellH = (h - gap * (rows - 1)) / rows;
  const posterH = cellH * 0.82;
  const captionH = cellH - posterH;
  let rects = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = x + c * (cellW + gap);
      const py = y + r * (cellH + gap);
      const color = POSTER_COLORS[Math.floor(rand() * POSTER_COLORS.length)];
      const isDark = color === '#1a1a1a' || color === '#008f53';
      const barColor = isDark ? '#faf9f6' : '#1a1a1a';
      rects += `
      <rect x="${px}" y="${py}" width="${cellW}" height="${posterH}" rx="6" fill="${color}"/>
      <rect x="${px + cellW * 0.12}" y="${py + posterH * 0.12}" width="${cellW * 0.76}" height="${posterH * 0.2}" rx="2" fill="${barColor}" opacity="0.85"/>
      <rect x="${px}" y="${py + posterH + 6}" width="${cellW}" height="${captionH}" rx="3" fill="#ffffff" stroke="#e8e6e1" stroke-width="1"/>`;
    }
  }
  return rects;
}

// Wide screenshot: 1280x800. Wordmark top-left, poster grid center, hint bottom.
const WIDE_W = 1280;
const WIDE_H = 800;
const WIDE_SVG = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE_W}" height="${WIDE_H}" font-family="'Space Grotesk', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif">
  <rect width="${WIDE_W}" height="${WIDE_H}" fill="#faf9f6"/>
  <text x="64" y="96" font-size="44" font-weight="700" fill="#1a1a1a" letter-spacing="-1">posterboi</text>
  <text x="64" y="130" font-size="18" fill="#7a7770" letter-spacing="2">TYPE A LETTERBOXD USERNAME. GET THEIR POSTER WALL.</text>
  ${buildGrid(64, 170, WIDE_W - 128, WIDE_H - 170 - 96, 8, 3, 20, 7)}
  <rect x="64" y="${WIDE_H - 64}" width="220" height="44" rx="22" fill="#00a862"/>
  <text x="174" y="${WIDE_H - 36}" text-anchor="middle" font-size="18" font-weight="600" fill="#ffffff" font-family="'JetBrains Mono', 'Courier New', monospace">INSTALL POSTERBOI</text>
</svg>
`);

// Narrow screenshot: 750x1334.
const NARROW_W = 750;
const NARROW_H = 1334;
const NARROW_SVG = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${NARROW_W}" height="${NARROW_H}" font-family="'Space Grotesk', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif">
  <rect width="${NARROW_W}" height="${NARROW_H}" fill="#faf9f6"/>
  <text x="48" y="96" font-size="44" font-weight="700" fill="#1a1a1a" letter-spacing="-1">posterboi</text>
  <text x="48" y="130" font-size="18" fill="#7a7770" letter-spacing="2">TYPE A LETTERBOXD USERNAME. GET THEIR POSTER WALL.</text>
  ${buildGrid(48, 170, NARROW_W - 96, NARROW_H - 170 - 120, 3, 8, 24, 11)}
  <rect x="48" y="${NARROW_H - 88}" width="654" height="56" rx="28" fill="#00a862"/>
  <text x="${NARROW_W / 2}" y="${NARROW_H - 48}" text-anchor="middle" font-size="20" font-weight="600" fill="#ffffff" font-family="'JetBrains Mono', 'Courier New', monospace">INSTALL POSTERBOI</text>
</svg>
`);

await sharp({ create: { width: WIDE_W, height: WIDE_H, channels: 4, background: '#faf9f6' } })
  .composite([{ input: WIDE_SVG, left: 0, top: 0 }])
  .png()
  .toFile(join(SCREENSHOTS_DIR, 'screenshot-wide.png'));

await sharp({ create: { width: NARROW_W, height: NARROW_H, channels: 4, background: '#faf9f6' } })
  .composite([{ input: NARROW_SVG, left: 0, top: 0 }])
  .png()
  .toFile(join(SCREENSHOTS_DIR, 'screenshot-narrow.png'));

console.log('PWA screenshots generated in public/screenshots/:');
console.log('  screenshot-wide.png (1280x800, wide)');
console.log('  screenshot-narrow.png (750x1334, narrow)');
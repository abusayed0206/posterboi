// scripts/generate-og.mjs
// Builds public/og-image.png (1200x630), public/apple-touch-icon.png (180x180),
// and public/robots.txt from public/icon.png.
// Runs automatically via `npm run prebuild` (before `astro build`).
//
// The site origin resolves from the same env var Astro uses:
//   process.env.SITE_URL || 'https://posterboi.sayed.app'
// so the real domain is activated purely by setting SITE_URL at deploy.

import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = join(ROOT, 'public');
const ICON_PATH = join(PUBLIC_DIR, 'icon.png');

const SITE = (process.env.SITE_URL || 'https://posterboi.sayed.app').replace(/\/+$/, '');

const W = 1200;
const H = 630;

// 1px inset border — clean frame, no gradients.
const borderSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="none" stroke="#e8e6e1" stroke-width="1"/>
</svg>
`);

// Text overlay via libvips' SVG renderer. Fonts fall back to a generic sans
// when Space Grotesk isn't installed — acceptable for generated previews.
const textSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="'Space Grotesk', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif">
  <text x="${W / 2}" y="380" text-anchor="middle" font-size="96" font-weight="700" fill="#00a862" letter-spacing="-2">posterboi</text>
  <text x="${W / 2}" y="452" text-anchor="middle" font-size="19" fill="#7a7770" letter-spacing="3">TYPE A LETTERBOXD USERNAME. GET THEIR POSTER WALL.</text>
</svg>
`);

// Icon, treated as a square mark: ~220px, centered horizontally, upper-middle.
const iconBuffer = await sharp(ICON_PATH).resize(220, 220).png().toBuffer();

await sharp({ create: { width: W, height: H, channels: 4, background: '#faf9f6' } })
  .composite([
    { input: borderSvg, left: 0, top: 0 },
    { input: iconBuffer, left: Math.round((W - 220) / 2), top: 76 },
    { input: textSvg, left: 0, top: 0 },
  ])
  .png()
  .toFile(join(PUBLIC_DIR, 'og-image.png'));

// Apple touch icon — just the icon, no background.
await sharp(ICON_PATH).resize(180, 180).png().toFile(join(PUBLIC_DIR, 'apple-touch-icon.png'));

// robots.txt — same env-var origin as astro.config.mjs so it always matches.
writeFileSync(
  join(PUBLIC_DIR, 'robots.txt'),
  ['User-agent: *', 'Allow: /', '', `Sitemap: ${SITE}/sitemap-index.xml`, ''].join('\n'),
);

console.log('posterboi assets generated:');
console.log('  public/og-image.png (1200x630)');
console.log('  public/apple-touch-icon.png (180x180)');
console.log(`  public/robots.txt (Sitemap: ${SITE}/sitemap-index.xml)`);

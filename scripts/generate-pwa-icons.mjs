// scripts/generate-pwa-icons.mjs
// Generates PWA icons from public/icon.png into public/icons/:
//   - icon-192.png      (192x192, plain resize)
//   - icon-512.png      (512x512, plain resize)
//   - maskable-512.png  (512x512, #faf9f6 background with ~10% safe-zone padding)
// Run: node scripts/generate-pwa-icons.mjs

import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = join(ROOT, 'public');
const ICONS_DIR = join(PUBLIC_DIR, 'icons');
const ICON_PATH = join(PUBLIC_DIR, 'icon.png');

mkdirSync(ICONS_DIR, { recursive: true });

// Plain icons: straight resize of the brand icon.
await sharp(ICON_PATH).resize(192, 192).png().toFile(join(ICONS_DIR, 'icon-192.png'));
await sharp(ICON_PATH).resize(512, 512).png().toFile(join(ICONS_DIR, 'icon-512.png'));

// Maskable icon: 512x512 with a solid #faf9f6 background and ~10% safe-zone
// padding so the maskable purpose doesn't clip the square brand mark.
const SIZE = 512;
const PAD = Math.round(SIZE * 0.1); // 51px padding on each side
const ICON_SIZE = SIZE - PAD * 2; // 410px icon
const iconBuffer = await sharp(ICON_PATH).resize(ICON_SIZE, ICON_SIZE).png().toBuffer();
await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: '#faf9f6' } })
  .composite([{ input: iconBuffer, left: PAD, top: PAD }])
  .png()
  .toFile(join(ICONS_DIR, 'maskable-512.png'));

console.log('PWA icons generated in public/icons/:');
console.log('  icon-192.png (192x192)');
console.log('  icon-512.png (512x512)');
console.log('  maskable-512.png (512x512, maskable)');
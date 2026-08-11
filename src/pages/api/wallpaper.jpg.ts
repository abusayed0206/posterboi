import { PhotonImage, resize, watermark, crop, SamplingFilter } from '@cf-wasm/photon/workerd';
import { fetchDiary } from '../../lib/letterboxd';
import { computeEdgeFillLayout, rowsForCount, sizedPosterUrl } from '../../scripts/posterLayout';

export const prerender = false;

const CACHE_MAX_AGE = 86400; // 24h
const CACHE_PREFIX = 'https://letterboxd-diary.api/wallpaper.jpg';
const DEFAULT_W = 1920;
const DEFAULT_H = 1080;
// ponytail: flat CPU/memory ceiling for a Worker request — a wall this size already
// covers every realistic desktop/multi-monitor case; raise (or make it plan-aware) if
// a real deployment needs bigger walls than its CPU-time budget can decode+composite.
const MAX_DIMENSION = 4096;
const MAX_TILES = 60;
const JPEG_QUALITY = 90;

function errorResponse(message: string, status: number): Response {
  return new Response(message, { status, headers: { 'Content-Type': 'text/plain' } });
}

function clampInt(value: string | null, fallback: number, min: number, max: number): number {
  const n = parseInt(value ?? '', 10);
  return Math.min(max, Math.max(min, Number.isFinite(n) && n > 0 ? n : fallback));
}

function getCache(): Cache | null {
  return typeof caches !== 'undefined' ? caches.default : null;
}

async function fetchPosterPhoton(posterUrl: string, targetH: number): Promise<PhotonImage | null> {
  try {
    const res = await fetch(sizedPosterUrl(posterUrl, targetH));
    if (!res.ok) return null;
    return PhotonImage.new_from_byteslice(new Uint8Array(await res.arrayBuffer()));
  } catch {
    return null;
  }
}

export async function GET({ url }: { url: URL }): Promise<Response> {
  const username = url.searchParams.get('username');
  if (!username) {
    return errorResponse('Missing username', 400);
  }

  const cw = clampInt(url.searchParams.get('w'), DEFAULT_W, 64, MAX_DIMENSION);
  const ch = clampInt(url.searchParams.get('h'), DEFAULT_H, 64, MAX_DIMENSION);
  const requestedCount = parseInt(url.searchParams.get('count') ?? '', 10);

  const cacheKey = `${CACHE_PREFIX}?username=${username}&w=${cw}&h=${ch}&count=${Number.isFinite(requestedCount) ? requestedCount : ''}`;
  const cache = getCache();
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const { entries, error } = await fetchDiary(username);
  if (error) {
    return errorResponse(error, error.startsWith('404.') ? 404 : 500);
  }
  if (entries.length === 0) {
    return errorResponse('No diary entries found', 404);
  }

  const availableCount = Number.isFinite(requestedCount) && requestedCount > 0
    ? Math.min(requestedCount, entries.length)
    : entries.length;
  const targetCount = Math.min(availableCount, MAX_TILES);

  const rows = rowsForCount(cw, ch, targetCount);
  if (rows === null) {
    return errorResponse('Invalid size', 400);
  }
  const layout = computeEdgeFillLayout(cw, ch, rows);
  const posterW = Math.round(layout.posterW);
  const posterH = Math.round(layout.posterH);

  const posters: (string | null)[] = [];
  for (let i = 0; i < layout.coreCount; i++) {
    posters.push(entries[i]?.poster ?? null);
  }

  const canvas = new PhotonImage(new Uint8Array(cw * ch * 4).fill(255), cw, ch);
  const stripW = Math.round(layout.stripW);
  // Row -> the edge column's resized poster, kept alive for edge-fill reuse below
  // instead of re-fetching+re-decoding the same poster a second time.
  const edgeColImages = new Map<number, PhotonImage>();

  // Core grid — natural size, no crop, no stretch.
  for (let row = 0; row < layout.rows; row++) {
    for (let col = 0; col < layout.maxCols; col++) {
      const idx = row * layout.maxCols + col;
      if (idx >= posters.length) break;
      const posterUrl = posters[idx];
      if (!posterUrl) continue;

      const src = await fetchPosterPhoton(posterUrl, posterH);
      if (!src) continue;
      const resized = resize(src, posterW, posterH, SamplingFilter.Lanczos3);
      src.free();

      const x = Math.round(layout.coreOffsetX + col * layout.posterW);
      const y = row * posterH;
      watermark(canvas, resized, BigInt(x), BigInt(y));

      if (stripW > 0 && col === layout.edgeCol) {
        edgeColImages.set(row, resized); // reused below, freed there
      } else {
        resized.free();
      }
    }
  }

  // Edge fill: duplicate the middle column on both sides, clipped to strip width.
  for (const [row, resized] of edgeColImages) {
    const y = row * posterH;

    const leftStrip = crop(resized, 0, 0, stripW, posterH);
    watermark(canvas, leftStrip, 0n, BigInt(y));
    leftStrip.free();

    const rightStrip = crop(resized, posterW - stripW, 0, posterW, posterH);
    watermark(canvas, rightStrip, BigInt(cw - stripW), BigInt(y));
    rightStrip.free();

    resized.free();
  }

  const jpegBytes = canvas.get_bytes_jpeg(JPEG_QUALITY);
  canvas.free();

  const response = new Response(new Blob([new Uint8Array(jpegBytes)]), {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': `public, max-age=${CACHE_MAX_AGE}`,
      'Content-Length': String(jpegBytes.byteLength),
    },
  });

  if (cache) {
    await cache.put(cacheKey, response.clone());
  }

  return response;
}

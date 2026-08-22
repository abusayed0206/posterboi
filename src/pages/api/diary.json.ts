import { fetchDiary, fetchDiaryFromTestData } from '../../lib/letterboxd';
import { sizedPosterUrl } from '../../scripts/posterLayout';

export const prerender = false;

const CACHE_MAX_AGE = 3600;
const CACHE_PREFIX = 'https://letterboxd-diary.api/diary.json';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function getCache(): Cache | null {
  return typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
}

export async function GET({ url }: { url: URL }): Promise<Response> {
  const username = url.searchParams.get('username');

  if (!username) {
    return jsonResponse({ error: 'Missing username' }, 400);
  }

  // Optional target poster height (px) — resizes every entry's poster URL to this
  // source resolution instead of the default "large" (345px) crop.
  const h = parseInt(url.searchParams.get('h') ?? '', 10);
  const targetH = Number.isFinite(h) && h > 0 ? h : null;

  const cacheKey = `${CACHE_PREFIX}?username=${username}${targetH ? `&h=${targetH}` : ''}`;
  const cache = getCache();

  try {
    // Cache hit — return stored response as-is.
    if (cache) {
      const cached = await cache.match(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const useTest = url.searchParams.has('test');
    const { entries: rawEntries, error } = useTest
      ? fetchDiaryFromTestData()
      : await fetchDiary(username);

    // Do not cache error responses.
    if (error) {
      return jsonResponse({ username, entries: rawEntries, error }, error.startsWith('404.') ? 404 : 500);
    }

    const entries = targetH
      ? rawEntries.map((e) => (e.poster ? { ...e, poster: sizedPosterUrl(e.poster, targetH) } : e))
      : rawEntries;

    const response = jsonResponse({ username, entries, error: null }, 200);
    response.headers.set('Cache-Control', `public, max-age=${CACHE_MAX_AGE}`);

    if (cache) {
      await cache.put(cacheKey, response.clone());
    }

    return response;
  } catch (err) {
    return jsonResponse(
      { username, entries: [], error: err instanceof Error ? err.message : 'Unknown error' },
      500,
    );
  }
}

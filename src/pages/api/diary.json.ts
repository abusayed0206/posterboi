import { fetchDiary, fetchDiaryFromTestData } from '../../lib/letterboxd';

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
  return typeof caches !== 'undefined' ? caches.default : null;
}

export async function GET({ url }: { url: URL }): Promise<Response> {
  const username = url.searchParams.get('username');

  if (!username) {
    return jsonResponse({ error: 'Missing username' }, 400);
  }

  const cacheKey = `${CACHE_PREFIX}?username=${username}`;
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
    const { entries, error } = useTest
      ? fetchDiaryFromTestData()
      : await fetchDiary(username);

    // Do not cache error responses.
    if (error) {
      const status = error.startsWith('404.') ? 404 : 500;
      return jsonResponse({ username, entries, error }, status);
    }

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

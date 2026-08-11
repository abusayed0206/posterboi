import { sizedPosterUrl } from '../../scripts/posterLayout';

export const prerender = false;

const ALLOWED_HOST_SUFFIX = 'ltrbxd.com';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function GET({ url }: { url: URL }): Promise<Response> {
  const target = url.searchParams.get('src') ?? url.searchParams.get('url');

  if (!target) {
    return jsonResponse({ error: 'Missing url' }, 400);
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(target);
  } catch {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  // Only allow HTTPS URLs on the Letterboxd image CDN itself (or a real subdomain of it) —
  // a bare endsWith() would also match a lookalike host like "evilltrbxd.com".
  const isAllowedHost =
    targetUrl.hostname === ALLOWED_HOST_SUFFIX || targetUrl.hostname.endsWith(`.${ALLOWED_HOST_SUFFIX}`);
  if (targetUrl.protocol !== 'https:' || !isAllowedHost) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  // Optional target height (px) — re-requests the poster at that source resolution
  // instead of whatever crop size was baked into the given URL.
  const h = parseInt(url.searchParams.get('h') ?? '', 10);
  const wantsResize = Number.isFinite(h) && h > 0;
  const fetchUrl = wantsResize ? sizedPosterUrl(targetUrl.toString(), h) : targetUrl.toString();

  try {
    let upstream = await fetch(fetchUrl);

    // The CDN's max servable resolution varies per poster (presumably tied to that
    // film's source art) — a size that's fine for one poster can 403 on another.
    // Fall back to the original (unresized) crop rather than losing the image.
    if (!upstream.ok && wantsResize) {
      upstream = await fetch(targetUrl.toString());
    }

    if (!upstream.ok) {
      return jsonResponse({ error: `Upstream error: ${upstream.status} ${upstream.statusText}` }, upstream.status);
    }

    const contentType = upstream.headers.get('content-type') ?? 'application/octet-stream';
    const body = await upstream.arrayBuffer();

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=86400',
        'Content-Length': String(body.byteLength),
      },
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      500,
    );
  }
}

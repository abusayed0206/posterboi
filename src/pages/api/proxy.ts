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

  // Only allow HTTPS URLs on the Letterboxd image CDN (or subdomains of it).
  if (targetUrl.protocol !== 'https:' || !targetUrl.hostname.endsWith(ALLOWED_HOST_SUFFIX)) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  try {
    const upstream = await fetch(targetUrl.toString());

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

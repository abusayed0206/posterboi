# posterboi API

Public HTTP API for posterboi's Letterboxd data and poster images. Used by the web app itself, and safe to call directly from other clients (e.g. a native app) since there's no auth/session — every response is derived from a public Letterboxd profile.

Base URL: `https://lb.sayed.app`

There are two endpoints, matching the two things a client needs: **all calls** (one request, a user's whole recent diary) and **single call** (one request, one poster image).

---

## `GET /api/diary.json` — all calls

Returns a user's recently-watched films (up to 200) from their public Letterboxd diary, in one request.

### Query parameters

| Param | Required | Description |
|---|---|---|
| `username` | yes | Letterboxd username (the part after `letterboxd.com/`) |
| `h` | no | Target poster source height in px, applied to every entry's `poster` URL. Omit to get the default (345px — the same crop the site has always used). See [Poster sizing](#poster-sizing-h) below. |
| `test` | no | If present (any value), returns bundled offline sample data instead of hitting Letterboxd — useful for local development without network access. |

### Response

```json
{
  "username": "example",
  "entries": [
    {
      "title": "Killers of the Flower Moon",
      "year": "2023",
      "poster": "https://a.ltrbxd.com/resized/film-poster/3/9/8/0/0/9/398009-killers-of-the-flower-moon-0-230-0-345-crop.jpg?v=49b577149d",
      "uri": "https://letterboxd.com/example/film/killers-of-the-flower-moon/",
      "watched": 1698019200000,
      "rating": { "text": "★★★½", "score": 3.5 }
    }
  ],
  "error": null
}
```

`poster` is a direct, publicly fetchable URL on Letterboxd's own image CDN (`a.ltrbxd.com`) — no auth needed to load it, from a browser `<img>` tag or any native HTTP client.

### Errors

| Status | When |
|---|---|
| `400` | Missing `username` |
| `404` | Letterboxd has no such username |
| `500` | Letterboxd fetch/parse failure |

Error responses are never cached; success responses are (see below).

### Caching

Responses are cached at the edge (Cloudflare Cache API) for **1 hour**, keyed by `username` + `h`. Repeated requests for the same user/size within that window don't re-hit Letterboxd.

---

## `GET /api/proxy` — single call

Fetches one poster image and re-serves it same-origin, optionally re-sized. Two reasons to use this instead of loading the `poster` URL from `/api/diary.json` directly:

1. **Browser `<canvas>` compositing** — a `<canvas>` painted with a cross-origin image (without CORS headers) is "tainted" and can't be exported via `toBlob`/`toDataURL`. This endpoint re-serves the image with `Access-Control-Allow-Origin: *`, so it's safe to draw into a canvas you intend to export (e.g. the poster-wall PNG download).
2. **Re-sizing an already-fetched URL** — pass `h` to get a different source resolution than whatever crop size is baked into the given `src`, without needing to hit `/api/diary.json` again.

A native app with its own HTTP client (no browser CORS restrictions) generally doesn't need this endpoint — it can load `poster` URLs from `/api/diary.json` directly.

### Query parameters

| Param | Required | Description |
|---|---|---|
| `src` | yes | A poster URL, as returned by `/api/diary.json`. Must be `https://` and on `ltrbxd.com` or a subdomain of it — anything else is rejected. |
| `h` | no | Target poster source height in px. If present, re-sizes `src` to this height before fetching (same rules as `/api/diary.json`'s `h`). If omitted, fetches `src` exactly as given. |

### Response

The image bytes (`image/jpeg`), with:
- `Access-Control-Allow-Origin: *`
- `Cache-Control: public, max-age=86400` (24h)

### Errors

| Status | When |
|---|---|
| `400` | Missing `src` |
| `403` | `src` isn't `https://` on an `ltrbxd.com` host |
| `>=400` | Whatever Letterboxd's CDN returned (passed through) |

---

## Poster sizing (`h`)

Letterboxd's poster CDN live-resizes on request rather than serving a fixed set of sizes, but it enforces rules that aren't documented anywhere by Letterboxd — confirmed here by direct testing against the CDN:

- The requested crop must keep the poster's native **2:3 ratio exactly** (`width = height × 2/3`) — not merely close. Even a half-pixel rounding mismatch is rejected, so `h` is always snapped to the nearest multiple of 3 before a width is derived (the only values for which an integer width satisfies the ratio exactly). That's also why both endpoints only take a single `h` — width is always derived, never taken as separate input.
- **The max resolution it'll serve isn't a fixed number — it varies per poster**, presumably tied to that film's actual source art. A size that works fine for one poster's high-res art can 403 for another that only has a low-res scan on file. There's no way to know a given poster's ceiling in advance.

Both endpoints floor any `h` you send at `345` (the previous fixed size, so nothing regresses below today's quality). There's no ceiling clamp, because there's no single correct ceiling to clamp to — instead:

- **`/api/proxy`** retries at the original (unresized) crop if the sized request fails, server-side, transparently. Callers always get *an* image back if the poster exists at all; they just don't control whether it arrives at the requested resolution.
- **`/api/diary.json`** can't retry per-poster server-side without N extra upstream requests per call, so it just returns the requested (possibly-too-large) URL as-is. A client using these URLs directly (e.g. a native app, or the web preview's `<img>` tags) should have an `onerror`/failure fallback to the default crop — see `posterPreview.ts`'s `img.onerror` handler for the pattern.

**Guidance for callers:** request `h` equal to the actual pixel height you're going to draw the poster at. For a poster-wall grid, that's the per-tile height in your target canvas — a 4K wallpaper with few rows needs a much bigger `h` per poster than a small social-media thumbnail grid. Requesting more than you'll draw just wastes bandwidth; requesting less than you'll draw upscales and looks soft.

---

## Example: building a wallpaper from scratch

```
GET /api/diary.json?username=example&h=800
```

Returns the diary with every poster pre-sized to 800px source height — appropriate for, say, a 4-row wallpaper grid where each poster tile is ~800px tall. A native client can composite these directly (no `/api/proxy` needed, since it isn't rendering into a browser canvas). A web client compositing into a `<canvas>` for PNG export would instead fetch each poster via:

```
GET /api/proxy?src=<poster URL from diary.json>&h=800
```

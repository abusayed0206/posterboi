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

Letterboxd's poster CDN does **not** live-resize to arbitrary dimensions, despite appearing to at first. It enforces rules that aren't documented anywhere by Letterboxd — confirmed here by direct testing against the CDN across 10+ posters (deliberately including worst cases: unreleased 2026 promo art, old TV specials, obscure titles):

- The requested crop must keep the poster's native **2:3 ratio exactly** — not merely close. Even a half-pixel rounding mismatch is rejected outright.
- Even at an exact ratio, **only a small fixed set of heights is honored**: `345, 450, 690, 750, 900, 1500, 1800, 3000`. Every one of these passed on every poster tested. Everything tried in between (`400, 500, 600, 800, 1000, 1200, 2000, 2400, 2700`, ...) failed on most or all of them — it isn't a resolution ceiling that varies smoothly per poster, it's a hard allowlist.

Both endpoints snap any `h` you send to the **smallest allowed height that's still ≥ your value** (so you always get at least what you asked for, never less) — e.g. `h=800` → `900`. Below `345` or above `3000` clamps to the nearest end. Because both endpoints only ever request an allowlisted size, requests should succeed essentially always — the docs below describe the safety net for the rare/unknown exception, not the common case.

- **`/api/proxy`** additionally retries at the original (unresized) crop if the (already-allowlisted) sized request still somehow fails, server-side, transparently.
- **`/api/diary.json`** returns the snapped URL as-is (no server-side retry, to avoid N extra upstream requests per call). A client using these URLs directly (e.g. a native app, or the web preview's `<img>` tags) should still have an `onerror`/failure fallback to the default crop as defense-in-depth — see `posterPreview.ts`'s `img.onerror` handler for the pattern — but it should rarely if ever fire now.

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

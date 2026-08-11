# posterboi API

Public HTTP API for posterboi's Letterboxd data and poster images. Used by the web app itself, and safe to call directly from other clients (e.g. a native app) since there's no auth/session — every response is derived from a public Letterboxd profile.

Base URL: `https://lb.sayed.app`

Three endpoints: **all calls** (one request, a user's whole recent diary as JSON), **single call** (one request, one poster image), and **combined wall** (one request, the entire poster wall pre-composited into one JPEG — the one most consumers building a wallpaper actually want).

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

Fetches one poster image and re-serves it same-origin, optionally re-sized. Kept for completeness and as a same-origin fallback, but **the web app itself no longer uses this for poster-wall generation** — see [Canvas compositing via wsrv.nl](#canvas-compositing-via-wsrvnl) below for why and what replaced it.

Reasons you might still want this endpoint:

1. **Browser `<canvas>` compositing without a third-party dependency** — a `<canvas>` painted with a cross-origin image (without CORS headers) is "tainted" and can't be exported via `toBlob`/`toDataURL`. This endpoint re-serves the image with `Access-Control-Allow-Origin: *`, so it's safe to draw into a canvas you intend to export — same guarantee wsrv.nl gives, but same-origin, at the cost of a Workers request per image.
2. **Re-sizing an already-fetched URL** — pass `h` to get a different source resolution than whatever crop size is baked into the given `src`, without needing to hit `/api/diary.json` again.

A native app with its own HTTP client (no browser CORS restrictions) doesn't need this endpoint at all — it can load `poster` URLs from `/api/diary.json` directly.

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

## `GET /api/wallpaper.jpg` — combined wall

Returns the **entire poster wall as one JPEG**, composited server-side at the exact size you ask for — this is the direct-image-URL endpoint for consumers that just want a ready-made wallpaper (a native app, a scheduled task, `<img src>` anywhere) with no client-side layout/canvas code required at all.

### Query parameters

| Param | Required | Description |
|---|---|---|
| `username` | yes | Letterboxd username |
| `w` | no | Output width in px. Default `1920`. Clamped to `[64, 4096]`. |
| `h` | no | Output height in px. Default `1080`. Clamped to `[64, 4096]`. |
| `count` | no | How many posters to include. Default: as many as fit / exist. Capped at `60` regardless (CPU/memory guard — see below). |

### Response

The composited JPEG (`image/jpeg`), `Cache-Control: public, max-age=86400` (24h), also stored in the Cloudflare Cache API keyed by `username`+`w`+`h`+`count` — a cache hit skips regeneration entirely.

### How it's built

Reuses the exact same layout math the client canvas uses (`computeEdgeFillLayout()` in `posterLayout.ts`) — posters keep their true aspect ratio, no cropping/stretching, edge strips filled by duplicating the middle column. Compositing itself uses [`@cf-wasm/photon`](https://www.npmjs.com/package/@cf-wasm/photon), a Rust/WASM image library that actually runs inside a Cloudflare Worker (unlike `sharp` or `node-canvas`, which need native bindings Workers can't load): a blank canvas is allocated, then each poster is fetched directly from Letterboxd (server-side, so no CORS/proxy concerns — the Worker isn't a browser), resized, and `watermark()`-ed onto the canvas at the computed grid position.

### Errors

| Status | When |
|---|---|
| `400` | Missing `username`, or an invalid size |
| `404` | Letterboxd has no such username, or they have no diary entries |
| `500` | Letterboxd fetch/parse failure |

### Performance note

Generation is **not fast** — compositing many full-resolution posters into a large canvas took ~3–4s locally for a small wall (8 posters, 1080p) and ~10s for a large one (12 posters, 4K), measured against the local dev server. The 24h cache is load-bearing: this endpoint is designed to be hit once per `username`+`w`+`h`+`count` combination per day, not on every page load. `MAX_TILES` (60) and `MAX_DIMENSION` (4096px) in `wallpaper.jpg.ts` exist specifically to keep worst-case generation time and memory (Workers caps around 128MB) bounded — raise them only with a reason to believe the new ceiling still fits comfortably inside your Workers plan's CPU-time limit.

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

## Canvas compositing via wsrv.nl

The poster-wall PNG download (`downloadPosterWall.ts`) draws N poster images into a `<canvas>` and exports it — every poster load for every download used to be a request to our own `/api/proxy` Worker. Since `sizedPosterUrl()` (above) already narrows every poster fetch down to a small, CDN-safe Letterboxd URL, there's nothing left for our own server to add except CORS headers — so that hop now goes straight to [wsrv.nl](https://wsrv.nl) (a public image proxy/resizer) instead:

```
https://wsrv.nl/?url=<safe-sized Letterboxd poster URL>&w=<tile width>&h=<tile height>&fit=cover&maxage=24d
```

- `url` — the poster URL after `sizedPosterUrl()` has snapped it to an allowlisted Letterboxd height (see above) — wsrv fetches from there, not from an arbitrary/unsized URL.
- `w`/`h` — the *exact* pixel size to draw the poster at, resized precisely by wsrv (Letterboxd itself can only serve its 8 allowlisted heights; wsrv does the final pixel-perfect resize on top of whichever one was fetched).
- `fit=cover` — CSS `object-fit: cover` semantics; harmless here since source and target are always the same 2:3 ratio, kept as a safety net against tiny floating-point layout mismatches.
- `maxage=24d` — sets `Cache-Control: public, max-age=2073600` on wsrv's response. Confirmed live: a repeat request for the same URL comes back `cf-cache-status: HIT` — served from Cloudflare's edge in front of wsrv, never reaching wsrv's origin or Letterboxd again within that window.
- Confirmed: wsrv sets `Access-Control-Allow-Origin: *`, so this is canvas-safe exactly like `/api/proxy` was, without costing a Workers request per poster per download.

`wsrvPosterUrl(posterUrl, w, h)` in `posterLayout.ts` builds this URL. The live on-page preview (`posterPreview.ts`) is unaffected by any of this — it was already loading posters directly from Letterboxd (no proxy, no Workers cost), since a plain `<img>` doesn't need CORS.

## Examples (live, tested against production)

**Easiest path — a ready-made wallpaper, no client-side work at all:**

```
GET https://lb.sayed.app/api/wallpaper.jpg?username=abusayed&w=1920&h=1080&count=24
```

Returns a single composited JPEG, exactly 1920×1080, edge-to-edge, no cropping/stretching. This is what most consumers want — a native app, a scheduled task, a `<link rel="prefetch">`, anywhere a direct image URL works.

**Build it yourself instead** (e.g. you want per-poster control, or your own compositing logic):

```
GET https://lb.sayed.app/api/diary.json?username=abusayed&h=800
```

Returns the diary with every poster pre-sized to 800px source height (snapped to 900, the nearest allowlisted height) — appropriate for, say, a 4-row wallpaper grid where each poster tile is ~800px tall. A native client can use these URLs directly (no proxy needed at all, since a native HTTP client isn't subject to browser CORS). A web client compositing into a `<canvas>` for PNG export instead uses `wsrvPosterUrl()` per poster, as described above.

All three example URLs above (and the one in the [`/api/proxy`](#get-apiproxy--single-call) section) were re-verified live against production immediately before this doc was last updated.

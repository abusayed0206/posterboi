# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**posterboi** — type a Letterboxd username, get their recently-watched films as a downloadable poster-wall PNG, sized to a chosen social-platform preset (or custom dimensions). Astro 7 SSR app deployed to Cloudflare Workers. Live at https://lb.sayed.app, also packaged as a Windows Store PWA (see `Posterboi/`, `MS-STORE-LISTING.md`).

## Commands

```sh
npm install                    # install deps
astro dev --background         # start dev server (localhost:4321) in background — do not use `npm run dev` blocking foreground
astro dev stop                 # stop the background dev server
astro dev status                # check background dev server status
astro dev logs                  # tail background dev server logs
npm run build                  # prebuild (OG image + PWA screenshots) + astro build -> ./dist/
npm run preview                # build + astro preview
npm run deploy                 # build + wrangler deploy (Cloudflare Workers)
npm run cf-typegen             # regenerate worker-configuration.d.ts from wrangler bindings
npx astro check                 # type-check the project (@astrojs/check + typescript are devDependencies for this)
```

There is no lint or test script configured in `package.json` — don't invent one. `astro check` requires a 5.x `typescript` — the auto-installer defaults to the 7.x native-preview compiler, which `astro check` can't use yet (errors with "does not expose the programmatic API").

`prebuild` (runs automatically before `build`) regenerates the OG image and PWA screenshots via `scripts/generate-og.mjs` / `scripts/generate-pwa-screenshots.mjs`. Favicons/icons are committed static assets, not generated on build — if the source logo (`public/icon.png`) changes, regenerate them with `node scripts/generate-favicons.mjs` (also see `scripts/generate-pwa-icons.mjs`).

## Architecture

**Request flow:** `src/pages/u/[username].astro` (SSR, `prerender = false`) calls `fetchDiary()` server-side to pull and render the initial diary list, then hands the same entry data to the browser via an inline `window.__PB_ENTRIES__` script tag for client-side poster-wall rendering/download. `src/pages/index.astro` is the username entry form.

**Letterboxd data (`src/lib/letterboxd.ts`):** No official API — fetches `https://letterboxd.com/{username}/rss/`, parses it with `cheerio` (`xmlMode: true`), and rewrites poster image URLs from Letterboxd's small RSS crop to the default `-0-230-0-345-crop`. `fetchDiaryFromTestData()` is an offline fallback reading `src/lib/test-diary.json` (a differently-shaped letterboxd-api dump), used by `/api/diary.json?test`.

**Public API (`src/pages/api/`) — see `API.md` for the full contract.** Three endpoints:
- `diary.json.ts` — batch, a user's whole diary in one call, edge-cached 1hr via `caches.default`, keyed by `username`+`h`.
- `proxy.ts` — single poster, CORS-safe re-serve + optional resize, 24hr `Cache-Control`. **No longer used internally** (see wsrv.nl note below) — kept as a same-origin fallback / for API consumers who don't want a third-party dependency. Its `ALLOWED_HOST_SUFFIX` check must stay an exact/subdomain match (`hostname === X || hostname.endsWith('.' + X)`), never a bare `endsWith()` — that would also match a lookalike host like `evilltrbxd.com`.
- `wallpaper.jpg.ts` — the entire poster wall, composited **server-side** into one JPEG at any requested size (e.g. `?w=1920&h=1080`), 24hr-cached. Uses `@cf-wasm/photon` (Rust/WASM image lib, Workers-compatible — no native bindings, unlike `sharp`/`node-canvas`) to build a blank canvas (`new PhotonImage(pixels, w, h)`) and `watermark()` each resized poster onto it at the coordinates from `computeEdgeFillLayout()` — same layout math the client canvas uses, reused directly since it's pure/side-effect-free. Edge-fill strips use `crop()` the same way the client uses `ctx.clip()`. Capped at `MAX_DIMENSION` (4096px) and `MAX_TILES` (60) as a CPU/memory guard — cold generation of a full 4K wall took ~10s locally, so the 24h cache is load-bearing, not optional.

**Poster sizing quirks (empirically confirmed against Letterboxd's CDN across 10+ posters, not documented anywhere by Letterboxd — see `API.md`'s "Poster sizing" section for the full writeup):** it isn't a live arbitrary resizer. It requires an *exact* 230:345 ratio, and even then only honors a small fixed set of heights: `345, 450, 690, 750, 900, 1500, 1800, 3000` — everything else (`600`, `800`, `1000`, `2000`, ...) 403s regardless of poster. `sizedPosterUrl()` in `posterLayout.ts` (`SAFE_POSTER_HEIGHTS`) snaps any requested height to the smallest allowed value ≥ it, so requests should succeed essentially always now. `/api/proxy` still retries at the original crop server-side as defense-in-depth for the rare/unknown exception; any new code requesting a specific poster size should go through `sizedPosterUrl()` rather than constructing crop URLs by hand.

**Poster layout engine (`src/scripts/`)** — pure client-side, no server involvement once entries are loaded:
- `posterLayout.ts` — the shared math, imported both client-side and server-side (`diary.json.ts`, `proxy.ts`, `wallpaper.jpg.ts`). Posters are laid out at their true aspect ratio (`POSTER_RATIO = 230/345`) in a grid sized to fit the target canvas dimensions; `getEdgeFillOptions()` enumerates valid (rows × cols) counts, `computeEdgeFillLayout()` computes exact pixel geometry for a chosen row count, and any leftover side strips (when the grid doesn't divide the canvas width evenly) are filled by repeating the grid's middle column rather than cropping or stretching posters. Also exports `sizedPosterUrl()` (see above) and `wsrvPosterUrl()` (see below).
- `posterSizes.ts` — the static table of platform size presets (`sizePresets`), grouped by platform (Facebook, Instagram, X, Bluesky, Mastodon, LinkedIn, Pinterest, YouTube, Discord); add new presets here.
- `sizeConfig.ts` — wires the preset/width/height/count controls in `SizeConfig.astro` together; exposes `__getSizeConfig()` on the root element and fires a `sizeconfigchange` CustomEvent that both the live preview and the download button listen for.
- `posterPreview.ts` — renders the same edge-fill layout as absolutely-positioned DOM elements for the live on-page preview, loading posters directly from Letterboxd (no proxy — a plain `<img>` doesn't need CORS).
- `downloadPosterWall.ts` — renders the same edge-fill layout to a `<canvas>` and exports a PNG via `canvas.toBlob`. Loads each poster via `wsrvPosterUrl()` (wsrv.nl — a public CORS-safe image proxy/resizer, `maxage=24d`) instead of our own `/api/proxy`, so a poster-wall download costs zero Workers requests for image fetching; wsrv also does the final pixel-exact resize on top of whichever CDN-safe Letterboxd crop `sizedPosterUrl()` picked.

Because the preview (DOM) and the download (canvas) are two independent renderers sharing only the `posterLayout.ts` math, a layout change generally needs to be applied in both places to stay visually consistent.

## Stack

- Astro 7, `output: 'server'`, `@astrojs/cloudflare` adapter (see `wrangler.jsonc` for the Workers binding config)
- `@vite-pwa/astro` for the installable PWA manifest/service worker (config lives inline in `astro.config.mjs`) — the service worker's `navigateFallback` is explicitly `null` since this is an SSR site, not an SPA
- `cheerio` for RSS/HTML parsing (server-side only)
- No client-side framework — poster layout/preview/download are vanilla TS driven by `<script>` tags in `.astro` files

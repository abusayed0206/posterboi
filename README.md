# posterboi

Type a Letterboxd username. Get their poster wall — edge to edge, ready to download and share.

[![Live](https://img.shields.io/badge/Live-lb.sayed.app-brightgreen)](https://lb.sayed.app)
[![Microsoft Store](https://img.shields.io/badge/Microsoft%20Store-9MTV7MQJWP37-blue)](https://apps.microsoft.com/detail/9MTV7MQJWP37)

---

## 📥 Get it

| Platform            | Link                                                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Web**             | [https://lb.sayed.app](https://lb.sayed.app)                                                                                                                                                          |
| **Microsoft Store** | <a href="https://apps.microsoft.com/detail/9MTV7MQJWP37" target="_blank"><img src="https://get.microsoft.com/images/en-us%20dark.svg" width="200" alt="Download posterboi from Microsoft Store"/></a> |

---

## What is posterboi?

posterboi turns any Letterboxd profile into a stunning, **edge-to-edge poster wall** you can download as a high-quality PNG — in the exact size your social platform needs.

It runs instantly in the browser with no account required, and is also installable as a native Windows app from the Microsoft Store. There's also a public [API](#-api) for pulling the same data — or a ready-made composited wallpaper JPEG — into anything else you're building (a desktop wallpaper changer, a script, another app).

## How it works

1. **Type a Letterboxd username** in the search box.
2. posterboi pulls their recently watched films from Letterboxd.
3. You get a **perfectly fitted poster wall** — edge-to-edge, nothing cropped, nothing stretched (smart edge-fill duplicates the middle column into any leftover side strips).
4. **Choose your format** from a gallery of social size presets, then **download as PNG**.

## Screenshots

| Poster                             | Poster wall                               |
| ---------------------------------- | ----------------------------------------- |
| ![Home](ss/firefox_guzr53FHRi.png) | ![Poster wall](ss/firefox_he3W6uwzg0.png) |

Server-rendered 1920×1080 wallpaper, straight from the API, no browser involved — [`/api/wallpaper.jpg?username=abusayed&w=1920&h=1080&count=24`](https://lb.sayed.app/api/wallpaper.jpg?username=abusayed&w=1920&h=1080&count=24):

![Wallpaper example](ss/wallpaper-1920x1080.jpg)

## Download sizes

| Platform    | Sizes                                          |
| ----------- | ---------------------------------------------- |
| Facebook    | Square, Portrait, Landscape/Link, Story, Cover |
| Instagram   | Square, Portrait, Landscape, Story/Reels       |
| X (Twitter) | Square, Landscape, Header                      |
| Bluesky     | Square, Portrait, Landscape, Banner            |
| Mastodon    | Landscape, Square, Portrait, Header            |
| LinkedIn    | Square, Landscape, Profile Banner              |
| Pinterest   | Pin                                            |
| YouTube     | Thumbnail, Banner                              |
| Discord     | Server Banner, Avatar                          |

## Features

- **Edge-to-edge poster walls** — no cropping, no stretching; smart edge-fill for any aspect ratio.
- **One-click PNG download** in the exact dimensions you need.
- **9 platforms, 30+ presets** — Facebook → Discord.
- **No account required** — just a Letterboxd username.
- **Light, minimal design** — clean and distraction-free.
- **Installable Windows app** — native feel via the Microsoft Store.
- **Public API** — pull the raw diary/poster data as JSON, or skip the client entirely and fetch a fully composited wallpaper JPEG at any size. See [API](#-api).

---

## 🔌 API

Three endpoints, no auth required — full contract, sizing rules, and caching behavior in [API.md](./API.md).

| Endpoint | Returns | Example |
| --- | --- | --- |
| `GET /api/diary.json` | JSON — a user's whole diary in one call | [`/api/diary.json?username=abusayed`](https://lb.sayed.app/api/diary.json?username=abusayed) |
| `GET /api/wallpaper.jpg` | **A ready-made wallpaper** — the whole poster wall composited server-side into one JPEG, any size | [`/api/wallpaper.jpg?username=abusayed&w=1920&h=1080&count=24`](https://lb.sayed.app/api/wallpaper.jpg?username=abusayed&w=1920&h=1080&count=24) |
| `GET /api/proxy` | A single poster image, CORS-safe, optionally re-sized | [`/api/proxy?src=<poster URL>&h=900`](https://lb.sayed.app/api/proxy?src=https%3A%2F%2Fa.ltrbxd.com%2Fresized%2Ffilm-poster%2F1%2F4%2F5%2F4%2F1%2F5%2F1%2F1454151-dhurandhar-the-revenge-0-230-0-345-crop.jpg%3Fv%3D567766a7ed&h=900) |

`/api/wallpaper.jpg` is the one to reach for if you want a direct, cacheable image URL — e.g. driving a desktop wallpaper changer, no client-side compositing needed. It's cached 24h; generation is real work (server-side image compositing), so treat it as "once a day per size," not "on every page load." Full sizing/caching/performance details in [API.md](./API.md).

---

## 🛠 Development

```sh
npm install        # install dependencies
npm run dev        # start dev server at localhost:4321
npm run build      # build production site to ./dist/
npm run deploy     # build + deploy to Cloudflare Workers
```

Key scripts:

- `prebuild` — regenerates OG image, PWA screenshots, and `robots.txt` (icons and favicons are committed as static assets).
- `node scripts/generate-favicons.mjs` — regenerate `favicon.ico`/`favicon.svg` from `public/icon.png` when the logo changes.

### Project structure

```
/
├── API.md                  # full public API contract, sizing rules, caching, perf notes
├── appstore-images/        # MS Store packaging assets (tiles, logos, icons)
├── public/                 # static assets (icon, favicons, og-image, PWA icons/screenshots)
├── scripts/                # asset generators
├── src/
│   ├── layouts/            # Layout.astro (SEO, PWA, WCO)
│   ├── lib/                # Letterboxd fetching + parsing
│   ├── pages/              # index + API routes (diary, proxy, wallpaper)
│   └── scripts/            # poster layout engine, preview, download
└── astro.config.mjs        # Astro + Cloudflare + PWA (manifest, workbox)
```

### Stack

- **Framework:** Astro 7 (SSR, server output)
- **Hosting:** Cloudflare Workers
- **PWA:** `@vite-pwa/astro` — installable, Windows Store–ready manifest
- **Poster wall:** custom layout engine with edge-fill, shared between the browser (`<canvas>` PNG download) and the server (`/api/wallpaper.jpg`)
- **Server-side compositing:** `@cf-wasm/photon` — Rust/WASM image library that runs natively in Cloudflare Workers (unlike `sharp`/`node-canvas`, which need native bindings Workers can't load)

---

## 📦 Microsoft Store

- **Store ID:** `9MTV7MQJWP37`
- **URL:** https://apps.microsoft.com/detail/9MTV7MQJWP37
- **Package:** `abusayed.dev.posterboi` · PFN `abusayed.dev.posterboi_a7ccwk4vg4vf2`

---

## 🔒 Privacy

posterboi does not collect, store, or share any personal data. It only fetches publicly available Letterboxd data for the username you enter. See the full [Privacy Policy](./PRIVACY.md).

---

## License

© abusayed.dev · [https://lb.sayed.app](https://lb.sayed.app)

// @ts-check
import { defineConfig } from 'astro/config';

import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import AstroPWA from '@vite-pwa/astro';

// https://astro.build/config
export default defineConfig({
  // lb.sayed.app must keep serving the site without a redirect: the Store app is tied to that address.
  site: process.env.SITE_URL || 'https://posterboi.sayed.app',
  output: 'server',
  adapter: cloudflare(),
  integrations: [
    sitemap(),
    AstroPWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        id: '/',
        name: 'posterboi',
        short_name: 'Posterboi',
        description: 'Type a Letterboxd username. Get their poster wall.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
        orientation: 'any',
        categories: ['entertainment', 'utilities'],
        prefer_related_applications: false,
        dir: 'ltr',
        related_applications: [
          { platform: 'windows', url: 'https://apps.microsoft.com/detail/9MTV7MQJWP37', id: '9MTV7MQJWP37' },
        ],
        background_color: '#faf9f6',
        theme_color: '#faf9f6',
        lang: 'en',
        iarc_rating_id: '82f26927-b746-8323-8cf0-3f646711115e',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        screenshots: [
          { src: '/screenshots/screenshot-wide.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide' },
          { src: '/screenshots/screenshot-narrow.png', sizes: '750x1334', type: 'image/png', form_factor: 'narrow' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        globIgnores: ['**/_worker.js/**/*', '**/_worker.js'],
        // SSR site: the SW must NOT intercept navigations. The plugin defaults
        // navigateFallback to "/" (SPA pattern); explicitly null disables it.
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: /^\/api\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'posterboi-api',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      includeAssets: ['icon.png', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'icons/*'],
    }),
  ],
});
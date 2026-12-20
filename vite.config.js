import { readFileSync } from 'node:fs';

import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults, defineConfig } from 'vitest/config';

import { APP_NAME } from './src/constants/app.js';
import { DEFAULT_LANGUAGE } from './src/constants/i18n.js';
import { OCR_DIR, ocrAssets } from './scripts/ocrAssets.js';
import { thirdPartyLicenses } from './scripts/thirdPartyLicenses.js';

/** GitHub Pages serves the app from https://<owner>.github.io/fueleuf/ */
const BASE_PATH = '/fueleuf/';

/** Theme colours of the default light theme (src/styles/tokens.css): primary and background. */
const THEME_COLOR = '#1d4ed8';
const BACKGROUND_COLOR = '#f6f7f9';

/** Install texts come from the default language's locale file, like every other UI text. */
const defaultCommon = JSON.parse(
  readFileSync(new URL(`./src/locales/${DEFAULT_LANGUAGE}/common.json`, import.meta.url), 'utf8'),
);

export default defineConfig({
  base: BASE_PATH,
  plugins: [
    react(),
    ocrAssets(),
    // Licence notices of every shipped library in <base>/third-party-licenses.txt (#81).
    thirdPartyLicenses(),
    VitePWA({
      // Never update silently: the app asks first, so nobody loses a half-filled form.
      registerType: 'prompt',
      // Icons (favicon, apple-touch, 192/512, maskable) are generated from public/favicon.svg on build (pwa-assets.config.js).
      pwaAssets: { config: true },
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
        description: defaultCommon.app.description,
        lang: DEFAULT_LANGUAGE,
        start_url: BASE_PATH,
        scope: BASE_PATH,
        display: 'standalone',
        // No orientation lock: WCAG 1.3.4 requires both (e.g. phones fixed on a mount).
        orientation: 'any',
        theme_color: THEME_COLOR,
        background_color: BACKGROUND_COLOR,
      },
      workbox: {
        // Push notifications (#55): shows them and opens the app on a tap (public/push-sw.js).
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        // The text reader (about 6 MB) is never precached: it is downloaded on the first photo read,
        // then kept by the browser (cache first), so phones that never read a photo never download it.
        // The map library is not precached either: it loads when a map opens, and a map needs the
        // internet for its pictures anyway (#56). The small MapView chunk is precached, so the map
        // dialog always opens and can say when the map did not load.
        globIgnores: [`${OCR_DIR}/**`, '**/leaflet*'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith(`${BASE_PATH}${OCR_DIR}/`),
            handler: 'CacheFirst',
            // Versioned addresses: the files never change, and older versions drop out of the cache.
            options: { cacheName: 'ocr', expiration: { maxEntries: 10, purgeOnQuotaError: true } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    // Integration tests need local Supabase: they run with `npm run test:integration`.
    // Screenshots run in Playwright, not Vitest: `npm run screenshots`.
    exclude: [...configDefaults.exclude, 'tests/integration/**', 'tests/screenshots/**'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    restoreMocks: true,
    // Made-up values so the Supabase client can be created; tests mock every call to it.
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    },
  },
});

import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults, defineConfig } from 'vitest/config';

/** GitHub Pages serves the app from https://<owner>.github.io/fueleuf/ */
const BASE_PATH = '/fueleuf/';

/** Theme colours of the default light theme (src/styles/tokens.css): primary and background. */
const THEME_COLOR = '#1d4ed8';
const BACKGROUND_COLOR = '#f6f7f9';

export default defineConfig({
  base: BASE_PATH,
  plugins: [
    react(),
    VitePWA({
      // Never update silently: the app asks first, so nobody loses a half-filled form.
      registerType: 'prompt',
      // Icons (favicon, apple-touch, 192/512, maskable) are generated from public/favicon.svg on build (pwa-assets.config.js).
      pwaAssets: { config: true },
      manifest: {
        name: 'FueLeuf',
        short_name: 'FueLeuf',
        description: 'Сімейний журнал витрат на авто',
        lang: 'uk-UA',
        start_url: BASE_PATH,
        scope: BASE_PATH,
        display: 'standalone',
        // No orientation lock: WCAG 1.3.4 requires both (e.g. phones fixed on a mount).
        orientation: 'any',
        theme_color: THEME_COLOR,
        background_color: BACKGROUND_COLOR,
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    // Integration tests need local Supabase: they run with `npm run test:integration`.
    exclude: [...configDefaults.exclude, 'tests/integration/**'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    restoreMocks: true,
    // Made-up values so the Supabase client can be created; tests mock every call to it.
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    },
  },
});

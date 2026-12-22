// Screenshots of the app's screens on the owner's two target phones, in every UI language (#83).
// `npm run screenshots` builds the app against a fake Supabase address, serves it locally and
// takes one full-page picture per scenario (tests/screenshots/scenarios.js) for every project
// below. No real backend is reached: tests/screenshots/support/fakeSupabase.js answers every call.
import { defineConfig, devices } from '@playwright/test';

import { SUPPORTED_LANGUAGES } from './src/constants/i18n.js';
import { FAKE_SUPABASE_URL, PREVIEW_PORT } from './tests/screenshots/support/constants.js';

/**
 * The target phones, as an installed app (Home Screen): the page fills the whole screen, so the
 * viewport is the screen size in CSS pixels. Sizes: https://yesviz.com/devices/
 */
const PHONES = [
  {
    // iPhone 17 Pro: 1206 x 2622 px at 3x. Every iPhone browser runs on WebKit (Safari's engine).
    id: 'iphone-17-pro',
    browserName: 'webkit',
    ...devices['iPhone 17 Pro'],
    viewport: { width: 402, height: 874 },
    screen: { width: 402, height: 874 },
  },
  {
    // Samsung Galaxy S26 Ultra: 1440 x 3120 px at 3.5x, Chrome. Chrome's reduced user agent
    // reports the model as "K" on every Android phone.
    id: 'galaxy-s26-ultra',
    browserName: 'chromium',
    userAgent:
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    viewport: { width: 412, height: 891 },
    screen: { width: 412, height: 891 },
    deviceScaleFactor: 3.5,
    isMobile: true,
    hasTouch: true,
  },
];

export default defineConfig({
  testDir: 'tests/screenshots',
  testMatch: '*.pw.js',
  outputDir: 'screenshots/test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // GitHub's machines do nothing else meanwhile (the default is half the processors).
  workers: process.env.CI ? '100%' : undefined,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PREVIEW_PORT}/fueleuf/`,
    timezoneId: 'Europe/Kyiv',
    // The service worker would answer requests itself, out of reach of the fake backend.
    serviceWorkers: 'block',
    trace: 'off',
  },
  projects: PHONES.flatMap(({ id, ...phone }) =>
    SUPPORTED_LANGUAGES.map((language) => ({
      name: `${id}-${language}`,
      use: {
        ...phone,
        locale: language,
        language,
        phone: id,
        // Local runs can use an installed Google Chrome (`SCREENSHOTS_CHROME_CHANNEL=chrome`) when
        // Playwright's own Chromium is not downloaded.
        ...(phone.browserName === 'chromium' &&
          process.env.SCREENSHOTS_CHROME_CHANNEL && {
            channel: process.env.SCREENSHOTS_CHROME_CHANNEL,
          }),
      },
    })),
  ),
  webServer: {
    // Its own output folder, so a normal `dist/` build is never replaced by the fake-backend one.
    command: `npx vite build --outDir dist-screenshots && npx vite preview --outDir dist-screenshots --port ${PREVIEW_PORT} --strictPort`,
    url: `http://localhost:${PREVIEW_PORT}/fueleuf/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      VITE_SUPABASE_URL: FAKE_SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'screenshots-publishable-key',
      // A made-up public push key, so Settings shows notifications as the real app does.
      VITE_VAPID_PUBLIC_KEY:
        'BAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0-P0A',
    },
  },
});

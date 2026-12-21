/**
 * The Supabase address the screenshot build talks to. It never resolves: every request to it is
 * answered by the fake backend inside the browser test (fakeSupabase.js).
 */
export const FAKE_SUPABASE_URL = 'http://supabase.screenshots.test';

/** Port of the local preview server that serves the screenshot build. */
export const PREVIEW_PORT = 4180;

/**
 * The fixed moment every screenshot is taken at, so dates and "how long ago" texts never change
 * between runs: 15 June 2026, 12:00 in Kyiv.
 */
export const FROZEN_NOW = '2026-06-15T09:00:00.000Z';

/** Where the pictures are written, as `<phone>-<language>-<scenario>.jpg`. */
export const SCREENSHOTS_DIR = 'screenshots/output';

/** Where the accessibility results are written, one JSON file per picture (#88). */
export const A11Y_DIR = 'screenshots/a11y';

/**
 * Where the screen reader view of each screen is written (#88): Playwright's aria snapshot, what a
 * screen reader announces. Galaxy (Chromium) only.
 */
export const ARIA_DIR = 'screenshots/aria';

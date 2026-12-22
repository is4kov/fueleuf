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

/**
 * A second take of the scenarios that look different from `main` (#92), to tell a real change from
 * a picture that came out differently: pictures only, in their own folder.
 */
export const IS_RETAKE = process.env.SCREENSHOTS_RETAKE === 'true';

/** Where the second take's pictures are written, named as in {@link SCREENSHOTS_DIR}. */
export const RETAKE_DIR = 'screenshots/retake';

/** What changed against `main` (#92), written by scripts/screenshot-changes.js. */
export const CHANGES_DIR = 'screenshots/changes';

/** Where the accessibility results are written, one JSON file per picture (#88). */
export const A11Y_DIR = 'screenshots/a11y';

/**
 * Where the screen reader view of each screen is written (#88): Playwright's aria snapshot, what a
 * screen reader announces. Galaxy (Chromium) only.
 */
export const ARIA_DIR = 'screenshots/aria';

import { mkdir, writeFile } from 'node:fs/promises';

import { expect, test as base } from '@playwright/test';

import { STORAGE_KEYS } from '../../../src/constants/storage.js';
import { FROZEN_NOW, IS_RETAKE, RETAKE_DIR, SCREENSHOTS_DIR } from './constants.js';
import { FakeSupabase } from './fakeSupabase.js';
import { translatorFor } from './i18n.js';

/** Where this run writes its pictures. */
const PICTURES_DIR = IS_RETAKE ? RETAKE_DIR : SCREENSHOTS_DIR;

/**
 * The screenshot test: each Playwright project sets `phone` and `language` (playwright.config.js);
 * `fake` is a fresh fake backend per scenario, `tt` finds UI text by translation key in the
 * project's language.
 */
export const test = base.extend({
  phone: ['phone', { option: true }],
  language: ['uk-UA', { option: true }],
  fake: async ({}, provide) => {
    await provide(new FakeSupabase());
  },
  tt: async ({ language }, provide) => {
    await provide(translatorFor(language));
  },
});

export { expect };

/**
 * Opens a scenario: frozen clock, the project's language, the fake backend, then the route.
 * @param {object} context
 * @param {import('@playwright/test').Page} context.page - the page
 * @param {FakeSupabase} context.fake - the fake backend, already prepared by the scenario
 * @param {string} context.language - UI language
 * @param {string} route - app route, e.g. `/expenses`
 */
export async function openApp({ page, fake, language }, route) {
  trackRequests(page);
  await page.clock.setFixedTime(new Date(FROZEN_NOW));
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [STORAGE_KEYS.LANGUAGE, language],
  );
  await fake.install(page);
  await page.goto(`#${route}`);
  await settle(page);
}

/** Requests each page has in flight, for {@link settle}. */
const inFlight = new WeakMap();

/** Starts counting the page's requests. Call before the page opens. */
function trackRequests(page) {
  const requests = new Set();
  inFlight.set(page, requests);
  page.on('request', (request) => requests.add(request));
  page.on('requestfinished', (request) => requests.delete(request));
  page.on('requestfailed', (request) => requests.delete(request));
}

/** How long nothing may be in flight before the page counts as loaded, in milliseconds. */
const QUIET_MS = 150;
/** Longest wait for a page to become quiet or still; the test then fails and says so. */
const SETTLE_TIMEOUT_MS = 10_000;
/** Pause between two pictures compared with each other, in milliseconds. */
const STILL_MS = 100;

/**
 * Waits until the page is loaded: no request in flight for a moment (lazy pages, translations,
 * data, photos asked for after a tap), every picture on the page decoded and the fonts drawn.
 * Playwright's own `networkidle` is reached once per page load, so it says nothing after a tap.
 * @param {import('@playwright/test').Page} page - the page
 */
export async function settle(page) {
  const requests = inFlight.get(page);
  await page.waitForLoadState('networkidle');
  let quietSince = Date.now();
  await expect
    .poll(
      () => {
        if (requests.size > 0) quietSince = Date.now();
        return Date.now() - quietSince;
      },
      { message: 'the page keeps loading', timeout: SETTLE_TIMEOUT_MS, intervals: [25] },
    )
    .toBeGreaterThanOrEqual(QUIET_MS);
  await page.evaluate(async () => {
    await document.fonts.ready;
    // A picture that cannot load (a broken photo on purpose) is as ready as it gets. One below the
    // screen that loads lazily is not asked for yet, so it is not waited for.
    await Promise.all(
      [...document.images]
        .filter((image) => image.loading !== 'lazy' || image.complete)
        .map((image) => image.decode().catch(() => {})),
    );
    // Two frames: what the last answer changed is drawn, and resize handlers (the map) have run.
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

/** Most times the viewport grows after a page that gets taller as it is shown. */
const MAX_GROWTHS = 5;

/**
 * Runs `action` with the viewport as tall as the page, then puts the phone's size back. A
 * full-page picture keeps fixed bars (the bottom tabs) where the phone screen ends, in the middle
 * of a long page; checks would see them covering what lies under them. A tall viewport puts them
 * at the bottom, where they are when the page is scrolled to the end.
 * @template T
 * @param {import('@playwright/test').Page} page - the page
 * @param {() => Promise<T>} action - what to do at full height
 * @returns {Promise<T>} what `action` returns
 */
export async function atFullHeight(page, action) {
  await settle(page);
  const viewport = page.viewportSize();
  try {
    // Growing the screen can make the page taller again (photos below the fold load, a list opens):
    // repeat until the page fits.
    let { height } = viewport;
    for (let round = 0; round < MAX_GROWTHS; round += 1) {
      const needed = await page.evaluate(() => document.documentElement.scrollHeight);
      if (needed <= height) break;
      height = needed;
      await page.setViewportSize({ width: viewport.width, height });
      await settle(page);
    }
    return await action();
  } finally {
    await page.setViewportSize(viewport);
  }
}

/**
 * Takes the full-page picture `<phone>-<language>-<name>.jpg` once the page is still, so the same
 * code always gives the same picture (#92): the pointer is moved off what was tapped last (a button
 * would keep its hover colour), and the picture is taken again until two in a row are the same.
 * @param {import('@playwright/test').Page} page - the page
 * @param {{ phone: string, language: string, name: string }} names - parts of the file name
 */
export async function capture(page, { phone, language, name }) {
  await mkdir(PICTURES_DIR, { recursive: true });
  await page.mouse.move(0, 0);
  const picture = await atFullHeight(page, () => stillPicture(page));
  await writeFile(`${PICTURES_DIR}/${phone}-${language}-${name}.jpg`, picture);
}

/**
 * @param {import('@playwright/test').Page} page - the page
 * @returns {Promise<Buffer>} the first picture that is the same as the one before it
 */
async function stillPicture(page) {
  const take = () =>
    page.screenshot({
      // JPEG keeps text sharp at full phone resolution at a fraction of the PNG size, so the
      // pictures load quickly in the PR comment.
      type: 'jpeg',
      quality: 80,
      fullPage: true,
      animations: 'disabled',
    });
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  let last = await take();
  while (Date.now() < deadline) {
    await page.waitForTimeout(STILL_MS);
    const next = await take();
    if (next.equals(last)) return next;
    last = next;
  }
  throw new Error('The page never stands still: two pictures in a row always differ.');
}

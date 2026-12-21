import { mkdir } from 'node:fs/promises';

import { expect, test as base } from '@playwright/test';

import { STORAGE_KEYS } from '../../../src/constants/storage.js';
import { FROZEN_NOW, SCREENSHOTS_DIR } from './constants.js';
import { FakeSupabase } from './fakeSupabase.js';
import { translatorFor } from './i18n.js';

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
  await page.clock.setFixedTime(new Date(FROZEN_NOW));
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [STORAGE_KEYS.LANGUAGE, language],
  );
  await fake.install(page);
  await page.goto(`#${route}`);
  await settle(page);
}

/**
 * Waits until the page is still: no request in flight (lazy pages, translations, data) and the
 * fonts drawn.
 * @param {import('@playwright/test').Page} page - the page
 */
export async function settle(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}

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
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > viewport.height) {
    await page.setViewportSize({ width: viewport.width, height });
    await settle(page);
  }
  try {
    return await action();
  } finally {
    await page.setViewportSize(viewport);
  }
}

/**
 * Takes the full-page picture `<phone>-<language>-<name>.jpg`.
 * @param {import('@playwright/test').Page} page - the page
 * @param {{ phone: string, language: string, name: string }} names - parts of the file name
 */
export async function capture(page, { phone, language, name }) {
  await mkdir(SCREENSHOTS_DIR, { recursive: true });
  await atFullHeight(page, () =>
    page.screenshot({
      path: `${SCREENSHOTS_DIR}/${phone}-${language}-${name}.jpg`,
      // JPEG keeps text sharp at full phone resolution at a fraction of the PNG size, so the
      // pictures load quickly in the PR comment.
      type: 'jpeg',
      quality: 80,
      fullPage: true,
      animations: 'disabled',
    }),
  );
}

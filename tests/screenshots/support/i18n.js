import { readdirSync, readFileSync } from 'node:fs';

import i18next from 'i18next';

import { APP_NAME } from '../../../src/constants/app.js';
import { DEFAULT_CURRENCY } from '../../../src/constants/expenses.js';
import { DEFAULT_LANGUAGE } from '../../../src/constants/i18n.js';
import { currencySymbol } from '../../../src/lib/format/formatMoney.js';

const LOCALES_DIR = new URL('../../../src/locales/', import.meta.url);

/**
 * Every namespace of one language, read from `src/locales/<language>/*.json`.
 * @param {string} language - e.g. `uk-UA`
 * @returns {Record<string, object>} namespace -> translations
 */
function readLanguage(language) {
  const dir = new URL(`${language}/`, LOCALES_DIR);
  return Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .map((file) => [
        file.slice(0, -'.json'.length),
        JSON.parse(readFileSync(new URL(file, dir), 'utf8')),
      ]),
  );
}

/**
 * The text the app shows for a translation key in one language, for finding buttons and fields
 * on the page the way a user does (by role and name), without writing UI text in the scenarios.
 * Like `tt()` in unit tests, it throws on a missing key instead of matching a raw key. The app
 * name and the default currency's sign are filled in unless the options give other values.
 * @param {string} language - the language the page is shown in
 * @returns {(key: string, options?: object) => string} `tt('namespace:key', options)`
 */
export function translatorFor(language) {
  const i18n = i18next.createInstance();
  i18n.init({
    initAsync: false,
    lng: language,
    fallbackLng: false,
    supportedLngs: [language, DEFAULT_LANGUAGE],
    resources: { [language]: readLanguage(language) },
    interpolation: {
      escapeValue: false,
      // Values most labels take, filled the way the app fills them.
      defaultVariables: {
        appName: APP_NAME,
        currency: currencySymbol(DEFAULT_CURRENCY, language),
      },
    },
  });
  return (key, options) => {
    if (!i18n.exists(key, options))
      throw new Error(`Missing translation key: ${key} (${language})`);
    return i18n.t(key, options).replace(/\s+/g, ' ').trim();
  };
}

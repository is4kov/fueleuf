import i18n from '../lib/i18n/i18n.js';

/**
 * Text the way Testing Library reads it from the page: every run of whitespace (including the
 * no-break spaces `Intl` puts into numbers) becomes one space, and the ends are trimmed.
 * Wrap formatter output in it before matching: `getByText(shown(formatKm(120_000, language)))`.
 * @param {string} text - text as the app builds it
 * @returns {string} the same text with normalized whitespace
 */
export const shown = (text) => text.replace(/\s+/g, ' ').trim();

/**
 * Test translation: the text the app shows for a translation key, read from the loaded locale
 * files (the default language, unless `options.lng` says otherwise), with whitespace normalized
 * like `shown()`. Tests query and assert with it, so no UI text in any language is ever written
 * in a test.
 * Throws when the key is missing in that language (no fallback to the default language), so a
 * typo or a missing translation fails loudly instead of matching the raw key or another language.
 * @param {string} key - translation key with its namespace, e.g. `expenses:form.amount`
 * @param {object} [options] - i18next options: interpolation values, `count`, `lng`
 * @returns {string} the translated text
 * @example getByLabelText(tt('expenses:form.amount', { currency: SIGN }))
 */
export function tt(key, options) {
  if (!i18n.exists(key, { ...options, fallbackLng: false })) {
    throw new Error(`Missing translation key: ${key} (${options?.lng ?? i18n.language})`);
  }
  return shown(i18n.t(key, options));
}

/**
 * A pattern that matches the text of a translation key whatever its interpolated values are, for
 * checking that a message is (or is not) shown without knowing every value:
 * `expect(item.textContent).not.toMatch(ttPattern('expenses:history.item.bonusLine'))`.
 * @param {string} key - translation key with its namespace (no plural keys)
 * @param {{ lng?: string }} [options] - language, the current one by default
 * @returns {RegExp} the message, with every `{{value}}` matching any text
 */
export function ttPattern(key, { lng = i18n.language } = {}) {
  const [namespace, path] = key.split(':');
  const text = i18n.getResource(lng, namespace, path);
  if (typeof text !== 'string') throw new Error(`Missing translation key: ${key} (${lng})`);
  const parts = shown(text)
    .split(/\{\{[^}]+\}\}/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s'));
  return new RegExp(parts.join('.*'));
}

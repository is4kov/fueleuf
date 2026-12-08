import { SUPPORTED_LANGUAGES } from '../../constants/i18n.js';

/**
 * Maps a detected language tag to one of the supported locales: an exact match first
 * (case-insensitive), then the same base language (`en-GB` → `en-US`, `uk` → `uk-UA`).
 * Unknown tags are returned as they are, so i18next skips them and tries the next candidate
 * (the phone may list several languages) before using the fallback.
 * @param {string} tag - detected tag, e.g. from localStorage or `navigator.languages`
 * @returns {string} a supported locale, or the original tag when none matches
 */
export function matchSupportedLanguage(tag) {
  const lower = tag.toLowerCase();
  const exact = SUPPORTED_LANGUAGES.find((locale) => locale.toLowerCase() === lower);
  if (exact) return exact;

  const base = lower.split(/[-_]/)[0];
  return SUPPORTED_LANGUAGES.find((locale) => locale.toLowerCase().startsWith(`${base}-`)) ?? tag;
}

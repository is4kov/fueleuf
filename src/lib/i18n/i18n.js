import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import resourcesToBackend from 'i18next-resources-to-backend';
import { initReactI18next } from 'react-i18next';

import { DEFAULT_LANGUAGE, NAMESPACES, SUPPORTED_LANGUAGES } from '../../constants/i18n.js';
import { STORAGE_KEYS } from '../../constants/storage.js';
import defaultCommon from '../../locales/uk-UA/common.json';
import { matchSupportedLanguage } from './matchSupportedLanguage.js';

/**
 * Loads one namespace of one language on demand. Vite turns each JSON file into its own chunk,
 * so a phone only downloads the language and features it uses.
 * @param {string} language - locale, e.g. `uk-UA`
 * @param {string} namespace - namespace name, e.g. `expenses`
 * @returns {Promise<object>} the translations
 */
const loadLocale = (language, namespace) => import(`../../locales/${language}/${namespace}.json`);

/**
 * Keeps `<html lang>` in sync, so screen readers pronounce the text in the right language.
 * @param {string} language - the new language code
 */
const syncDocumentLanguage = (language) => {
  document.documentElement.lang = language;
};

i18n.on('languageChanged', syncDocumentLanguage);

i18n
  .use(resourcesToBackend(loadLocale))
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // The default language's common strings ship in the main bundle so the first screen never shows raw keys.
    resources: { [DEFAULT_LANGUAGE]: { [NAMESPACES.COMMON]: defaultCommon } },
    partialBundledLanguages: true,
    supportedLngs: SUPPORTED_LANGUAGES,
    fallbackLng: DEFAULT_LANGUAGE,
    // Locales are full tags (uk-UA); load exactly that folder, never a bare `uk` or `en`.
    load: 'currentOnly',
    ns: [NAMESPACES.COMMON],
    defaultNS: NAMESPACES.COMMON,
    detection: {
      // A saved choice wins; otherwise the phone's language; otherwise the fallback.
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: STORAGE_KEYS.LANGUAGE,
      caches: ['localStorage'],
      // Phones report en-GB, uk, en_US...: map each to a supported locale.
      convertDetectedLanguage: matchSupportedLanguage,
    },
    interpolation: { escapeValue: false }, // React already escapes output
  });

export default i18n;

/** Languages the app ships. To add one: add its folder in src/locales and its code here. */
export const SUPPORTED_LANGUAGES = Object.freeze(['uk', 'en']);

/** Used when the saved or phone language is not supported, and for missing keys. */
export const DEFAULT_LANGUAGE = 'uk';

/** Translation namespaces: `common` plus one per feature. Each is a JSON file per language. */
export const NAMESPACES = Object.freeze({
  COMMON: 'common',
  HOME: 'home',
});

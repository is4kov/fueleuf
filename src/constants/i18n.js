/**
 * Locales the app ships, as full BCP 47 tags (language-REGION), so Ukrainian reads as `uk-UA`
 * and is never mistaken for the United Kingdom. English uses `en-US`, the most common
 * English locale on phones. To add one: add its folder in src/locales and its tag here.
 */
export const SUPPORTED_LANGUAGES = Object.freeze(['uk-UA', 'en-US']);

/** Used when the saved or phone language is not supported, and for missing keys. */
export const DEFAULT_LANGUAGE = 'uk-UA';

/** Translation namespaces: `common` plus one per feature. Each is a JSON file per language. */
export const NAMESPACES = Object.freeze({
  COMMON: 'common',
  AUTH: 'auth',
  CARS: 'cars',
  EXPENSES: 'expenses',
  FAMILY: 'family',
  HOME: 'home',
  INSTALL: 'install',
  INVITE: 'invite',
  NOTIFICATIONS: 'notifications',
  ONBOARDING: 'onboarding',
  REMINDERS: 'reminders',
  SETTINGS: 'settings',
});

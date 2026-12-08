import { describe, expect, it } from 'vitest';

import { DEFAULT_LANGUAGE, NAMESPACES, SUPPORTED_LANGUAGES } from '../constants/i18n.js';

const files = import.meta.glob('./*/*.json', { eager: true, import: 'default' });

/** Plural suffixes differ per language (Ukrainian has _few and _many), so compare base keys. */
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

/**
 * Flattens nested translations into dotted base keys.
 * @param {object} object - translations
 * @param {string} [prefix] - key prefix for recursion
 * @returns {string[]} sorted unique keys
 */
const keysOf = (object, prefix = '') => {
  const keys = Object.entries(object).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'object' ? keysOf(value, path) : path.replace(PLURAL_SUFFIX, '');
  });
  return [...new Set(keys)].sort();
};

describe('locale files', () => {
  const namespaces = Object.values(NAMESPACES);

  it.each(SUPPORTED_LANGUAGES)('%s has a file for every namespace', (language) => {
    namespaces.forEach((namespace) => {
      expect(files[`./${language}/${namespace}.json`], `${language}/${namespace}`).toBeDefined();
    });
  });

  it.each(SUPPORTED_LANGUAGES.filter((language) => language !== DEFAULT_LANGUAGE))(
    '%s has the same keys as the default language',
    (language) => {
      namespaces.forEach((namespace) => {
        const expected = keysOf(files[`./${DEFAULT_LANGUAGE}/${namespace}.json`]);
        expect(keysOf(files[`./${language}/${namespace}.json`]), namespace).toEqual(expected);
      });
    },
  );
});

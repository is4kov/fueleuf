import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '../constants/i18n.js';

/** The `common` locale file of every supported language, by language. */
const common = Object.fromEntries(
  Object.entries(import.meta.glob('./*/common.json', { eager: true, import: 'default' })).map(
    ([path, messages]) => [path.split('/')[1], messages],
  ),
);

describe('expense category labels', () => {
  it.each(SUPPORTED_LANGUAGES)('%s labels the same categories as the default language', (lng) => {
    const keys = (language) => Object.keys(common[language].expenseCategories);

    expect(keys(lng)).toEqual(keys(SUPPORTED_LANGUAGES[0]));
  });

  it.each(SUPPORTED_LANGUAGES)('%s labels tires and wheels, right after maintenance', (lng) => {
    const keys = Object.keys(common[lng].expenseCategories);

    expect(common[lng].expenseCategories.tires_wheels).toEqual(expect.any(String));
    expect(keys.indexOf('tires_wheels')).toBe(keys.indexOf('maintenance') + 1);
  });
});

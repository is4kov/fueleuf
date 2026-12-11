import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '../constants/i18n.js';

/** The `common` locale file of every supported language, by language. */
const common = Object.fromEntries(
  Object.entries(import.meta.glob('./*/common.json', { eager: true, import: 'default' })).map(
    ([path, messages]) => [path.split('/')[1], messages],
  ),
);

describe('expense category labels', () => {
  it.each(SUPPORTED_LANGUAGES)('%s has a label for tires and wheels', (lng) => {
    expect(common[lng].expenseCategories.tires_wheels).toMatch(/\S/);
  });
});

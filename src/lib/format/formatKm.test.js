import { describe, expect, it } from 'vitest';

import { formatKm } from './formatKm.js';

describe('formatKm', () => {
  it('formats kilometers with Intl in the given language', () => {
    const options = { style: 'unit', unit: 'kilometer' };

    for (const language of ['uk-UA', 'en-US']) {
      expect(formatKm(120000, language)).toBe(
        new Intl.NumberFormat(language, options).format(120000),
      );
    }
  });
});

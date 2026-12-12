import { describe, expect, it } from 'vitest';

import { formatDate } from './formatDate.js';

describe('formatDate', () => {
  it('formats the calendar day with Intl in the given language', () => {
    for (const language of ['uk-UA', 'en-US']) {
      expect(formatDate('2026-12-05', language)).toBe(
        new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
          new Date(Date.UTC(2026, 11, 5)),
        ),
      );
    }
  });
});

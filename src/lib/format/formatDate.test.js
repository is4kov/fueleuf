import { describe, expect, it } from 'vitest';

import { formatDate } from './formatDate.js';

describe('formatDate', () => {
  it('formats the calendar day with Intl in the given language', () => {
    expect(formatDate('2026-12-05', 'en-US')).toBe('Dec 5, 2026');
    expect(formatDate('2026-12-05', 'uk-UA')).toBe(
      new Intl.DateTimeFormat('uk-UA', { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date(Date.UTC(2026, 11, 5)),
      ),
    );
  });
});

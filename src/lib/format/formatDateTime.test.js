import { describe, expect, it } from 'vitest';

import { formatDateTime } from './formatDateTime.js';

describe('formatDateTime', () => {
  it('formats with Intl in the given language', () => {
    const value = '2026-12-11T10:05:00Z';
    const options = { dateStyle: 'medium', timeStyle: 'short' };

    expect(formatDateTime(value, 'en-US')).toBe(
      new Intl.DateTimeFormat('en-US', options).format(new Date(value)),
    );
    expect(formatDateTime(value, 'uk-UA')).toBe(
      new Intl.DateTimeFormat('uk-UA', options).format(new Date(value)),
    );
  });
});

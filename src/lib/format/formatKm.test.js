import { describe, expect, it } from 'vitest';

import { formatKm } from './formatKm.js';

/** Intl uses narrow no-break spaces as group separators; compare with plain spaces. */
const plain = (text) => text.replace(/[\u00a0\u202f]/g, ' ');

describe('formatKm', () => {
  it('formats kilometers in the language', () => {
    expect(plain(formatKm(120000, 'uk-UA'))).toBe('120 000 км');
    expect(plain(formatKm(120000, 'en-US'))).toBe('120,000 km');
  });
});

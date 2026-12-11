import { describe, expect, it } from 'vitest';

import { formatMoney } from './formatMoney.js';

/** Intl uses narrow no-break spaces as group separators; compare with plain spaces. */
const plain = (text) => text.replace(/[\u00a0\u202f]/g, ' ');

describe('formatMoney', () => {
  it('formats minor units as the currency in the language', () => {
    expect(plain(formatMoney(125_050, 'UAH', 'uk-UA'))).toBe('1 250,50 ₴');
    expect(plain(formatMoney(125_050, 'UAH', 'en-US'))).toBe('UAH 1,250.50');
  });
});

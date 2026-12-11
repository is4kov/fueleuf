import { describe, expect, it } from 'vitest';

import { currencySymbol, formatMoney } from './formatMoney.js';

const LANGUAGES = ['uk-UA', 'en-US'];

/** The amount as `Intl` writes a plain number in the language, with 2 decimals. */
const number = (value, language) =>
  new Intl.NumberFormat(language, { minimumFractionDigits: 2 }).format(value);

describe('formatMoney', () => {
  it.each(LANGUAGES)('formats minor units as the amount and the symbol in %s', (language) => {
    const text = formatMoney(125_050, 'USD', language);

    expect(text).toContain(number(1250.5, language));
    expect(text).toContain(currencySymbol('USD', language));
  });
});

describe('currencySymbol', () => {
  it.each(['UAH', 'USD', 'EUR'])('shows %s the same way in every language', (currency) => {
    const [first, ...others] = LANGUAGES.map((language) => currencySymbol(currency, language));

    expect(first).not.toBe(currency);
    for (const other of others) expect(other).toBe(first);
  });
});

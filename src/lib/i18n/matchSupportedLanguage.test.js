import { describe, expect, it } from 'vitest';

import { matchSupportedLanguage } from './matchSupportedLanguage.js';

describe('matchSupportedLanguage', () => {
  it.each([
    ['uk-UA', 'uk-UA'],
    ['uk-ua', 'uk-UA'],
    ['uk', 'uk-UA'],
    ['en-US', 'en-US'],
    ['en-GB', 'en-US'],
    ['en', 'en-US'],
    ['en_GB', 'en-US'],
  ])('maps %s to %s', (tag, expected) => {
    expect(matchSupportedLanguage(tag)).toBe(expected);
  });

  it('leaves unsupported languages unchanged so i18next can try the next one', () => {
    expect(matchSupportedLanguage('de-DE')).toBe('de-DE');
  });
});

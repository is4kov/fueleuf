import { describe, expect, it } from 'vitest';

import { familyErrorKey } from './familyErrorKey.js';

describe('familyErrorKey', () => {
  it.each([
    ['23505', 'errors.alreadyInFamily'],
    ['42501', 'errors.notAllowed'],
    ['XX000', 'errors.saveFailed'],
  ])('maps %s to %s', (code, key) => {
    expect(familyErrorKey({ code })).toBe(key);
  });

  it('falls back for errors without a code', () => {
    expect(familyErrorKey(new TypeError('Failed to fetch'))).toBe('errors.saveFailed');
  });
});

import { describe, expect, it } from 'vitest';

import { inviteErrorKey } from './inviteErrorKey.js';

describe('inviteErrorKey', () => {
  it.each([
    ['22023', 'errors.inviteUnusable'],
    ['23505', 'errors.alreadyInFamily'],
    ['XX000', 'errors.saveFailed'],
  ])('maps %s to %s', (code, key) => {
    expect(inviteErrorKey({ code })).toBe(key);
  });
});

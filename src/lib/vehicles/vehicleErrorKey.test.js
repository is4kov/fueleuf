import { describe, expect, it } from 'vitest';

import { vehicleErrorKey } from './vehicleErrorKey.js';

describe('vehicleErrorKey', () => {
  it.each([
    ['23503', 'cars:errors.fuelInUse'],
    ['22023', 'cars:errors.fuelRequired'],
    ['42501', 'common:errors.notAllowed'],
  ])('maps %s to %s', (code, key) => {
    expect(vehicleErrorKey({ code })).toBe(key);
  });

  it('falls back to the general save error', () => {
    expect(vehicleErrorKey(new Error('offline'))).toBe('common:errors.saveFailed');
    expect(vehicleErrorKey(undefined)).toBe('common:errors.saveFailed');
  });
});

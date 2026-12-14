import { describe, expect, it } from 'vitest';

import { vehicleErrorKey } from './vehicleErrorKey.js';

describe('vehicleErrorKey', () => {
  it.each([
    ['23503', 'cars:errors.fuelInUse'],
    ['42501', 'common:errors.notAllowed'],
  ])('maps %s to %s', (code, key) => {
    expect(vehicleErrorKey({ code })).toBe(key);
  });

  it.each([
    ['vehicle_without_fuel', 'cars:errors.fuelRequired'],
    ['unknown_fuel_type', 'cars:errors.fuelListChanged'],
    ['vehicle_without_driver', 'cars:errors.driverRequired'],
    ['unknown_driver', 'cars:errors.driverListChanged'],
  ])('maps 22023 with hint %s to %s', (hint, key) => {
    expect(vehicleErrorKey({ code: '22023', hint })).toBe(key);
  });

  it('tells an outdated fuel list apart from a missing fuel', () => {
    expect(vehicleErrorKey({ code: '22023', hint: 'unknown_fuel_type' })).toBe(
      'cars:errors.fuelListChanged',
    );
    expect(vehicleErrorKey({ code: '22023', hint: 'vehicle_without_fuel' })).toBe(
      'cars:errors.fuelRequired',
    );
  });

  it('falls back to the general save error', () => {
    expect(vehicleErrorKey({ code: '22023' })).toBe('common:errors.saveFailed');
    expect(vehicleErrorKey(new Error('offline'))).toBe('common:errors.saveFailed');
    expect(vehicleErrorKey(undefined)).toBe('common:errors.saveFailed');
  });
});

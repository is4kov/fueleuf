import { describe, expect, it } from 'vitest';

import { fuelValueMinor, paidPerUnitMinor } from './fuelPrice.js';

describe('paidPerUnitMinor', () => {
  it('divides the total by the quantity, rounded to a minor unit', () => {
    expect(paidPerUnitMinor(200_050, 45.5)).toBe(4_397);
    expect(paidPerUnitMinor(100_000, 3)).toBe(33_333);
  });

  it('gives null until both numbers are known', () => {
    expect(paidPerUnitMinor(null, 45)).toBeNull();
    expect(paidPerUnitMinor(100_000, 0)).toBeNull();
    expect(paidPerUnitMinor(Number.NaN, 45)).toBeNull();
  });
});

describe('fuelValueMinor', () => {
  it('adds the bonuses to the money paid', () => {
    expect(fuelValueMinor(150_000, 50_000)).toBe(200_000);
    expect(fuelValueMinor(0, 200_000)).toBe(200_000);
  });

  it('counts missing or unreadable bonuses as 0, and needs a money amount', () => {
    expect(fuelValueMinor(150_000, null)).toBe(150_000);
    expect(fuelValueMinor(150_000, NaN)).toBe(150_000);
    expect(fuelValueMinor(null, 50_000)).toBeNull();
    expect(fuelValueMinor(NaN, 50_000)).toBeNull();
  });
});

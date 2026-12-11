import { describe, expect, it } from 'vitest';

import { checkOdometer, ODOMETER_ISSUES, paidPerUnitKop } from './odometerCheck.js';

const previous = { expenseDate: '2026-12-01', odometerKm: 120_000 };
const next = { expenseDate: '2026-12-10', odometerKm: 120_800 };

describe('checkOdometer', () => {
  it('accepts a reading between the neighbours, equal ones included', () => {
    expect(checkOdometer(120_400, { previous, next })).toBeNull();
    expect(checkOdometer(120_000, { previous, next })).toBeNull();
    expect(checkOdometer(120_800, { previous, next })).toBeNull();
  });

  it('skips the check without a reading or without neighbours', () => {
    expect(checkOdometer(null, { previous, next })).toBeNull();
    expect(checkOdometer(5, { previous: null, next: null })).toBeNull();
  });

  it('blocks a reading lower than the previous entry', () => {
    expect(checkOdometer(119_999, { previous, next })).toEqual({
      issue: ODOMETER_ISSUES.BELOW_PREVIOUS,
      entry: previous,
    });
  });

  it('blocks a reading higher than the next entry', () => {
    expect(checkOdometer(120_801, { previous, next })).toEqual({
      issue: ODOMETER_ISSUES.ABOVE_NEXT,
      entry: next,
    });
  });

  it('asks to confirm a jump over 2,000 km from the previous entry', () => {
    expect(checkOdometer(122_000, { previous, next: null })).toBeNull();
    expect(checkOdometer(122_340, { previous, next: null })).toEqual({
      issue: ODOMETER_ISSUES.BIG_JUMP,
      distanceKm: 2_340,
    });
  });
});

describe('paidPerUnitKop', () => {
  it('divides the total by the quantity, rounded to a kopiyka', () => {
    expect(paidPerUnitKop(200_050, 45.5)).toBe(4_397);
    expect(paidPerUnitKop(100_000, 3)).toBe(33_333);
  });

  it('gives null until both numbers are known', () => {
    expect(paidPerUnitKop(null, 45)).toBeNull();
    expect(paidPerUnitKop(100_000, 0)).toBeNull();
    expect(paidPerUnitKop(Number.NaN, 45)).toBeNull();
  });
});

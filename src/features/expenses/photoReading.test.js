import { describe, expect, it } from 'vitest';

import { ODOMETER_JUMP_CONFIRM_KM } from '../../constants/limits.js';
import { foundFields, mergeReadValues, pickOdometer } from './photoReading.js';

const NOTHING = Object.freeze({
  expenseDate: null,
  amountMinor: null,
  quantity: null,
  pricePerUnitMinor: null,
  fuelType: null,
  odometerCandidates: [],
});

describe('foundFields', () => {
  it('names the form fields a photo found values for', () => {
    expect(foundFields(NOTHING)).toEqual([]);
    expect(
      foundFields({ ...NOTHING, amountMinor: 100, quantity: 1, odometerCandidates: [12345] }),
    ).toEqual(['amount', 'quantity', 'odometerKm']);
  });
});

describe('mergeReadValues', () => {
  it('keeps the first value found and adds what is missing', () => {
    const receipt = { ...NOTHING, amountMinor: 100, expenseDate: '2026-12-01' };
    const dashboard = { ...NOTHING, amountMinor: 999, odometerCandidates: [12345] };
    expect(mergeReadValues(null, receipt)).toBe(receipt);
    expect(mergeReadValues(receipt, dashboard)).toEqual({
      ...receipt,
      odometerCandidates: [12345],
    });
    expect(mergeReadValues({ ...receipt, odometerCandidates: [1] }, dashboard)).toMatchObject({
      odometerCandidates: [1],
    });
  });
});

describe('pickOdometer', () => {
  it('takes the one number between the previous entry and a big jump above it', () => {
    expect(pickOdometer([45000, 136953, 999999], 136000, 0)).toBe(136953);
    expect(pickOdometer([136000 + ODOMETER_JUMP_CONFIRM_KM + 1], 136000, 0)).toBeNull();
  });

  it('uses the starting odometer when the car has no earlier entry', () => {
    expect(pickOdometer([50500, 12345], null, 50000)).toBe(50500);
  });

  it('takes any single number for a car with no history', () => {
    expect(pickOdometer([12345], null, 0)).toBe(12345);
  });

  it('never takes a reading above the next entry', () => {
    expect(pickOdometer([136953], 136000, 0, 136500)).toBeNull();
    expect(pickOdometer([136400, 136953], 136000, 0, 136500)).toBe(136400);
  });

  it('fills nothing when several numbers fit', () => {
    expect(pickOdometer([12345, 23456], null, 0)).toBeNull();
  });
});

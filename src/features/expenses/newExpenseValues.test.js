import { describe, expect, it } from 'vitest';

import { EMPTY_EXPENSE_VALUES } from './expenseSchema.js';
import { newExpenseValues } from './newExpenseValues.js';

const GREY = { id: 'car-1' };
const BLUE = { id: 'car-2' };
const base = { memberId: 'member-1', language: 'uk-UA', today: '2026-12-11' };

describe('newExpenseValues', () => {
  it('starts today, with the person adding it as the driver', () => {
    expect(newExpenseValues({ ...base, activeVehicles: [GREY, BLUE] })).toEqual({
      ...EMPTY_EXPENSE_VALUES,
      expenseDate: '2026-12-11',
      driverMemberId: 'member-1',
    });
  });

  it('picks the car from the link, else the only car, else the last used one', () => {
    const cars = [GREY, BLUE];
    expect(
      newExpenseValues({ ...base, activeVehicles: cars, carId: 'car-2', lastCarId: 'car-1' }),
    ).toMatchObject({ vehicleId: 'car-2' });
    expect(newExpenseValues({ ...base, activeVehicles: [GREY], lastCarId: 'car-2' })).toMatchObject(
      { vehicleId: 'car-1' },
    );
    expect(newExpenseValues({ ...base, activeVehicles: cars, lastCarId: 'car-2' })).toMatchObject({
      vehicleId: 'car-2',
    });
  });

  it('skips a car that is archived or not in the family', () => {
    expect(
      newExpenseValues({ ...base, activeVehicles: [GREY, BLUE], carId: 'gone', lastCarId: 'old' }),
    ).toMatchObject({ vehicleId: '' });
  });

  it('fills what a draft knows, over the defaults', () => {
    expect(
      newExpenseValues({
        ...base,
        activeVehicles: [GREY, BLUE],
        draft: {
          vehicleId: 'car-2',
          categoryKey: 'fuel',
          amountMinor: 125_050,
          quantity: 25.5,
          expenseDate: '2026-12-01',
        },
      }),
    ).toMatchObject({
      vehicleId: 'car-2',
      categoryKey: 'fuel',
      amount: '1250,50',
      quantity: '25,5',
      expenseDate: '2026-12-01',
      driverMemberId: 'member-1',
    });
  });
});

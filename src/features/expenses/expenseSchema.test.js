import { describe, expect, it } from 'vitest';

import {
  EMPTY_EXPENSE_VALUES,
  expenseSchema,
  findExpenseErrors,
  toExpenseFormValues,
  toExpenseValues,
} from './expenseSchema.js';

const TODAY = '2026-12-11';

/** A valid fuel entry, as typed. */
const fuel = {
  ...EMPTY_EXPENSE_VALUES,
  vehicleId: 'car-1',
  categoryKey: 'fuel',
  expenseDate: '2026-12-05',
  amount: '2 000,50',
  odometerKm: '120 500',
  driverMemberId: 'member-1',
  fuelType: 'lpg',
  quantity: '45,5',
  isFullTank: true,
};

/** A valid repair, as typed. */
const repair = {
  ...EMPTY_EXPENSE_VALUES,
  vehicleId: 'car-1',
  categoryKey: 'repair',
  expenseDate: TODAY,
  amount: '3500',
  driverMemberId: 'member-1',
  description: '  note-a ',
};

/** The message keys found for the given form, by field. */
const errorsOf = (form) => Object.fromEntries(findExpenseErrors(form, TODAY));

describe('findExpenseErrors', () => {
  it('accepts valid fuel and repair entries', () => {
    expect(errorsOf(fuel)).toEqual({});
    expect(errorsOf(repair)).toEqual({});
  });

  it('asks for every required field of an empty form', () => {
    expect(errorsOf(EMPTY_EXPENSE_VALUES)).toEqual({
      vehicleId: 'form.errors.carRequired',
      categoryKey: 'form.errors.categoryRequired',
      expenseDate: 'form.errors.dateRequired',
      amount: 'form.errors.amountRequired',
      driverMemberId: 'form.errors.driverRequired',
    });
  });

  it('allows today and past dates, never future ones', () => {
    expect(errorsOf({ ...repair, expenseDate: '2020-01-31' })).toEqual({});
    expect(errorsOf({ ...repair, expenseDate: '2026-12-12' })).toEqual({
      expenseDate: 'form.errors.dateInFuture',
    });
  });

  it.each(['abc', '-5', '12,345', '1000000'])('refuses the amount %j', (amount) => {
    expect(errorsOf({ ...repair, amount })).toEqual({ amount: 'form.errors.amountInvalid' });
  });

  it.each(['0', '0,00'])('asks to tick "Free" for the amount %j', (amount) => {
    expect(errorsOf({ ...repair, amount })).toEqual({
      amount: 'form.errors.amountZeroNotFree',
    });
  });

  it('checks no money or bonuses on a free entry', () => {
    expect(errorsOf({ ...repair, isFree: true, amount: '' })).toEqual({});
    expect(
      errorsOf({ ...fuel, isFree: true, amount: 'junk', paidWithBonuses: true, bonus: '' }),
    ).toEqual({});
  });

  it('accepts amounts with a comma or a dot and group spaces', () => {
    for (const amount of ['1250,50', '1250.50', '1 250,5', '999999,99', '0,01']) {
      expect(errorsOf({ ...repair, amount })).toEqual({});
    }
  });

  it('asks a fuel entry with 0 money to tick bonuses', () => {
    expect(errorsOf({ ...fuel, amount: '0' })).toEqual({ amount: 'form.errors.amountZero' });
  });

  it('accepts 0 money or more when bonuses paid, and needs the bonuses then', () => {
    const withBonuses = { ...fuel, paidWithBonuses: true, bonus: '320' };

    expect(errorsOf({ ...withBonuses, amount: '0' })).toEqual({});
    expect(errorsOf({ ...withBonuses, amount: '1680,50' })).toEqual({});
    expect(errorsOf({ ...withBonuses, amount: '-5' })).toEqual({
      amount: 'form.errors.amountWithBonusesInvalid',
    });
    for (const bonus of ['', '0', '0,00']) {
      expect(errorsOf({ ...withBonuses, bonus })).toEqual({ bonus: 'form.errors.bonusRequired' });
    }
    for (const bonus of ['abc', '-1', '1000000']) {
      expect(errorsOf({ ...withBonuses, bonus })).toEqual({ bonus: 'form.errors.bonusInvalid' });
    }
  });

  it('ignores bonuses outside fuel and when not ticked', () => {
    expect(errorsOf({ ...repair, paidWithBonuses: true, bonus: '', amount: '0' })).toEqual({
      amount: 'form.errors.amountZeroNotFree',
    });
    expect(errorsOf({ ...fuel, paidWithBonuses: false, bonus: 'junk' })).toEqual({});
  });

  it('needs the fuel type, quantity and odometer for fuel', () => {
    expect(errorsOf({ ...fuel, fuelType: '', quantity: '', odometerKm: '' })).toEqual({
      fuelType: 'form.errors.fuelTypeRequired',
      quantity: 'form.errors.quantityRequired',
      odometerKm: 'form.errors.odometerRequired',
    });
  });

  it.each(['0', '1000', '45,555', 'many'])('refuses the quantity %j', (quantity) => {
    expect(errorsOf({ ...fuel, quantity })).toEqual({ quantity: 'form.errors.quantityInvalid' });
  });

  it('takes the pump price as optional, but checks it when given', () => {
    expect(errorsOf({ ...fuel, pricePerUnit: '52,99' })).toEqual({});
    expect(errorsOf({ ...fuel, pricePerUnit: '0' })).toEqual({
      pricePerUnit: 'form.errors.priceInvalid',
    });
    expect(errorsOf({ ...fuel, pricePerUnit: '1000' })).toEqual({
      pricePerUnit: 'form.errors.priceInvalid',
    });
  });

  it('keeps the odometer optional outside fuel, but checks it when given', () => {
    expect(errorsOf({ ...repair, odometerKm: '' })).toEqual({});
    expect(errorsOf({ ...repair, odometerKm: '0' })).toEqual({});
    for (const odometerKm of ['12,5', '-1', '10000000', 'km']) {
      expect(errorsOf({ ...repair, odometerKm })).toEqual({
        odometerKm: 'form.errors.odometerInvalid',
      });
    }
  });

  it('ignores fuel fields outside fuel', () => {
    expect(errorsOf({ ...repair, quantity: 'junk', pricePerUnit: 'junk' })).toEqual({});
  });

  it('limits the description to 500 characters', () => {
    expect(errorsOf({ ...repair, description: 'a'.repeat(500) })).toEqual({});
    expect(errorsOf({ ...repair, description: 'a'.repeat(501) })).toEqual({
      description: 'form.errors.descriptionTooLong',
    });
  });
});

describe('toExpenseValues', () => {
  it('converts a fuel entry', () => {
    expect(toExpenseValues({ ...fuel, pricePerUnit: '52,99' })).toEqual({
      vehicleId: 'car-1',
      categoryKey: 'fuel',
      expenseDate: '2026-12-05',
      amountMinor: 200_050,
      bonusMinor: null,
      isFree: false,
      odometerKm: 120_500,
      odometerIsApprox: false,
      fuelType: 'lpg',
      quantity: 45.5,
      quantityIsApprox: false,
      pricePerUnitMinor: 5_299,
      isFullTank: true,
      description: null,
      driverMemberId: 'member-1',
      remindAfterMonths: null,
      remindAfterKm: null,
      latitude: null,
      longitude: null,
    });
  });

  it('keeps the approximate marks only on values that are there', () => {
    const rough = { ...fuel, odometerIsApprox: true, quantityIsApprox: true };

    expect(toExpenseValues(rough)).toMatchObject({
      odometerIsApprox: true,
      quantityIsApprox: true,
    });
    expect(
      toExpenseValues({
        ...repair,
        odometerKm: '',
        odometerIsApprox: true,
        quantityIsApprox: true,
      }),
    ).toMatchObject({ odometerIsApprox: false, quantityIsApprox: false });
  });

  it('saves a free entry as 0 money without bonuses', () => {
    expect(
      toExpenseValues({ ...fuel, isFree: true, amount: '99', paidWithBonuses: true, bonus: '5' }),
    ).toMatchObject({ amountMinor: 0, bonusMinor: null, isFree: true });
    expect(toExpenseValues({ ...fuel, isFree: true, pricePerUnit: '52' })).toMatchObject({
      pricePerUnitMinor: null,
    });
    expect(errorsOf({ ...fuel, isFree: true, pricePerUnit: 'junk' })).toEqual({});
  });

  it('keeps the bonuses only when ticked', () => {
    const withBonuses = { ...fuel, amount: '0', paidWithBonuses: true, bonus: '2000,50' };

    expect(toExpenseValues(withBonuses)).toMatchObject({ amountMinor: 0, bonusMinor: 200_050 });
    expect(toExpenseValues({ ...withBonuses, paidWithBonuses: false })).toMatchObject({
      bonusMinor: null,
    });
  });

  it('drops fuel fields outside fuel and trims the description', () => {
    expect(
      toExpenseValues({
        ...repair,
        fuelType: 'lpg',
        quantity: '10',
        isFullTank: true,
        paidWithBonuses: true,
        bonus: '100',
      }),
    ).toMatchObject({
      bonusMinor: null,
      odometerKm: null,
      fuelType: null,
      quantity: null,
      pricePerUnitMinor: null,
      isFullTank: null,
      description: 'note-a',
    });
  });
});

describe('expenseSchema', () => {
  it('reports errors on their fields with locale keys', () => {
    const result = expenseSchema.safeParse({ ...fuel, quantity: '' });

    expect(result.success).toBe(false);
    expect(result.error.issues).toEqual([
      expect.objectContaining({ path: ['quantity'], message: 'form.errors.quantityRequired' }),
    ]);
  });

  it('outputs the values to save', () => {
    expect(expenseSchema.parse(repair)).toMatchObject({
      amountMinor: 350_000,
      categoryKey: 'repair',
    });
  });
});

describe('toExpenseFormValues', () => {
  it('writes saved values as form text in the language', () => {
    const saved = toExpenseValues({ ...fuel, pricePerUnit: '52,99' });

    expect(toExpenseFormValues(saved, 'uk-UA')).toEqual({
      vehicleId: 'car-1',
      categoryKey: 'fuel',
      expenseDate: '2026-12-05',
      amount: '2000,50',
      isFree: false,
      odometerKm: '120500',
      driverMemberId: 'member-1',
      fuelType: 'lpg',
      quantity: '45,5',
      pricePerUnit: '52,99',
      isFullTank: true,
      odometerIsApprox: false,
      quantityIsApprox: false,
    });
    expect(toExpenseFormValues(saved, 'en-US')).toMatchObject({
      amount: '2000.50',
      quantity: '45.5',
    });
  });

  it('leaves the amount empty for a free entry', () => {
    expect(toExpenseFormValues({ amountMinor: 0, isFree: true }, 'uk-UA')).toEqual({
      isFree: true,
    });
  });

  it('ticks bonuses when the saved entry has them', () => {
    expect(toExpenseFormValues({ amountMinor: 0, bonusMinor: 32_050 }, 'uk-UA')).toEqual({
      amount: '0',
      paidWithBonuses: true,
      bonus: '320,50',
    });
  });

  it('fills only what a partial draft knows', () => {
    expect(toExpenseFormValues({ amountMinor: 125_000, quantity: 25 }, 'uk-UA')).toEqual({
      amount: '1250',
      quantity: '25',
    });
  });
});

describe('reminder', () => {
  const withReminder = { ...repair, remind: true, odometerKm: '120 500' };

  it('accepts months, km or both', () => {
    expect(errorsOf({ ...withReminder, remindAfterMonths: '12' })).toEqual({});
    expect(errorsOf({ ...withReminder, remindAfterKm: '10 000' })).toEqual({});
    expect(
      errorsOf({ ...withReminder, remindAfterMonths: '120', remindAfterKm: '500000' }),
    ).toEqual({});
  });

  it('needs at least one of them', () => {
    expect(errorsOf(withReminder)).toEqual({ remindAfterMonths: 'form.errors.reminderRequired' });
  });

  it.each(['0', '121', '1,5', 'junk'])('refuses months %s', (remindAfterMonths) => {
    expect(errorsOf({ ...withReminder, remindAfterMonths })).toEqual({
      remindAfterMonths: 'form.errors.reminderMonthsInvalid',
    });
  });

  it.each(['0', '500001', 'junk'])('refuses km %s', (remindAfterKm) => {
    expect(errorsOf({ ...withReminder, remindAfterKm })).toEqual({
      remindAfterKm: 'form.errors.reminderKmInvalid',
    });
  });

  it('km need the odometer they are counted from', () => {
    expect(errorsOf({ ...withReminder, odometerKm: '', remindAfterKm: '5000' })).toEqual({
      remindAfterKm: 'form.errors.reminderNeedsOdometer',
    });
  });

  it('is neither checked nor saved when unticked or on fuel', () => {
    const none = { remindAfterMonths: null, remindAfterKm: null };
    const unticked = { ...repair, remindAfterMonths: 'junk' };
    const onFuel = { ...fuel, remind: true, remindAfterMonths: '12' };

    expect(errorsOf(unticked)).toEqual({});
    expect(toExpenseValues(unticked)).toMatchObject(none);
    expect(errorsOf(onFuel)).toEqual({});
    expect(toExpenseValues(onFuel)).toMatchObject(none);
  });

  it('comes back into the form ticked', () => {
    expect(toExpenseFormValues({ remindAfterMonths: 12, remindAfterKm: null }, 'uk-UA')).toEqual({
      remind: true,
      remindAfterMonths: '12',
    });
  });
});

describe('location', () => {
  const point = { latitude: 10.12345, longitude: -20.54321 };

  it('is saved as both numbers, or neither', () => {
    expect(errorsOf({ ...repair, location: point })).toEqual({});
    expect(toExpenseValues({ ...repair, location: point })).toMatchObject(point);
    expect(toExpenseValues(repair)).toMatchObject({ latitude: null, longitude: null });
  });

  it('comes back into the form as one point', () => {
    expect(toExpenseFormValues(point, 'uk-UA')).toEqual({ location: point });
    expect(toExpenseFormValues({ latitude: null, longitude: null }, 'uk-UA')).toEqual({});
  });
});

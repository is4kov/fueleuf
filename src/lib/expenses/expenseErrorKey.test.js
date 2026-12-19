import { describe, expect, it } from 'vitest';

import { expenseErrorKey } from './expenseErrorKey.js';

describe('expenseErrorKey', () => {
  it('explains an archived car by its hint', () => {
    expect(expenseErrorKey({ code: '22023', hint: 'vehicle_archived' })).toBe(
      'expenses:errors.carArchived',
    );
    expect(expenseErrorKey({ code: '22023', hint: 'expense_date_in_future' })).toBe(
      'expenses:errors.dateInFuture',
    );
  });

  it('explains a change the edit limit refuses (#39)', () => {
    expect(expenseErrorKey({ code: '42501', hint: 'expense_change_closed' })).toBe(
      'expenses:errors.changeClosed',
    );
  });

  it('explains a driver who does not drive the car (#57)', () => {
    expect(expenseErrorKey({ code: '22023', hint: 'driver_not_on_car' })).toBe(
      'expenses:errors.driverNotOnCar',
    );
  });

  it('maps known codes', () => {
    expect(expenseErrorKey({ code: '23503' })).toBe('expenses:errors.dataChanged');
    expect(expenseErrorKey({ code: '42501' })).toBe('expenses:errors.notSaved');
  });

  it('falls back to the general save error', () => {
    expect(expenseErrorKey(new Error('offline'))).toBe('common:errors.saveFailed');
    expect(expenseErrorKey(undefined)).toBe('common:errors.saveFailed');
  });
});

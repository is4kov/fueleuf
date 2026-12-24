import { describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import {
  createExpense,
  deleteExpense,
  fetchExpense,
  fetchExpenseCategories,
  fetchExpenseHistory,
  fetchExpenseTotals,
  fetchFuelFills,
  fetchLatestExpenses,
  fetchOdometerNeighbors,
  updateExpense,
} from './expenseApi.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';

/** A chainable stand-in for a supabase-js query; awaiting it gives the next of `results`. */
function mockQueries(...results) {
  const queries = results.map((result) => {
    const query = {};
    for (const method of [
      'select',
      'insert',
      'update',
      'eq',
      'neq',
      'is',
      'not',
      'lt',
      'gt',
      'gte',
      'lte',
      'order',
      'range',
      'limit',
      'single',
      'maybeSingle',
    ]) {
      query[method] = vi.fn(() => query);
    }
    query.then = (resolve) => resolve(result);
    return query;
  });
  const from = vi.spyOn(supabase, 'from');
  for (const query of queries) from.mockReturnValueOnce(query);
  return queries;
}

const values = {
  vehicleId: 'car-1',
  categoryKey: 'fuel',
  expenseDate: '2026-12-05',
  amountMinor: 200_050,
  bonusMinor: 20_000,
  isFree: false,
  odometerKm: 120_500,
  odometerIsApprox: true,
  fuelType: 'lpg',
  quantity: 45.5,
  quantityIsApprox: false,
  pricePerUnitMinor: 4_599,
  isFullTank: true,
  description: null,
  driverMemberId: 'member-1',
  remindAfterMonths: 12,
  remindAfterKm: 10_000,
  latitude: 10.12345,
  longitude: -20.54321,
};

const row = {
  vehicle_id: 'car-1',
  category_key: 'fuel',
  expense_date: '2026-12-05',
  amount_minor: 200_050,
  bonus_minor: 20_000,
  is_free: false,
  odometer_km: 120_500,
  odometer_is_approx: true,
  fuel_type: 'lpg',
  quantity: 45.5,
  quantity_is_approx: false,
  price_per_unit_minor: 4_599,
  is_full_tank: true,
  description: null,
  driver_member_id: 'member-1',
  remind_after_months: 12,
  remind_after_km: 10_000,
  latitude: 10.12345,
  longitude: -20.54321,
};

describe('fetchExpenseCategories', () => {
  it('reads the category keys in order', async () => {
    const [query] = mockQueries({ data: [{ key: 'fuel' }, { key: 'repair' }], error: null });

    await expect(fetchExpenseCategories()).resolves.toEqual(['fuel', 'repair']);
    expect(supabase.from).toHaveBeenCalledWith('expense_categories');
    expect(query.order).toHaveBeenCalledWith('sort_order');
  });
});

describe('fetchExpense', () => {
  it('maps an expense with its driver, skipping deleted ones', async () => {
    const [query] = mockQueries({
      data: {
        id: 'expense-1',
        currency: DEFAULT_CURRENCY,
        ...row,
        quantity: '45.50',
        driver: { display_name: 'member-a', is_active: false },
        photos: [{ count: 3 }],
      },
      error: null,
    });

    await expect(fetchExpense('expense-1')).resolves.toEqual({
      id: 'expense-1',
      currency: DEFAULT_CURRENCY,
      ...values,
      driverName: 'member-a',
      isDriverActive: false,
      photoCount: 3,
    });
    expect(query.eq).toHaveBeenCalledWith('id', 'expense-1');
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  });

  it('gives null when there is no such expense', async () => {
    mockQueries({ data: null, error: null });

    await expect(fetchExpense('missing')).resolves.toBeNull();
  });
});

describe('createExpense', () => {
  it('inserts the values into the family and returns the id', async () => {
    const [query] = mockQueries({ data: { id: 'expense-1' }, error: null });

    await expect(createExpense('family-1', values)).resolves.toBe('expense-1');
    expect(query.insert).toHaveBeenCalledWith({ family_id: 'family-1', ...row });
  });

  it('throws what the database refused', async () => {
    const error = { code: '22023', hint: 'vehicle_archived' };
    mockQueries({ data: null, error });

    await expect(createExpense('family-1', values)).rejects.toBe(error);
  });
});

describe('updateExpense', () => {
  it('updates a not deleted expense', async () => {
    const [query] = mockQueries({ data: [{ id: 'expense-1' }], error: null });

    await updateExpense('expense-1', values);
    expect(query.update).toHaveBeenCalledWith(row);
    expect(query.eq).toHaveBeenCalledWith('id', 'expense-1');
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  });

  it('throws when no row changed (deleted meanwhile or refused)', async () => {
    mockQueries({ data: [], error: null });

    await expect(updateExpense('expense-1', values)).rejects.toMatchObject({ code: '42501' });
  });
});

describe('deleteExpense', () => {
  it('sets deleted_at (soft delete)', async () => {
    const [query] = mockQueries({ data: [{ id: 'expense-1' }], error: null });

    await deleteExpense('expense-1');
    expect(query.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  });
});

describe('fetchOdometerNeighbors', () => {
  it('reads the closest reading on each side of the date, leaving the edited expense out', async () => {
    const [before, after] = mockQueries(
      {
        data: [{ expense_date: '2026-12-01', odometer_km: 120_000, odometer_is_approx: true }],
        error: null,
      },
      { data: [], error: null },
    );

    await expect(fetchOdometerNeighbors('car-1', '2026-12-05', 'expense-1')).resolves.toEqual({
      previous: { expenseDate: '2026-12-01', odometerKm: 120_000, isApprox: true },
      next: null,
    });
    expect(before.lt).toHaveBeenCalledWith('expense_date', '2026-12-05');
    expect(before.order).toHaveBeenCalledWith('expense_date', { ascending: false });
    expect(before.order).toHaveBeenCalledWith('odometer_km', { ascending: false });
    expect(before.neq).toHaveBeenCalledWith('id', 'expense-1');
    expect(after.gt).toHaveBeenCalledWith('expense_date', '2026-12-05');
    expect(after.order).toHaveBeenCalledWith('expense_date', { ascending: true });
    for (const query of [before, after]) {
      expect(query.not).toHaveBeenCalledWith('odometer_km', 'is', null);
      expect(query.is).toHaveBeenCalledWith('deleted_at', null);
      expect(query.limit).toHaveBeenCalledWith(1);
    }
  });

  it('compares a new expense with every other one', async () => {
    const [before] = mockQueries({ data: [], error: null }, { data: [], error: null });

    await fetchOdometerNeighbors('car-1', '2026-12-05');
    expect(before.neq).not.toHaveBeenCalled();
  });
});

describe('fetchLatestExpenses', () => {
  it("maps the newest expense of each of the car's categories", async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({
      data: [
        {
          id: 'expense-1',
          category_key: 'fuel',
          expense_date: '2026-12-05',
          odometer_km: 120_500,
          amount_minor: 200_050,
          bonus_minor: 30_000,
          is_free: false,
          currency: DEFAULT_CURRENCY,
        },
      ],
      error: null,
    });

    await expect(fetchLatestExpenses('car-1')).resolves.toEqual([
      {
        id: 'expense-1',
        categoryKey: 'fuel',
        expenseDate: '2026-12-05',
        odometerKm: 120_500,
        amountMinor: 200_050,
        bonusMinor: 30_000,
        isFree: false,
        currency: DEFAULT_CURRENCY,
      },
    ]);
    expect(supabase.rpc).toHaveBeenCalledWith('latest_expenses_by_category', {
      p_vehicle_id: 'car-1',
    });
  });
});

describe('fetchExpenseHistory', () => {
  const audit = {
    created_at: '2026-12-05T10:00:00Z',
    created_by: 'user-1',
    updated_at: '2026-12-06T09:00:00Z',
    updated_by: 'user-2',
  };
  const saved = (id) => ({
    id,
    currency: DEFAULT_CURRENCY,
    ...row,
    ...audit,
    driver: { display_name: 'member-a', is_active: true },
  });

  it('reads a page of 10, newest first, with the car and date filters', async () => {
    const [query] = mockQueries({ data: [saved('e-1')], error: null });

    const page = await fetchExpenseHistory(
      { vehicleId: 'car-1', from: '2026-11-12', to: '2026-12-11' },
      1,
    );

    expect(page).toEqual({
      expenses: [
        {
          id: 'e-1',
          currency: DEFAULT_CURRENCY,
          ...values,
          driverName: 'member-a',
          isDriverActive: true,
          createdAt: audit.created_at,
          createdBy: 'user-1',
          updatedAt: audit.updated_at,
          updatedBy: 'user-2',
          photoCount: 0,
        },
      ],
      hasMore: false,
    });
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
    expect(query.eq).toHaveBeenCalledWith('vehicle_id', 'car-1');
    expect(query.gte).toHaveBeenCalledWith('expense_date', '2026-11-12');
    expect(query.lte).toHaveBeenCalledWith('expense_date', '2026-12-11');
    expect(query.order).toHaveBeenNthCalledWith(1, 'expense_date', { ascending: false });
    expect(query.range).toHaveBeenCalledWith(10, 20);
  });

  it('skips missing filters and tells when there is a next page', async () => {
    const rows = Array.from({ length: 11 }, (_, index) => saved(`e-${index}`));
    const [query] = mockQueries({ data: rows, error: null });

    const page = await fetchExpenseHistory({ vehicleId: null, from: null, to: null }, 0);

    expect(page.expenses).toHaveLength(10);
    expect(page.hasMore).toBe(true);
    expect(query.eq).not.toHaveBeenCalled();
    expect(query.gte).not.toHaveBeenCalled();
    expect(query.lte).not.toHaveBeenCalled();
    expect(query.range).toHaveBeenCalledWith(0, 10);
  });
});

describe('fetchExpenseTotals', () => {
  it('calls expense_totals() with the filters and maps the rows', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({
      data: [
        {
          vehicle_id: 'car-1',
          year: 2026,
          category_key: 'fuel',
          currency: DEFAULT_CURRENCY,
          amount_minor: 150_000,
          bonus_minor: 25_000,
          entry_count: 3,
        },
      ],
      error: null,
    });

    await expect(
      fetchExpenseTotals({ vehicleId: null, from: '2026-01-01', to: '2026-12-11' }),
    ).resolves.toEqual([
      {
        vehicleId: 'car-1',
        year: 2026,
        categoryKey: 'fuel',
        currency: DEFAULT_CURRENCY,
        amountMinor: 150_000,
        bonusMinor: 25_000,
        entryCount: 3,
      },
    ]);
    expect(supabase.rpc).toHaveBeenCalledWith('expense_totals', {
      p_vehicle_id: null,
      p_from: '2026-01-01',
      p_to: '2026-12-11',
    });
  });
});

describe('fetchFuelFills', () => {
  it('reads the fill-ups of the car, deleted ones left out, and maps the rows', async () => {
    const row = {
      expense_date: '2026-12-05',
      odometer_km: 120_500,
      odometer_is_approx: true,
      fuel_type: 'lpg',
      quantity: '45.50',
      quantity_is_approx: false,
      is_full_tank: true,
    };
    const [query] = mockQueries({
      data: [row, { ...row, quantity: null, is_full_tank: null }],
      error: null,
    });

    const fill = {
      expenseDate: '2026-12-05',
      odometerKm: 120_500,
      odometerIsApprox: true,
      fuelType: 'lpg',
      quantity: 45.5,
      quantityIsApprox: false,
      isFullTank: true,
    };
    await expect(fetchFuelFills('car-1')).resolves.toEqual([
      fill,
      { ...fill, quantity: 0, quantityIsApprox: true, isFullTank: false },
    ]);
    expect(query.eq).toHaveBeenCalledWith('vehicle_id', 'car-1');
    expect(query.eq).toHaveBeenCalledWith('category_key', 'fuel');
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  });
});

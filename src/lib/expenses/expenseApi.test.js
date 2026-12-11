import { describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import {
  createExpense,
  deleteExpense,
  fetchExpense,
  fetchExpenseCategories,
  fetchLatestExpenses,
  fetchOdometerNeighbors,
  updateExpense,
} from './expenseApi.js';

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
      'order',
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
  amountKop: 200_050,
  odometerKm: 120_500,
  fuelType: 'lpg',
  quantity: 45.5,
  pricePerUnitKop: 4_599,
  isFullTank: true,
  description: null,
  driverMemberId: 'member-1',
};

const row = {
  vehicle_id: 'car-1',
  category_key: 'fuel',
  expense_date: '2026-12-05',
  amount_kop: 200_050,
  odometer_km: 120_500,
  fuel_type: 'lpg',
  quantity: 45.5,
  price_per_unit_kop: 4_599,
  is_full_tank: true,
  description: null,
  driver_member_id: 'member-1',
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
        currency: 'UAH',
        ...row,
        quantity: '45.50',
        driver: { display_name: 'Driver', is_active: false },
      },
      error: null,
    });

    await expect(fetchExpense('expense-1')).resolves.toEqual({
      id: 'expense-1',
      currency: 'UAH',
      ...values,
      driverName: 'Driver',
      isDriverActive: false,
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
      { data: [{ expense_date: '2026-12-01', odometer_km: 120_000 }], error: null },
      { data: [], error: null },
    );

    await expect(fetchOdometerNeighbors('car-1', '2026-12-05', 'expense-1')).resolves.toEqual({
      previous: { expenseDate: '2026-12-01', odometerKm: 120_000 },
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
          amount_kop: 200_050,
          currency: 'UAH',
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
        amountKop: 200_050,
        currency: 'UAH',
      },
    ]);
    expect(supabase.rpc).toHaveBeenCalledWith('latest_expenses_by_category', {
      p_vehicle_id: 'car-1',
    });
  });
});

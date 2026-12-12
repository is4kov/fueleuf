import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';
import { DEFAULT_CURRENCY } from '../../src/constants/expenses.js';

/**
 * Adds up expense rows the way `expense_totals()` should: per car, year and category.
 * @param {Array<{ vehicle_id: string, expense_date: string, category_key: string, amount_minor: number }>} rows
 * @returns {Record<string, { amount_minor: number, entry_count: number }>} keyed by "car|year|category"
 */
function sumByHand(rows) {
  const totals = {};
  for (const row of rows) {
    const key = `${row.vehicle_id}|${Number(row.expense_date.slice(0, 4))}|${row.category_key}`;
    totals[key] ??= { amount_minor: 0, entry_count: 0 };
    totals[key].amount_minor += row.amount_minor;
    totals[key].entry_count += 1;
  }
  return totals;
}

/** The function's rows in the same shape as {@link sumByHand}. */
function keyed(rows) {
  return Object.fromEntries(
    rows.map((row) => [
      `${row.vehicle_id}|${row.year}|${row.category_key}`,
      { amount_minor: row.amount_minor, entry_count: row.entry_count },
    ]),
  );
}

describe('expense_totals()', () => {
  let a;
  let b;
  /** A second car of family A. */
  let secondCarId;

  beforeAll(async () => {
    a = await createFamily('totals-a');
    b = await createFamily('totals-b');
    const admin = createAdminClient();
    secondCarId = must(
      await admin.rpc('create_vehicle', {
        p_family_id: a.family.id,
        p_name: 'car-b',
        p_make: null,
        p_model: null,
        p_year: null,
        p_plate: null,
        p_initial_odometer_km: 0,
        p_fuel_types: ['petrol'],
      }),
    );
    const entry = (vehicleId, date, category, amount) => ({
      family_id: a.family.id,
      vehicle_id: vehicleId,
      category_key: category,
      expense_date: date,
      amount_minor: amount,
      driver_member_id: a.members.member,
    });
    must(
      await admin
        .from('expenses')
        .insert([
          entry(a.vehicle.id, '2025-03-10', 'repair', 450_000),
          entry(a.vehicle.id, '2025-12-31', 'wash', 30_000),
          entry(a.vehicle.id, '2026-01-01', 'wash', 35_000),
          entry(a.vehicle.id, '2026-06-15', 'repair', 1_200_050),
          entry(secondCarId, '2026-06-15', 'parking', 5_000),
          entry(secondCarId, '2026-07-01', 'parking', 7_500),
        ]),
    );
    // A deleted entry never counts.
    const deleted = must(
      await admin
        .from('expenses')
        .insert(entry(secondCarId, '2026-07-02', 'parking', 999_999))
        .select('id')
        .single(),
    );
    must(
      await admin
        .from('expenses')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', deleted.id),
    );
  });

  afterAll(() => removeFamilies([a, b]));

  /** Family A's non-deleted expenses, read directly, optionally filtered like the function. */
  async function rowsOfA({ vehicleId, from, to } = {}) {
    let query = createAdminClient()
      .from('expenses')
      .select('vehicle_id, expense_date, category_key, amount_minor')
      .eq('family_id', a.family.id)
      .is('deleted_at', null);
    if (vehicleId) query = query.eq('vehicle_id', vehicleId);
    if (from) query = query.gte('expense_date', from);
    if (to) query = query.lte('expense_date', to);
    return must(await query);
  }

  it('totals match the records, per car, year and category, without deleted entries', async () => {
    const { data, error } = await a.as.member.rpc('expense_totals');

    expect(error).toBeNull();
    expect(keyed(data)).toEqual(sumByHand(await rowsOfA()));
    expect(keyed(data)[`${secondCarId}|2026|parking`]).toEqual({
      amount_minor: 12_500,
      entry_count: 2,
    });
    expect(data.every((row) => row.currency === DEFAULT_CURRENCY)).toBe(true);
  });

  it('filters by car', async () => {
    const { data, error } = await a.as.member.rpc('expense_totals', {
      p_vehicle_id: secondCarId,
    });

    expect(error).toBeNull();
    expect(keyed(data)).toEqual(sumByHand(await rowsOfA({ vehicleId: secondCarId })));
    expect(data.every((row) => row.vehicle_id === secondCarId)).toBe(true);
  });

  it('filters by date range, both ends included', async () => {
    const range = { from: '2025-12-31', to: '2026-06-15' };
    const { data, error } = await a.as.admin.rpc('expense_totals', {
      p_from: range.from,
      p_to: range.to,
    });

    expect(error).toBeNull();
    expect(keyed(data)).toEqual(sumByHand(await rowsOfA(range)));
    expect(keyed(data)[`${a.vehicle.id}|2025|wash`]).toEqual({
      amount_minor: 30_000,
      entry_count: 1,
    });
    expect(keyed(data)[`${a.vehicle.id}|2025|repair`]).toBeUndefined();
    expect(keyed(data)[`${secondCarId}|2026|parking`]).toEqual({
      amount_minor: 5_000,
      entry_count: 1,
    });
  });

  it('shows only the caller family and nothing to a deactivated member', async () => {
    const ofB = must(await b.as.member.rpc('expense_totals'));
    const ofInactive = must(await a.as.inactive.rpc('expense_totals'));

    expect(ofB).toEqual([
      expect.objectContaining({ vehicle_id: b.vehicle.id, amount_minor: b.expense.amount_minor }),
    ]);
    expect(ofInactive).toEqual([]);
  });

  it('is not available signed out', async () => {
    const { error } = await createPublicClient().rpc('expense_totals');

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});

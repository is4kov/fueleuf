import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';

describe('approximate odometer and fuel amounts', () => {
  let a;
  /** A fuel entry of family A's car, with the given overrides. */
  const fuel = (overrides = {}) => ({
    family_id: a.family.id,
    vehicle_id: a.vehicle.id,
    category_key: 'fuel',
    expense_date: '2025-06-01',
    amount_minor: 150_000,
    odometer_km: 101_000,
    fuel_type: 'petrol',
    quantity: 40,
    driver_member_id: a.members.member,
    ...overrides,
  });

  beforeAll(async () => {
    a = await createFamily('exp-approx');
  });

  afterAll(() => removeFamilies([a]));

  it('stores exact values by default', async () => {
    const row = must(
      await a.as.member
        .from('expenses')
        .insert(fuel())
        .select('odometer_is_approx, quantity_is_approx')
        .single(),
    );

    expect(row).toEqual({ odometer_is_approx: false, quantity_is_approx: false });
  });

  it('lets a member mark the odometer and the liters as rough, and change it later', async () => {
    const { id } = must(
      await a.as.member
        .from('expenses')
        .insert(fuel({ odometer_is_approx: true, quantity_is_approx: true }))
        .select('id')
        .single(),
    );

    const changed = must(
      await a.as.member
        .from('expenses')
        .update({ odometer_is_approx: false })
        .eq('id', id)
        .select('odometer_is_approx, quantity_is_approx'),
    );

    expect(changed).toEqual([{ odometer_is_approx: false, quantity_is_approx: true }]);
  });

  it('refuses a rough odometer without a reading', async () => {
    const { error } = await a.as.member.from('expenses').insert({
      family_id: a.family.id,
      vehicle_id: a.vehicle.id,
      category_key: 'repair',
      amount_minor: 10_000,
      odometer_is_approx: true,
      driver_member_id: a.members.member,
    });

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
    expect(error?.message).toContain('expenses_odometer_approx_needs_value');
  });

  it('refuses rough fuel on an entry without fuel', async () => {
    const { error } = await a.as.member.from('expenses').insert({
      family_id: a.family.id,
      vehicle_id: a.vehicle.id,
      category_key: 'wash',
      amount_minor: 10_000,
      quantity_is_approx: true,
      driver_member_id: a.members.member,
    });

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
    expect(error?.message).toContain('expenses_quantity_approx_needs_value');
  });

  it("the car page's latest entries say whether the odometer is rough", async () => {
    must(
      await a.as.member.from('expenses').insert({
        family_id: a.family.id,
        vehicle_id: a.vehicle.id,
        category_key: 'repair',
        expense_date: '2025-07-01',
        amount_minor: 20_000,
        odometer_km: 102_000,
        odometer_is_approx: true,
        driver_member_id: a.members.member,
      }),
    );

    const rows = must(
      await a.as.member.rpc('latest_expenses_by_category', { p_vehicle_id: a.vehicle.id }),
    );

    expect(rows.find((row) => row.category_key === 'repair')).toMatchObject({
      odometer_km: 102_000,
      odometer_is_approx: true,
    });
    expect(rows.find((row) => row.category_key === 'fuel')).toMatchObject({
      odometer_is_approx: false,
    });
  });
});

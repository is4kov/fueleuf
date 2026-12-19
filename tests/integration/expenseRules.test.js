import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAdminClient } from './supabaseClient.js';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';

describe('expenses of archived cars', () => {
  let a;
  /** A second car of family A, archived in `beforeAll`. */
  let archivedCarId;
  /** An expense of the archived car, added before it was archived. */
  let oldExpenseId;
  const repair = (vehicleId) => ({
    family_id: a.family.id,
    vehicle_id: vehicleId,
    category_key: 'repair',
    amount_minor: 120_000,
    driver_member_id: a.members.member,
  });

  beforeAll(async () => {
    a = await createFamily('exp-archived');
    const admin = createAdminClient();
    archivedCarId = must(
      await admin.rpc('create_vehicle', {
        p_family_id: a.family.id,
        p_name: 'car-s',
        p_make: null,
        p_model: null,
        p_year: null,
        p_plate: null,
        p_initial_odometer_km: 0,
        p_fuel_types: ['petrol'],
      }),
    );
    oldExpenseId = must(
      await admin
        .from('expenses')
        // Added by the member, who may still change it within 24 hours (#39).
        .insert({ ...repair(archivedCarId), created_by: a.userIds.member })
        .select('id')
        .single(),
    ).id;
    must(await admin.from('vehicles').update({ is_archived: true }).eq('id', archivedCarId));
  });

  afterAll(() => removeFamilies([a]));

  it('refuses a new expense for an archived car', async () => {
    const { error } = await a.as.member.from('expenses').insert(repair(archivedCarId));

    expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
    expect(error?.hint).toBe('vehicle_archived');
  });

  it('refuses moving an expense onto an archived car', async () => {
    const { error } = await a.as.member
      .from('expenses')
      .update({
        vehicle_id: archivedCarId,
        category_key: 'repair',
        fuel_type: null,
        quantity: null,
        price_per_unit_minor: null,
        is_full_tank: null,
      })
      .eq('id', a.expense.id);

    expect(error?.hint).toBe('vehicle_archived');
  });

  it('still lets members fix and delete the old expenses of an archived car', async () => {
    const edit = await a.as.member
      .from('expenses')
      .update({ amount_minor: 130_000, vehicle_id: archivedCarId })
      .eq('id', oldExpenseId)
      .select('amount_minor');
    const remove = await a.as.member
      .from('expenses')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', oldExpenseId)
      .select('id');

    expect(edit.error).toBeNull();
    expect(edit.data).toEqual([{ amount_minor: 130_000 }]);
    expect(remove.error).toBeNull();
    expect(remove.data).toHaveLength(1);
  });
});

describe('latest_expenses_by_category()', () => {
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('exp-latest-a');
    b = await createFamily('exp-latest-b');
    const admin = createAdminClient();
    const base = {
      family_id: a.family.id,
      vehicle_id: a.vehicle.id,
      driver_member_id: a.members.admin,
    };
    must(
      await admin.from('expenses').insert([
        { ...base, category_key: 'repair', expense_date: '2026-10-01', amount_minor: 100 },
        { ...base, category_key: 'repair', expense_date: '2026-11-01', amount_minor: 200 },
        {
          ...base,
          category_key: 'repair',
          expense_date: '2026-11-20',
          amount_minor: 300,
          deleted_at: new Date().toISOString(),
        },
      ]),
    );
  });

  afterAll(() => removeFamilies([a, b]));

  it('returns the newest entry of each category, skipping deleted ones', async () => {
    const { data, error } = await a.as.member.rpc('latest_expenses_by_category', {
      p_vehicle_id: a.vehicle.id,
    });

    expect(error).toBeNull();
    const byCategory = Object.fromEntries(data.map((row) => [row.category_key, row]));
    expect(Object.keys(byCategory).sort()).toEqual(['fuel', 'repair']);
    expect(byCategory.repair).toMatchObject({ expense_date: '2026-11-01', amount_minor: 200 });
    expect(byCategory.fuel.id).toBe(a.expense.id);
  });

  it("shows nothing of another family's car", async () => {
    const { data, error } = await b.as.member.rpc('latest_expenses_by_category', {
      p_vehicle_id: a.vehicle.id,
    });

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});

describe('expense date and fuel odometer', () => {
  let a;
  /** A valid repair of family A dated `date`. */
  const repair = (date) => ({
    family_id: a.family.id,
    vehicle_id: a.vehicle.id,
    category_key: 'repair',
    expense_date: date,
    amount_minor: 10_000,
    driver_member_id: a.members.member,
  });
  /** An ISO date `days` from today in Kyiv. */
  const kyivDate = (days) => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };

  beforeAll(async () => {
    a = await createFamily('exp-dates');
  });

  afterAll(() => removeFamilies([a]));

  it('takes today and past dates in Kyiv, refuses future ones', async () => {
    const today = await a.as.member.from('expenses').insert(repair(kyivDate(0)));
    const tomorrow = await a.as.member.from('expenses').insert(repair(kyivDate(1)));
    const moved = await a.as.member
      .from('expenses')
      .update({ expense_date: kyivDate(2) })
      .eq('id', a.expense.id);

    expect(today.error).toBeNull();
    expect(tomorrow.error?.hint).toBe('expense_date_in_future');
    expect(moved.error?.hint).toBe('expense_date_in_future');
  });

  it('refuses a fuel expense without the odometer', async () => {
    const { error } = await a.as.member.from('expenses').insert({
      ...repair(kyivDate(0)),
      category_key: 'fuel',
      fuel_type: 'petrol',
      quantity: 30,
    });

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
  });
});

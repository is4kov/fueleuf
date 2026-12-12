import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createPublicClient } from './supabaseClient.js';
import { DEFAULT_CURRENCY } from '../../src/constants/expenses.js';

describe('expenses RLS', () => {
  let a;
  let b;
  /** A valid fuel expense for family A, filled by a member. */
  let fuelExpense;

  beforeAll(async () => {
    a = await createFamily('exp-a');
    b = await createFamily('exp-b');
    fuelExpense = () => ({
      family_id: a.family.id,
      vehicle_id: a.vehicle.id,
      category_key: 'fuel',
      expense_date: '2026-12-01',
      amount_minor: 200_000,
      odometer_km: 100_500,
      fuel_type: 'petrol',
      quantity: 35.5,
      price_per_unit_minor: 5_634,
      is_full_tank: false,
      driver_member_id: a.members.admin,
    });
  });

  afterAll(() => removeFamilies([a, b]));

  it('a member sees only the expenses of their own family', async () => {
    const { data, error } = await a.as.member.from('expenses').select('id');

    expect(error).toBeNull();
    expect(data).toEqual([{ id: a.expense.id }]);
  });

  it('a deactivated member sees no expenses and cannot add one', async () => {
    const read = await a.as.inactive.from('expenses').select('id');
    const insert = await a.as.inactive.from('expenses').insert(fuelExpense());

    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);
    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('a signed-out user cannot read expenses or categories', async () => {
    const anon = createPublicClient();

    expect((await anon.from('expenses').select('id')).error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect((await anon.from('expense_categories').select('key')).error?.code).toBe(
      PG.INSUFFICIENT_PRIVILEGE,
    );
  });

  it('a signed-in user reads the category keys', async () => {
    const { data, error } = await a.as.member.from('expense_categories').select('key');

    expect(error).toBeNull();
    expect(data.map((row) => row.key)).toContain('fuel');
  });

  it('lists tires and wheels right after maintenance', async () => {
    const keys = must(
      await a.as.member.from('expense_categories').select('key').order('sort_order'),
    ).map((row) => row.key);

    expect(keys.indexOf('tires_wheels')).toBe(keys.indexOf('maintenance') + 1);
  });

  it('a member adds a tires and wheels expense', async () => {
    const row = must(
      await a.as.member
        .from('expenses')
        .insert({
          family_id: a.family.id,
          vehicle_id: a.vehicle.id,
          category_key: 'tires_wheels',
          expense_date: '2025-10-20',
          amount_minor: 240_000,
          driver_member_id: a.members.member,
        })
        .select('category_key')
        .single(),
    );

    expect(row.category_key).toBe('tires_wheels');
  });

  it('a member adds a fuel expense with an id made on the phone, for another driver', async () => {
    const id = randomUUID();
    const { data, error } = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), id })
      .select('id, currency, created_by, updated_by, driver_member_id')
      .single();

    expect(error).toBeNull();
    expect(data).toEqual({
      id,
      currency: DEFAULT_CURRENCY,
      created_by: a.userIds.member,
      updated_by: a.userIds.member,
      driver_member_id: a.members.admin,
    });
  });

  it('a member adds a repair without fuel fields', async () => {
    const { error } = await a.as.member.from('expenses').insert({
      family_id: a.family.id,
      vehicle_id: a.vehicle.id,
      category_key: 'repair',
      amount_minor: 350_000,
      description: 'note-a',
      driver_member_id: a.members.member,
    });

    expect(error).toBeNull();
  });

  it('the app cannot set the audit columns', async () => {
    const { error } = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), created_by: b.userIds.admin });

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('an expense stays inside one family: car, driver and fuel are checked', async () => {
    const otherFamily = await a.as.member.from('expenses').insert({
      ...fuelExpense(),
      family_id: b.family.id,
      vehicle_id: b.vehicle.id,
      driver_member_id: b.members.member,
    });
    const otherCar = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), vehicle_id: b.vehicle.id });
    const otherDriver = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), driver_member_id: b.members.member });
    const fuelTheCarDoesNotTake = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), fuel_type: 'diesel' });

    expect(otherFamily.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(otherCar.error?.code).toBe(PG.FOREIGN_KEY_VIOLATION);
    expect(otherDriver.error?.code).toBe(PG.FOREIGN_KEY_VIOLATION);
    expect(fuelTheCarDoesNotTake.error?.code).toBe(PG.FOREIGN_KEY_VIOLATION);
  });

  it('only UAH is accepted', async () => {
    const { error } = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), currency: 'USD' });

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
  });

  it('fuel fields belong to fuel expenses only', async () => {
    const fuelWithoutType = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), fuel_type: null });
    const repairWithLiters = await a.as.member
      .from('expenses')
      .insert({ ...fuelExpense(), category_key: 'repair', fuel_type: null });

    expect(fuelWithoutType.error?.code).toBe(PG.CHECK_VIOLATION);
    expect(repairWithLiters.error?.code).toBe(PG.CHECK_VIOLATION);
  });

  it('a member edits an expense entered by someone else', async () => {
    const { data, error } = await a.as.member
      .from('expenses')
      .update({ amount_minor: 151_000 })
      .eq('id', a.expense.id)
      .select('amount_minor, updated_by');

    expect(error).toBeNull();
    expect(data).toEqual([{ amount_minor: 151_000, updated_by: a.userIds.member }]);
  });

  it('soft delete is stamped by the server and a restore clears it', async () => {
    const before = Date.now();
    const softDelete = await a.as.member
      .from('expenses')
      .update({ deleted_at: '2001-01-01T00:00:00Z' })
      .eq('id', a.expense.id)
      .select('deleted_at, deleted_by')
      .single();
    const restore = await a.as.admin
      .from('expenses')
      .update({ deleted_at: null })
      .eq('id', a.expense.id)
      .select('deleted_at, deleted_by');

    expect(softDelete.error).toBeNull();
    expect(softDelete.data.deleted_by).toBe(a.userIds.member);
    // The client sent a date in 2001; the server stored its own clock instead.
    expect(new Date(softDelete.data.deleted_at).getTime()).toBeGreaterThan(before - 60_000);
    expect(restore.error).toBeNull();
    expect(restore.data).toEqual([{ deleted_at: null, deleted_by: null }]);
  });

  it("a member cannot change another family's expenses", async () => {
    const { data, error } = await a.as.member
      .from('expenses')
      .update({ amount_minor: 1 })
      .eq('id', b.expense.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('expenses never move to another family and are never hard-deleted', async () => {
    const move = await a.as.admin
      .from('expenses')
      .update({ family_id: b.family.id })
      .eq('id', a.expense.id);
    const remove = await a.as.admin.from('expenses').delete().eq('id', a.expense.id);

    expect(move.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(remove.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});

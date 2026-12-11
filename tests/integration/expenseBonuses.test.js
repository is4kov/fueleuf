import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';

describe('fuel paid with bonuses', () => {
  let a;
  /** A fuel entry of family A's car, `money` and `bonus` in minor units (bonus null = none). */
  const fuel = (money, bonus, date = '2026-05-10') => ({
    family_id: a.family.id,
    vehicle_id: a.vehicle.id,
    category_key: 'fuel',
    expense_date: date,
    amount_minor: money,
    bonus_minor: bonus,
    odometer_km: 101_000,
    fuel_type: 'petrol',
    quantity: 40,
    driver_member_id: a.members.member,
  });

  beforeAll(async () => {
    a = await createFamily('exp-bonus');
  });

  afterAll(() => removeFamilies([a]));

  it('saves a fill-up paid partly with bonuses', async () => {
    const row = must(
      await a.as.member
        .from('expenses')
        .insert(fuel(180_000, 20_000))
        .select('amount_minor, bonus_minor')
        .single(),
    );

    expect(row).toEqual({ amount_minor: 180_000, bonus_minor: 20_000 });
  });

  it('saves a fill-up paid fully with bonuses (0 money)', async () => {
    const row = must(
      await a.as.member.from('expenses').insert(fuel(0, 200_000)).select('amount_minor').single(),
    );

    expect(row.amount_minor).toBe(0);
  });

  it('refuses 0 money without bonuses', async () => {
    const { error } = await a.as.member.from('expenses').insert(fuel(0, null));

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
    expect(error?.message).toContain('expenses_paid_positive');
  });

  it('refuses negative money, and bonuses of 0 or less', async () => {
    const negativeMoney = await a.as.member.from('expenses').insert(fuel(-1, 200_000));
    const zeroBonus = await a.as.member.from('expenses').insert(fuel(100_000, 0));

    expect(negativeMoney.error?.message).toContain('expenses_amount_minor_non_negative');
    expect(zeroBonus.error?.message).toContain('expenses_bonus_minor_positive');
  });

  it('refuses bonuses on other categories', async () => {
    const { error } = await a.as.member.from('expenses').insert({
      family_id: a.family.id,
      vehicle_id: a.vehicle.id,
      category_key: 'wash',
      amount_minor: 10_000,
      bonus_minor: 5_000,
      driver_member_id: a.members.member,
    });

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
    expect(error?.message).toContain('expenses_bonus_fuel_only');
  });

  it('lets a member add and remove bonuses on an existing entry', async () => {
    const { id } = must(
      await a.as.member.from('expenses').insert(fuel(150_000, null)).select('id').single(),
    );

    const added = must(
      await a.as.member
        .from('expenses')
        .update({ amount_minor: 100_000, bonus_minor: 50_000 })
        .eq('id', id)
        .select('amount_minor, bonus_minor'),
    );
    const removed = must(
      await a.as.member
        .from('expenses')
        .update({ amount_minor: 150_000, bonus_minor: null })
        .eq('id', id)
        .select('bonus_minor'),
    );

    expect(added).toEqual([{ amount_minor: 100_000, bonus_minor: 50_000 }]);
    expect(removed).toEqual([{ bonus_minor: null }]);
  });

  it('totals sum money and bonuses separately', async () => {
    const date = '2024-02-02';
    must(
      await a.as.member
        .from('expenses')
        .insert([fuel(100_000, 30_000, date), fuel(0, 70_000, date), fuel(50_000, null, date)]),
    );

    const rows = must(await a.as.member.rpc('expense_totals', { p_from: date, p_to: date }));

    expect(rows).toEqual([
      expect.objectContaining({
        vehicle_id: a.vehicle.id,
        category_key: 'fuel',
        amount_minor: 150_000,
        bonus_minor: 100_000,
        entry_count: 3,
      }),
    ]);
  });

  it("the car page's latest entries carry the bonuses", async () => {
    // The fixture's fill-up is dated today, so it would be the newest: take it out of the way.
    must(
      await a.as.member
        .from('expenses')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', a.expense.id),
    );
    must(await a.as.member.from('expenses').insert(fuel(0, 90_000, '2026-11-30')));

    const rows = must(
      await a.as.member.rpc('latest_expenses_by_category', { p_vehicle_id: a.vehicle.id }),
    );

    expect(rows.find((row) => row.category_key === 'fuel')).toMatchObject({
      expense_date: '2026-11-30',
      amount_minor: 0,
      bonus_minor: 90_000,
    });
  });

  it('totals show 0 bonuses when none were used', async () => {
    const date = '2024-03-03';
    must(
      await a.as.member.from('expenses').insert({
        family_id: a.family.id,
        vehicle_id: a.vehicle.id,
        category_key: 'repair',
        expense_date: date,
        amount_minor: 40_000,
        driver_member_id: a.members.member,
      }),
    );

    const rows = must(await a.as.member.rpc('expense_totals', { p_from: date, p_to: date }));

    expect(rows).toEqual([
      expect.objectContaining({ category_key: 'repair', amount_minor: 40_000, bonus_minor: 0 }),
    ]);
  });
});

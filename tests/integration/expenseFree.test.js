import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';

describe('free expenses', () => {
  let a;
  /** A repair of family A's car, with the given overrides. */
  const repair = (overrides = {}) => ({
    family_id: a.family.id,
    vehicle_id: a.vehicle.id,
    category_key: 'repair',
    expense_date: '2025-04-01',
    amount_minor: 0,
    is_free: true,
    driver_member_id: a.members.member,
    ...overrides,
  });

  beforeAll(async () => {
    a = await createFamily('exp-free');
  });

  afterAll(() => removeFamilies([a]));

  it('saves a free entry with 0 money, and entries are not free by default', async () => {
    const free = must(
      await a.as.member.from('expenses').insert(repair()).select('amount_minor, is_free').single(),
    );
    const paid = must(
      await a.as.member
        .from('expenses')
        .insert({ ...repair({ amount_minor: 50_000 }), is_free: undefined })
        .select('is_free')
        .single(),
    );

    expect(free).toEqual({ amount_minor: 0, is_free: true });
    expect(paid.is_free).toBe(false);
  });

  it('still refuses 0 money that is not marked free', async () => {
    const { error } = await a.as.member.from('expenses').insert(repair({ is_free: false }));

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
    expect(error?.message).toContain('expenses_paid_positive');
  });

  it('refuses a free entry with money or bonuses', async () => {
    const withMoney = await a.as.member.from('expenses').insert(repair({ amount_minor: 100 }));
    const withBonus = await a.as.member.from('expenses').insert(
      repair({
        category_key: 'fuel',
        bonus_minor: 10_000,
        odometer_km: 101_000,
        fuel_type: 'petrol',
        quantity: 10,
      }),
    );

    expect(withMoney.error?.message).toContain('expenses_free_has_no_payment');
    expect(withBonus.error?.message).toContain('expenses_free_has_no_payment');
  });

  it('lets a member turn a free entry into a paid one', async () => {
    const { id } = must(await a.as.member.from('expenses').insert(repair()).select('id').single());

    const changed = must(
      await a.as.member
        .from('expenses')
        .update({ is_free: false, amount_minor: 75_000 })
        .eq('id', id)
        .select('amount_minor, is_free'),
    );

    expect(changed).toEqual([{ amount_minor: 75_000, is_free: false }]);
  });

  it('counts a free entry in the totals, adding nothing', async () => {
    const date = '2024-05-05';
    must(
      await a.as.member
        .from('expenses')
        .insert([
          repair({ expense_date: date }),
          repair({ expense_date: date, amount_minor: 20_000, is_free: false }),
        ]),
    );

    const rows = must(await a.as.member.rpc('expense_totals', { p_from: date, p_to: date }));

    expect(rows).toEqual([
      expect.objectContaining({ category_key: 'repair', amount_minor: 20_000, entry_count: 2 }),
    ]);
  });

  it("the car page's latest entries say whether it was free", async () => {
    must(
      await a.as.member
        .from('expenses')
        .insert(repair({ category_key: 'wash', expense_date: '2025-08-08' })),
    );

    const rows = must(
      await a.as.member.rpc('latest_expenses_by_category', { p_vehicle_id: a.vehicle.id }),
    );

    expect(rows.find((row) => row.category_key === 'wash')).toMatchObject({
      amount_minor: 0,
      is_free: true,
    });
    expect(rows.find((row) => row.category_key === 'fuel')).toMatchObject({ is_free: false });
  });
});

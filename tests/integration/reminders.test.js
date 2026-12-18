import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

describe('service reminders', () => {
  let a;
  let b;

  /** A maintenance entry of family A's car with a reminder, with the given overrides. */
  const service = (overrides = {}) => ({
    family_id: a.family.id,
    vehicle_id: a.vehicle.id,
    category_key: 'maintenance',
    expense_date: '2025-04-01',
    amount_minor: 100_000,
    odometer_km: 100_000,
    driver_member_id: a.members.member,
    remind_after_months: 12,
    remind_after_km: 10_000,
    ...overrides,
  });
  /** Adds an expense as family A's member and returns its id. */
  const add = async (overrides) =>
    must(await a.as.member.from('expenses').insert(service(overrides)).select('id').single()).id;
  const open = async (client = a.as.member) => must(await client.rpc('open_reminders'));
  const openIds = async (client) => (await open(client)).map((row) => row.expense_id);
  /** Changes an expense as family A's member and returns the reminder columns. */
  const change = async (id, values) =>
    must(
      await a.as.member
        .from('expenses')
        .update(values)
        .eq('id', id)
        .select('remind_after_months, reminder_dismissed_at')
        .single(),
    );
  const DISMISS = { reminder_dismissed_at: '2020-01-01T00:00:00Z' };

  beforeAll(async () => {
    a = await createFamily('rem-a');
    b = await createFamily('rem-b');
  });

  beforeEach(async () => {
    const admin = createAdminClient();
    must(
      await admin.from('expenses').delete().eq('family_id', a.family.id).neq('id', a.expense.id),
    );
    must(await admin.from('vehicles').update({ is_archived: false }).eq('id', a.vehicle.id));
  });

  afterAll(() => removeFamilies([a, b]));

  it('returns a reminder with the highest odometer reading of the car', async () => {
    const id = await add();

    expect(await open()).toEqual([
      {
        expense_id: id,
        vehicle_id: a.vehicle.id,
        vehicle_name: a.vehicle.name,
        category_key: 'maintenance',
        expense_date: '2025-04-01',
        odometer_km: 100_000,
        remind_after_months: 12,
        remind_after_km: 10_000,
        current_odometer_km: a.expense.odometer_km,
      },
    ]);
  });

  it('a newer entry of the same car and category clears it; deleting that entry restores it', async () => {
    const id = await add();
    const newer = await add({
      expense_date: '2025-05-01',
      remind_after_months: null,
      remind_after_km: null,
    });
    expect(await openIds()).toEqual([]);

    must(
      await a.as.member
        .from('expenses')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', newer),
    );
    expect(await openIds()).toEqual([id]);
  });

  it('an older entry or another category does not clear it', async () => {
    const id = await add();
    await add({ expense_date: '2025-01-01', remind_after_months: null, remind_after_km: null });
    await add({
      category_key: 'repair',
      expense_date: '2025-06-01',
      remind_after_months: null,
      remind_after_km: null,
    });

    expect(await openIds()).toEqual([id]);
  });

  it('leaves out archived cars', async () => {
    await add();
    must(await a.as.admin.from('vehicles').update({ is_archived: true }).eq('id', a.vehicle.id));

    expect(await openIds()).toEqual([]);
  });

  it('any member dismisses it for the family, stamped with the server time', async () => {
    const id = await add();
    const changed = await change(id, DISMISS);

    expect(new Date(changed.reminder_dismissed_at).getFullYear()).toBeGreaterThan(2020);
    expect(await openIds()).toEqual([]);
    expect(await openIds(a.as.admin)).toEqual([]);
  });

  it('changing the reminder turns it on again; other edits keep it dismissed', async () => {
    const id = await add();
    await change(id, DISMISS);

    expect((await change(id, { amount_minor: 200_000 })).reminder_dismissed_at).not.toBeNull();
    expect((await change(id, { remind_after_months: 6 })).reminder_dismissed_at).toBeNull();
    expect(await openIds()).toEqual([id]);
  });

  it('removing a dismissed reminder is allowed', async () => {
    const id = await add();
    await change(id, DISMISS);

    expect(await change(id, { remind_after_months: null, remind_after_km: null })).toEqual({
      remind_after_months: null,
      reminder_dismissed_at: null,
    });
  });

  it.each([
    ['expenses_remind_after_months_range', { remind_after_months: 0 }],
    ['expenses_remind_after_months_range', { remind_after_months: 121 }],
    ['expenses_remind_after_km_range', { remind_after_km: 0 }],
    ['expenses_remind_after_km_range', { remind_after_km: 500_001 }],
    ['expenses_remind_after_km_needs_odometer', { odometer_km: null }],
    [
      'expenses_reminder_not_fuel',
      { category_key: 'fuel', fuel_type: 'petrol', quantity: 10, is_full_tank: false },
    ],
  ])('refuses wrong values (%s)', async (constraint, overrides) => {
    const { error } = await a.as.member.from('expenses').insert(service(overrides));

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
    expect(error?.message).toContain(constraint);
  });

  it('other families, former members and signed-out users do not see or dismiss it', async () => {
    const id = await add();

    expect(await openIds(b.as.admin)).toEqual([]);
    expect(await openIds(a.as.inactive)).toEqual([]);
    const signedOut = await createPublicClient().rpc('open_reminders');
    expect(signedOut.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);

    for (const client of [b.as.admin, a.as.inactive]) {
      const changed = must(await client.from('expenses').update(DISMISS).eq('id', id).select('id'));
      expect(changed).toEqual([]);
    }
    expect(await openIds()).toEqual([id]);
  });
});

describe('reminder settings', () => {
  let a;
  let b;
  /** Changes a family's settings and returns the changed rows or the error. */
  const save = (client, familyId, values) =>
    client
      .from('families')
      .update(values)
      .eq('id', familyId)
      .select('reminder_lead_days, reminder_lead_km');

  beforeAll(async () => {
    a = await createFamily('rem-set-a');
    b = await createFamily('rem-set-b');
  });

  afterAll(() => removeFamilies([a, b]));

  it('start at 7 days and 500 km', () => {
    expect(a.family).toMatchObject({ reminder_lead_days: 7, reminder_lead_km: 500 });
  });

  it('the admin changes them and every member reads them', async () => {
    must(await save(a.as.admin, a.family.id, { reminder_lead_days: 30, reminder_lead_km: 50 }));

    const rows = must(
      await a.as.member.from('families').select('reminder_lead_days, reminder_lead_km'),
    );
    expect(rows).toEqual([{ reminder_lead_days: 30, reminder_lead_km: 50 }]);
  });

  it('a member or another family cannot change them', async () => {
    expect(must(await save(a.as.member, a.family.id, { reminder_lead_days: 2 }))).toEqual([]);
    expect(must(await save(b.as.admin, a.family.id, { reminder_lead_days: 2 }))).toEqual([]);
  });

  it('accepts only the offered values', async () => {
    const days = await save(a.as.admin, a.family.id, { reminder_lead_days: 3 });
    const km = await save(a.as.admin, a.family.id, { reminder_lead_km: 300 });

    expect(days.error?.message).toContain('families_reminder_lead_days_allowed');
    expect(km.error?.message).toContain('families_reminder_lead_km_allowed');
  });
});

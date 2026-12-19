import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';

describe('expense location', () => {
  let a;
  let b;
  /** A repair of family A's car, with the given overrides. */
  const repair = (overrides = {}) => ({
    family_id: a.family.id,
    vehicle_id: a.vehicle.id,
    category_key: 'repair',
    expense_date: '2025-05-01',
    amount_minor: 10_000,
    driver_member_id: a.members.member,
    ...overrides,
  });

  beforeAll(async () => {
    a = await createFamily('exp-loc-a');
    b = await createFamily('exp-loc-b');
  });

  afterAll(() => removeFamilies([a, b]));

  it('has no location by default', async () => {
    const row = must(
      await a.as.member.from('expenses').insert(repair()).select('latitude, longitude').single(),
    );

    expect(row).toEqual({ latitude: null, longitude: null });
  });

  it('stores a point rounded to five decimals, and lets the author change and clear it', async () => {
    const { id, latitude, longitude } = must(
      await a.as.member
        .from('expenses')
        .insert(repair({ latitude: 10.1234567, longitude: -20.7654321 }))
        .select('id, latitude, longitude')
        .single(),
    );
    expect(Number(latitude)).toBe(10.12346);
    expect(Number(longitude)).toBe(-20.76543);

    const moved = must(
      await a.as.member
        .from('expenses')
        .update({ latitude: 11, longitude: 21 })
        .eq('id', id)
        .select('latitude, longitude'),
    );
    expect(moved.map((r) => [Number(r.latitude), Number(r.longitude)])).toEqual([[11, 21]]);

    const cleared = must(
      await a.as.member
        .from('expenses')
        .update({ latitude: null, longitude: null })
        .eq('id', id)
        .select('latitude, longitude'),
    );
    expect(cleared).toEqual([{ latitude: null, longitude: null }]);
  });

  it('refuses half a point', async () => {
    const { error } = await a.as.member.from('expenses').insert(repair({ latitude: 10 }));

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
    expect(error?.message).toContain('expenses_location_both_or_none');
  });

  it('refuses a latitude or longitude out of range', async () => {
    const lat = await a.as.member.from('expenses').insert(repair({ latitude: 90.5, longitude: 0 }));
    const lng = await a.as.member
      .from('expenses')
      .insert(repair({ latitude: 0, longitude: -180.5 }));

    expect(lat.error?.code).toBe(PG.CHECK_VIOLATION);
    expect(lat.error?.message).toContain('expenses_latitude_range');
    expect(lng.error?.code).toBe(PG.CHECK_VIOLATION);
    expect(lng.error?.message).toContain('expenses_longitude_range');
  });

  it('hides the location from another family', async () => {
    const { id } = must(
      await a.as.member
        .from('expenses')
        .insert(repair({ latitude: 12, longitude: 22 }))
        .select('id')
        .single(),
    );

    const seen = must(await b.as.member.from('expenses').select('latitude').eq('id', id));
    const changed = must(
      await b.as.member.from('expenses').update({ latitude: 13 }).eq('id', id).select('id'),
    );

    expect(seen).toEqual([]);
    expect(changed).toEqual([]);
  });
});

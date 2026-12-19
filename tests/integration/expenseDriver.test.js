import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient } from './supabaseClient.js';

const DRIVER_HINT = 'driver_not_on_car';

describe('an expense driver drives its car (#57)', () => {
  const service = createAdminClient();
  let a;
  let b;
  /** A car of family a that only the admin drives. */
  let adminCar;

  beforeAll(async () => {
    a = await createFamily('exdrv-a');
    b = await createFamily('exdrv-b');
    adminCar = must(
      await a.as.admin.rpc('create_vehicle', {
        p_family_id: a.family.id,
        p_name: 'car-admin',
        p_make: null,
        p_model: null,
        p_year: null,
        p_plate: null,
        p_initial_odometer_km: 0,
        p_fuel_types: ['petrol'],
        p_driver_member_ids: [a.members.admin],
      }),
    );
  });

  afterAll(() => removeFamilies([a, b]));

  /** Adds a maintenance entry of family a as the given client. */
  const add = (client, overrides = {}) =>
    client
      .from('expenses')
      .insert({
        family_id: a.family.id,
        vehicle_id: a.vehicle.id,
        category_key: 'maintenance',
        amount_minor: 10_000,
        driver_member_id: a.members.member,
        ...overrides,
      })
      .select('id')
      .single();

  /** Changes an entry of family a as the given client. */
  const change = (client, id, values) =>
    client.from('expenses').update(values).eq('id', id).select('id');

  const expectRefused = ({ error }) => {
    expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
    expect(error?.hint).toBe(DRIVER_HINT);
  };

  it('lets a member add an entry for themselves or another driver of the car', async () => {
    must(await add(a.as.member));
    must(await add(a.as.member, { driver_member_id: a.members.admin }));
  });

  it('refuses a driver who does not drive the car, even for the admin and scripts', async () => {
    expectRefused(await add(a.as.member, { vehicle_id: adminCar }));
    expectRefused(await add(a.as.admin, { vehicle_id: adminCar }));
    expectRefused(await add(service, { vehicle_id: adminCar }));
    must(await add(a.as.member, { vehicle_id: adminCar, driver_member_id: a.members.admin }));
  });

  it('refuses a removed member or a member of another family', async () => {
    expectRefused(await add(a.as.admin, { driver_member_id: a.members.inactive }));
    const other = await add(service, { driver_member_id: b.members.member });
    expect(other.error).not.toBeNull();
  });

  it('refuses changing the driver or the car to a pair that does not match', async () => {
    const { id } = must(await add(a.as.member));

    expectRefused(await change(a.as.member, id, { vehicle_id: adminCar }));
    expectRefused(await change(a.as.member, id, { driver_member_id: a.members.inactive }));
    expect(
      must(
        await change(a.as.member, id, { vehicle_id: adminCar, driver_member_id: a.members.admin }),
      ),
    ).toEqual([{ id }]);
  });

  it('keeps an older entry editable when its driver no longer drives the car', async () => {
    const { id } = must(await add(a.as.member));
    must(
      await a.as.admin.rpc('update_vehicle', {
        p_vehicle_id: a.vehicle.id,
        p_name: a.vehicle.name,
        p_make: null,
        p_model: null,
        p_year: null,
        p_plate: null,
        p_initial_odometer_km: a.vehicle.initial_odometer_km,
        p_fuel_types: ['petrol', 'lpg'],
        p_driver_member_ids: [a.members.admin],
      }),
    );

    expect(must(await change(a.as.member, id, { description: 'note-a' }))).toEqual([{ id }]);
    expect(must(await change(a.as.admin, id, { deleted_at: new Date().toISOString() }))).toEqual([
      { id },
    ]);
    expectRefused(await add(a.as.member));
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, PG, removeFamilies } from './fixtures.js';
import { createPublicClient } from './supabaseClient.js';

describe('vehicles and vehicle_fuel_types RLS', () => {
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('car-a');
    b = await createFamily('car-b');
  });

  afterAll(() => removeFamilies([a, b]));

  it('a member sees only the cars and fuels of their own family', async () => {
    const cars = await a.as.member.from('vehicles').select('id');
    const fuels = await a.as.member.from('vehicle_fuel_types').select('vehicle_id, fuel_type');

    expect(cars.error).toBeNull();
    expect(cars.data).toEqual([{ id: a.vehicle.id }]);
    expect(fuels.error).toBeNull();
    expect(fuels.data.map((row) => row.vehicle_id)).toEqual([a.vehicle.id, a.vehicle.id]);
  });

  it('a deactivated member sees no cars', async () => {
    const { data, error } = await a.as.inactive.from('vehicles').select('id');

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('a signed-out user cannot read cars, fuels or fuel keys', async () => {
    const anon = createPublicClient();

    expect((await anon.from('vehicles').select('id')).error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect((await anon.from('vehicle_fuel_types').select('fuel_type')).error?.code).toBe(
      PG.INSUFFICIENT_PRIVILEGE,
    );
    expect((await anon.from('fuel_types').select('key')).error?.code).toBe(
      PG.INSUFFICIENT_PRIVILEGE,
    );
  });

  it('a signed-in user reads the fuel keys', async () => {
    const { data, error } = await a.as.member.from('fuel_types').select('key').order('sort_order');

    expect(error).toBeNull();
    expect(data.map((row) => row.key)).toEqual(['petrol', 'diesel', 'lpg', 'cng', 'electric']);
  });

  it('the admin edits and archives a car directly', async () => {
    const archived = await a.as.admin
      .from('vehicles')
      .update({ name: 'Renamed', is_archived: true })
      .eq('id', a.vehicle.id)
      .select('name, is_archived, updated_by');
    const restored = await a.as.admin
      .from('vehicles')
      .update({ is_archived: false })
      .eq('id', a.vehicle.id)
      .select('is_archived');

    expect(archived.error).toBeNull();
    expect(archived.data).toEqual([
      { name: 'Renamed', is_archived: true, updated_by: a.userIds.admin },
    ]);
    expect(restored.data).toEqual([{ is_archived: false }]);
  });

  it('a car added directly without a fuel is refused at commit', async () => {
    const { error } = await a.as.admin
      .from('vehicles')
      .insert({ family_id: a.family.id, name: 'No fuel' });
    const saved = await a.as.admin.from('vehicles').select('id').eq('name', 'No fuel');

    expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
    expect(saved.data).toEqual([]);
  });

  it("the admin cannot delete a car's last fuel", async () => {
    const { data: carId } = await a.as.admin.rpc('create_vehicle', {
      p_family_id: a.family.id,
      p_name: 'One fuel',
      p_make: null,
      p_model: null,
      p_year: null,
      p_plate: null,
      p_initial_odometer_km: 0,
      p_fuel_types: ['diesel'],
    });

    const { error } = await a.as.admin.from('vehicle_fuel_types').delete().eq('vehicle_id', carId);
    const fuels = await a.as.admin
      .from('vehicle_fuel_types')
      .select('fuel_type')
      .eq('vehicle_id', carId);

    expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
    expect(fuels.data).toEqual([{ fuel_type: 'diesel' }]);
  });

  it('the admin removes a fuel that no expense uses, but not one in use', async () => {
    const unused = await a.as.admin
      .from('vehicle_fuel_types')
      .delete()
      .eq('vehicle_id', a.vehicle.id)
      .eq('fuel_type', 'petrol')
      .select();
    const used = await a.as.admin
      .from('vehicle_fuel_types')
      .delete()
      .eq('vehicle_id', a.vehicle.id)
      .eq('fuel_type', 'lpg');

    expect(unused.error).toBeNull();
    expect(unused.data).toHaveLength(1);
    expect(used.error?.code).toBe(PG.FOREIGN_KEY_VIOLATION);
  });

  it('a member cannot add or edit cars or fuels', async () => {
    const insert = await a.as.member
      .from('vehicles')
      .insert({ family_id: a.family.id, name: 'Nope' });
    const update = await a.as.member
      .from('vehicles')
      .update({ name: 'Nope' })
      .eq('id', a.vehicle.id)
      .select();
    const fuel = await a.as.member
      .from('vehicle_fuel_types')
      .insert({ family_id: a.family.id, vehicle_id: a.vehicle.id, fuel_type: 'cng' });

    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(update.error).toBeNull();
    expect(update.data).toEqual([]);
    expect(fuel.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it("an admin cannot add, edit or refuel another family's car", async () => {
    const insert = await a.as.admin
      .from('vehicles')
      .insert({ family_id: b.family.id, name: 'Nope' });
    const update = await a.as.admin
      .from('vehicles')
      .update({ name: 'Nope' })
      .eq('id', b.vehicle.id)
      .select();
    const fuelInOtherFamily = await a.as.admin
      .from('vehicle_fuel_types')
      .insert({ family_id: b.family.id, vehicle_id: b.vehicle.id, fuel_type: 'cng' });
    const fuelWithOwnFamilyId = await a.as.admin
      .from('vehicle_fuel_types')
      .insert({ family_id: a.family.id, vehicle_id: b.vehicle.id, fuel_type: 'cng' });

    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(update.error).toBeNull();
    expect(update.data).toEqual([]);
    expect(fuelInOtherFamily.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(fuelWithOwnFamilyId.error?.code).toBe(PG.FOREIGN_KEY_VIOLATION);
  });

  it('cars never move to another family and are never deleted', async () => {
    const move = await a.as.admin
      .from('vehicles')
      .update({ family_id: b.family.id })
      .eq('id', a.vehicle.id);
    const remove = await a.as.admin.from('vehicles').delete().eq('id', a.vehicle.id);

    expect(move.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(remove.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});

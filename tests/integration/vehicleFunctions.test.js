import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, PG, removeFamilies } from './fixtures.js';

/** Arguments of create_vehicle() / update_vehicle() with made-up values. */
const carArgs = (overrides = {}) => ({
  p_name: ' Family car ',
  p_make: 'Make',
  p_model: ' ',
  p_year: 2015,
  p_plate: null,
  p_initial_odometer_km: 120000,
  p_fuel_types: ['petrol', 'lpg'],
  ...overrides,
});

describe('create_vehicle() and update_vehicle()', () => {
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('carfn-a');
    b = await createFamily('carfn-b');
  });

  afterAll(() => removeFamilies([a, b]));

  /** Fuel keys of a car, sorted. */
  const fuelsOf = async (vehicleId) => {
    const { data } = await a.as.admin
      .from('vehicle_fuel_types')
      .select('fuel_type')
      .eq('vehicle_id', vehicleId);
    return data.map((row) => row.fuel_type).sort();
  };

  it('the admin creates a bi-fuel petrol + LPG car in one call', async () => {
    const { data: id, error } = await a.as.admin.rpc(
      'create_vehicle',
      carArgs({ p_family_id: a.family.id }),
    );
    expect(error).toBeNull();

    const car = await a.as.member
      .from('vehicles')
      .select('name, make, model, plate, year, initial_odometer_km, created_by')
      .eq('id', id)
      .single();
    expect(car.data).toEqual({
      name: 'Family car',
      make: 'Make',
      model: null,
      plate: null,
      year: 2015,
      initial_odometer_km: 120000,
      created_by: a.userIds.admin,
    });
    expect(await fuelsOf(id)).toEqual(['lpg', 'petrol']);
  });

  it('refuses a car without a fuel or with an unknown fuel, and saves nothing', async () => {
    const none = await a.as.admin.rpc(
      'create_vehicle',
      carArgs({ p_family_id: a.family.id, p_name: 'No fuel', p_fuel_types: [] }),
    );
    const unknown = await a.as.admin.rpc(
      'create_vehicle',
      carArgs({ p_family_id: a.family.id, p_name: 'Bad fuel', p_fuel_types: ['petrol', 'coal'] }),
    );
    const saved = await a.as.admin
      .from('vehicles')
      .select('id')
      .in('name', ['No fuel', 'Bad fuel']);

    expect(none.error).toMatchObject({
      code: PG.INVALID_PARAMETER_VALUE,
      hint: 'vehicle_without_fuel',
    });
    expect(unknown.error).toMatchObject({
      code: PG.INVALID_PARAMETER_VALUE,
      hint: 'unknown_fuel_type',
    });
    expect(saved.data).toEqual([]);
  });

  it('refuses a blank name through the table check', async () => {
    const { error } = await a.as.admin.rpc(
      'create_vehicle',
      carArgs({ p_family_id: a.family.id, p_name: '   ' }),
    );
    expect(error?.code).toBe(PG.CHECK_VIOLATION);
  });

  it('a member cannot create a car, nor an admin in another family', async () => {
    const member = await a.as.member.rpc('create_vehicle', carArgs({ p_family_id: a.family.id }));
    const otherFamily = await a.as.admin.rpc(
      'create_vehicle',
      carArgs({ p_family_id: b.family.id }),
    );

    expect(member.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(otherFamily.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('the admin edits a car and swaps a fuel in one call', async () => {
    const { data: id } = await a.as.admin.rpc(
      'create_vehicle',
      carArgs({ p_family_id: a.family.id, p_name: 'To edit', p_fuel_types: ['diesel'] }),
    );

    const { error } = await a.as.admin.rpc(
      'update_vehicle',
      carArgs({
        p_vehicle_id: id,
        p_name: 'Edited',
        p_plate: ' AA0000AA ',
        p_fuel_types: ['petrol', 'electric'],
      }),
    );
    expect(error).toBeNull();

    const car = await a.as.admin.from('vehicles').select('name, plate').eq('id', id).single();
    expect(car.data).toEqual({ name: 'Edited', plate: 'AA0000AA' });
    expect(await fuelsOf(id)).toEqual(['electric', 'petrol']);
  });

  it('refuses to remove a fuel that an expense uses, and keeps the car unchanged', async () => {
    const { error } = await a.as.admin.rpc(
      'update_vehicle',
      carArgs({ p_vehicle_id: a.vehicle.id, p_name: 'Renamed', p_fuel_types: ['petrol'] }),
    );
    const car = await a.as.admin.from('vehicles').select('name').eq('id', a.vehicle.id).single();

    expect(error?.code).toBe(PG.FOREIGN_KEY_VIOLATION);
    expect(car.data.name).not.toBe('Renamed');
    expect(await fuelsOf(a.vehicle.id)).toEqual(['lpg', 'petrol']);
  });

  it('refuses an edit without fuels', async () => {
    const { error } = await a.as.admin.rpc(
      'update_vehicle',
      carArgs({ p_vehicle_id: a.vehicle.id, p_fuel_types: [] }),
    );
    expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
  });

  it("a member cannot edit a car, nor an admin another family's car", async () => {
    const member = await a.as.member.rpc('update_vehicle', carArgs({ p_vehicle_id: a.vehicle.id }));
    const otherFamily = await a.as.admin.rpc(
      'update_vehicle',
      carArgs({ p_vehicle_id: b.vehicle.id }),
    );
    const untouched = await b.as.admin
      .from('vehicles')
      .select('name')
      .eq('id', b.vehicle.id)
      .single();

    expect(member.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(otherFamily.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(untouched.data.name).not.toBe('Family car');
  });

  it('fuel keys come with their unit', async () => {
    const { data } = await a.as.member.from('fuel_types').select('key, unit').order('sort_order');
    expect(data).toEqual([
      { key: 'petrol', unit: 'l' },
      { key: 'diesel', unit: 'l' },
      { key: 'lpg', unit: 'l' },
      { key: 'cng', unit: 'm3' },
      { key: 'electric', unit: 'kwh' },
    ]);
  });
});

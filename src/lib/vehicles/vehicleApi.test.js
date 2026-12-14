import { describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import {
  createVehicle,
  fetchFuelTypes,
  fetchVehicles,
  setVehicleArchived,
  updateVehicle,
} from './vehicleApi.js';

/** A chainable stand-in for a supabase-js query; awaiting it gives `result`. */
function mockQuery(result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    update: vi.fn(() => query),
    then: (resolve) => resolve(result),
  };
  vi.spyOn(supabase, 'from').mockReturnValue(query);
  return query;
}

const values = {
  name: 'car-a',
  make: 'make-a',
  model: '',
  year: 2015,
  plate: '',
  initialOdometerKm: 120000,
  fuelTypes: ['petrol', 'lpg'],
  driverMemberIds: ['member-1'],
};

const rpcArgs = {
  p_name: 'car-a',
  p_make: 'make-a',
  p_model: '',
  p_year: 2015,
  p_plate: '',
  p_initial_odometer_km: 120000,
  p_fuel_types: ['petrol', 'lpg'],
  p_driver_member_ids: ['member-1'],
};

describe('fetchFuelTypes', () => {
  it('reads the fuel keys with units in order', async () => {
    const query = mockQuery({ data: [{ key: 'petrol', unit: 'l' }], error: null });

    await expect(fetchFuelTypes()).resolves.toEqual([{ key: 'petrol', unit: 'l' }]);
    expect(supabase.from).toHaveBeenCalledWith('fuel_types');
    expect(query.order).toHaveBeenCalledWith('sort_order');
  });
});

describe('fetchVehicles', () => {
  it("maps the family's cars and orders each car's fuels like the fuel list", async () => {
    const query = mockQuery({
      data: [
        {
          id: 'car-1',
          name: 'car-a',
          make: null,
          model: null,
          year: null,
          plate: 'AA0000AA',
          initial_odometer_km: 0,
          is_archived: false,
          vehicle_fuel_types: [
            { fuel_type: 'lpg', fuel_types: { sort_order: 30 } },
            { fuel_type: 'petrol', fuel_types: { sort_order: 10 } },
          ],
          vehicle_drivers: [{ member_id: 'member-1' }],
        },
      ],
      error: null,
    });

    await expect(fetchVehicles('family-1')).resolves.toEqual([
      {
        id: 'car-1',
        name: 'car-a',
        make: null,
        model: null,
        year: null,
        plate: 'AA0000AA',
        initialOdometerKm: 0,
        isArchived: false,
        fuelTypes: ['petrol', 'lpg'],
        driverMemberIds: ['member-1'],
      },
    ]);
    expect(supabase.from).toHaveBeenCalledWith('vehicles');
    expect(query.eq).toHaveBeenCalledWith('family_id', 'family-1');
  });

  it('throws the Supabase error', async () => {
    const error = new Error('denied');
    mockQuery({ data: null, error });
    await expect(fetchVehicles('family-1')).rejects.toBe(error);
  });
});

describe('createVehicle', () => {
  it('calls create_vehicle() with the family and returns the id', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: 'car-1', error: null });

    await expect(createVehicle('family-1', values)).resolves.toBe('car-1');
    expect(supabase.rpc).toHaveBeenCalledWith('create_vehicle', {
      p_family_id: 'family-1',
      ...rpcArgs,
    });
  });

  it('sends null for missing optional fields and drivers, and 0 km by default', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: 'car-1', error: null });

    await createVehicle('family-1', { name: 'car-a', fuelTypes: ['diesel'] });
    expect(supabase.rpc).toHaveBeenCalledWith('create_vehicle', {
      p_family_id: 'family-1',
      p_name: 'car-a',
      p_make: null,
      p_model: null,
      p_year: null,
      p_plate: null,
      p_initial_odometer_km: 0,
      p_fuel_types: ['diesel'],
      p_driver_member_ids: null,
    });
  });
});

describe('updateVehicle', () => {
  it('calls update_vehicle() and throws its error', async () => {
    const error = Object.assign(new Error('in use'), { code: '23503' });
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: null, error });

    await expect(updateVehicle('car-1', values)).rejects.toBe(error);
    expect(supabase.rpc).toHaveBeenCalledWith('update_vehicle', {
      p_vehicle_id: 'car-1',
      ...rpcArgs,
    });
  });
});

describe('setVehicleArchived', () => {
  it('updates is_archived of the car', async () => {
    const query = mockQuery({ data: [{ id: 'car-1' }], error: null });

    await setVehicleArchived('car-1', true);
    expect(query.update).toHaveBeenCalledWith({ is_archived: true });
    expect(query.eq).toHaveBeenCalledWith('id', 'car-1');
  });

  it('fails when no row changed (not the admin)', async () => {
    mockQuery({ data: [], error: null });
    await expect(setVehicleArchived('car-1', false)).rejects.toMatchObject({ code: '42501' });
  });
});

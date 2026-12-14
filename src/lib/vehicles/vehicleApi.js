import { supabase } from '../supabase/client.js';
import { unwrap, unwrapChanged } from '../supabase/unwrap.js';

/**
 * @typedef {object} FuelType
 * @property {string} key - fuel key, e.g. `petrol`, `lpg`; its label is `common:fuelTypes.<key>`
 * @property {string} unit - unit the fuel is bought in (`l`, `m3`, `kwh`); label `common:fuelUnits.<unit>`
 */

/**
 * @typedef {object} Vehicle
 * @property {string} id - car id
 * @property {string} name - name the family uses for the car
 * @property {string | null} make - make, e.g. "Skoda"
 * @property {string | null} model - model
 * @property {number | null} year - year of manufacture
 * @property {string | null} plate - number plate
 * @property {number} initialOdometerKm - odometer when the car was added, in km
 * @property {boolean} isArchived - sold or no longer used; history stays
 * @property {string[]} fuelTypes - keys of the fuels it takes, in the fuel list's order
 * @property {string[]} driverMemberIds - members who drive it (offered as an expense's driver)
 */

/**
 * @typedef {object} VehicleValues
 * @property {string} name
 * @property {string} [make]
 * @property {string} [model]
 * @property {number | null} [year]
 * @property {string} [plate]
 * @property {number} [initialOdometerKm]
 * @property {string[]} fuelTypes - at least one fuel key
 * @property {string[]} [driverMemberIds] - members who drive it, at least one; left out to keep
 *   the drivers as they are (a new car then gets every active member)
 */

const VEHICLE_COLUMNS =
  'id, name, make, model, year, plate, initial_odometer_km, is_archived, vehicle_fuel_types (fuel_type, fuel_types (sort_order)), vehicle_drivers (member_id)';

/**
 * Every fuel the app knows, in display order.
 * @returns {Promise<FuelType[]>}
 */
export async function fetchFuelTypes() {
  return unwrap(await supabase.from('fuel_types').select('key, unit').order('sort_order'));
}

/** Maps a `vehicles` row with its embedded fuels to a {@link Vehicle}. */
function toVehicle(row) {
  return {
    id: row.id,
    name: row.name,
    make: row.make,
    model: row.model,
    year: row.year,
    plate: row.plate,
    initialOdometerKm: row.initial_odometer_km,
    isArchived: row.is_archived,
    fuelTypes: [...row.vehicle_fuel_types]
      .sort((a, b) => a.fuel_types.sort_order - b.fuel_types.sort_order)
      .map((fuel) => fuel.fuel_type),
    driverMemberIds: row.vehicle_drivers.map((driver) => driver.member_id),
  };
}

/**
 * Every car of a family, archived ones included, by name.
 * @param {string} familyId - the family
 * @returns {Promise<Vehicle[]>}
 */
export async function fetchVehicles(familyId) {
  const rows = unwrap(
    await supabase.from('vehicles').select(VEHICLE_COLUMNS).eq('family_id', familyId).order('name'),
  );
  return rows.map(toVehicle);
}

/** The arguments `create_vehicle()` and `update_vehicle()` share. */
function vehicleArgs(values) {
  return {
    p_name: values.name,
    p_make: values.make ?? null,
    p_model: values.model ?? null,
    p_year: values.year ?? null,
    p_plate: values.plate ?? null,
    p_initial_odometer_km: values.initialOdometerKm ?? 0,
    p_fuel_types: values.fuelTypes,
    p_driver_member_ids: values.driverMemberIds ?? null,
  };
}

/**
 * The admin adds a car with its fuels and drivers in one transaction (`create_vehicle()`).
 * @param {string} familyId - the family
 * @param {VehicleValues} values - the form values
 * @returns {Promise<string>} the new car's id
 */
export async function createVehicle(familyId, values) {
  return unwrap(
    await supabase.rpc('create_vehicle', { p_family_id: familyId, ...vehicleArgs(values) }),
  );
}

/**
 * The admin edits a car and sets its fuels and drivers in one transaction (`update_vehicle()`).
 * @param {string} vehicleId - the car
 * @param {VehicleValues} values - the form values
 * @returns {Promise<void>}
 */
export async function updateVehicle(vehicleId, values) {
  unwrap(await supabase.rpc('update_vehicle', { p_vehicle_id: vehicleId, ...vehicleArgs(values) }));
}

/**
 * The admin archives a sold car, or brings it back. Its history stays either way.
 * @param {string} vehicleId - the car
 * @param {boolean} isArchived - true to archive, false to restore
 * @returns {Promise<void>}
 * @throws when the change was refused, also when RLS skipped the row (not the admin)
 */
export async function setVehicleArchived(vehicleId, isArchived) {
  unwrapChanged(
    await supabase
      .from('vehicles')
      .update({ is_archived: isArchived })
      .eq('id', vehicleId)
      .select('id'),
  );
}

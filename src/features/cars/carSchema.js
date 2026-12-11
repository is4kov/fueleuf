import { z } from 'zod';

import {
  ODOMETER_MAX_KM,
  VEHICLE_PLATE_MAX_LENGTH,
  VEHICLE_TEXT_MAX_LENGTH,
  VEHICLE_YEAR_MIN,
} from '../../constants/limits.js';

/** Optional text: trimmed, within `max`; blank is allowed. */
const optionalText = (max) => z.string().trim().max(max, 'form.tooLong');

/**
 * Optional whole number typed into a text field, e.g. "120 000". Spaces are ignored; blank gives
 * `blankValue`. Anything else that is not a whole number in `[min, max]` fails with `message`.
 */
const optionalWholeNumber = ({ min, max, message, blankValue }) =>
  z
    .string()
    .transform((text) => text.replace(/\s/g, ''))
    .refine((text) => text === '' || /^\d+$/.test(text), message)
    .transform((text) => (text === '' ? blankValue : Number(text)))
    .refine((value) => value === null || (value >= min && value <= max()), message);

/**
 * Adding or editing a car. Only the name and at least one fuel are required. Messages are `cars`
 * keys. Output: trimmed text, the plate in capitals, `year` as a number or null,
 * `initialOdometerKm` as a number (0 when blank).
 */
export const carSchema = z.object({
  name: z.string().trim().min(1, 'form.nameRequired').max(VEHICLE_TEXT_MAX_LENGTH, 'form.tooLong'),
  make: optionalText(VEHICLE_TEXT_MAX_LENGTH),
  model: optionalText(VEHICLE_TEXT_MAX_LENGTH),
  year: optionalWholeNumber({
    min: VEHICLE_YEAR_MIN,
    max: () => new Date().getFullYear() + 1,
    message: 'form.yearInvalid',
    blankValue: null,
  }),
  plate: optionalText(VEHICLE_PLATE_MAX_LENGTH).transform((plate) => plate.toUpperCase()),
  initialOdometerKm: optionalWholeNumber({
    min: 0,
    max: () => ODOMETER_MAX_KM,
    message: 'form.odometerInvalid',
    blankValue: 0,
  }),
  fuelTypes: z.array(z.string()).min(1, 'form.fuelRequired'),
});

/** Empty form values for a new car. */
export const EMPTY_CAR_VALUES = Object.freeze({
  name: '',
  make: '',
  model: '',
  year: '',
  plate: '',
  initialOdometerKm: '',
  fuelTypes: [],
});

/**
 * Form values of an existing car (numbers back to text, null to blank).
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle} vehicle - the car
 * @returns {typeof EMPTY_CAR_VALUES} values for the form
 */
export function toCarFormValues(vehicle) {
  return {
    name: vehicle.name,
    make: vehicle.make ?? '',
    model: vehicle.model ?? '',
    year: vehicle.year === null ? '' : String(vehicle.year),
    plate: vehicle.plate ?? '',
    initialOdometerKm: String(vehicle.initialOdometerKm),
    fuelTypes: vehicle.fuelTypes,
  };
}

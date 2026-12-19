import {
  LOCATION_ERRORS,
  LOCATION_FRACTION_DIGITS,
  LOCATION_MAX_AGE_MS,
  LOCATION_TIMEOUT_MS,
} from '../../constants/location.js';

/**
 * @typedef {object} GeoPoint - a place on Earth, in degrees (WGS 84)
 * @property {number} latitude - -90 to 90
 * @property {number} longitude - -180 to 180
 */

/** The browser's code of a location request the user (or the browser) refused. */
const PERMISSION_DENIED = 1;

/** A failed location request: `reason` is one of `LOCATION_ERRORS`. */
export class LocationError extends Error {
  /** @param {string} reason - one of `LOCATION_ERRORS` */
  constructor(reason) {
    super(reason);
    this.name = 'LocationError';
    this.reason = reason;
  }
}

/**
 * Rounds a latitude or longitude to the decimals the database keeps.
 * @param {number} degrees
 * @returns {number}
 */
export const roundCoordinate = (degrees) => Number(degrees.toFixed(LOCATION_FRACTION_DIGITS));

/**
 * A point rounded to the decimals the database keeps, with the longitude brought into -180..180
 * (a map turned past the date line reports more).
 * @param {number} latitude
 * @param {number} longitude
 * @returns {GeoPoint}
 */
export function toPoint(latitude, longitude) {
  const wrapped = ((((longitude + 180) % 360) + 360) % 360) - 180;
  return {
    latitude: roundCoordinate(Math.max(-90, Math.min(90, latitude))),
    longitude: roundCoordinate(wrapped),
  };
}

/**
 * Asks the phone where it is. The browser asks the user's permission the first time.
 * @param {PositionOptions} [options] - overrides of the precise default (high accuracy, 15 s)
 * @param {Geolocation | undefined} [geolocation=navigator.geolocation] - for tests
 * @returns {Promise<GeoPoint>} the rounded point; rejects with a {@link LocationError}
 */
export function getCurrentPoint(options = {}, geolocation = globalThis.navigator?.geolocation) {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(new LocationError(LOCATION_ERRORS.UNAVAILABLE));
      return;
    }
    geolocation.getCurrentPosition(
      ({ coords }) => resolve(toPoint(coords.latitude, coords.longitude)),
      (error) =>
        reject(
          new LocationError(
            error?.code === PERMISSION_DENIED
              ? LOCATION_ERRORS.DENIED
              : LOCATION_ERRORS.UNAVAILABLE,
          ),
        ),
      {
        enableHighAccuracy: true,
        timeout: LOCATION_TIMEOUT_MS,
        maximumAge: LOCATION_MAX_AGE_MS,
        ...options,
      },
    );
  });
}

/**
 * Tells whether the user already allowed the location, so it can be read without a prompt.
 * Unknown (no permissions API) counts as not allowed.
 * @param {Permissions | undefined} [permissions=navigator.permissions] - for tests
 * @returns {Promise<boolean>}
 */
export async function isLocationAllowed(permissions = globalThis.navigator?.permissions) {
  try {
    const status = await permissions?.query({ name: 'geolocation' });
    return status?.state === 'granted';
  } catch {
    return false;
  }
}

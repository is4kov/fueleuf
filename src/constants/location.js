/** Where an expense happened (#56): the phone's location and the map. */

/** Decimals kept of a latitude or longitude: 5 is about 1 m (columns `numeric(7,5)`, `numeric(8,5)`). */
export const LOCATION_FRACTION_DIGITS = 5;

/** Longest wait for the phone's location, in ms, before "not found". */
export const LOCATION_TIMEOUT_MS = 15_000;

/** Oldest location the phone may answer with from its cache, in ms. */
export const LOCATION_MAX_AGE_MS = 60_000;

/** Why the phone's location is missing: blocked by the user, or not found (no signal, no support). */
export const LOCATION_ERRORS = Object.freeze({ DENIED: 'denied', UNAVAILABLE: 'unavailable' });

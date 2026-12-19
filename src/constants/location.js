/** Where an expense happened (#56): the phone's location and the map. */

/** Decimals kept of a latitude or longitude: 5 is about 1 m (columns `numeric(7,5)`, `numeric(8,5)`). */
export const LOCATION_FRACTION_DIGITS = 5;

/** Longest wait for the phone's location, in ms, before "not found". */
export const LOCATION_TIMEOUT_MS = 15_000;

/** Oldest location the phone may answer with from its cache, in ms. */
export const LOCATION_MAX_AGE_MS = 60_000;

/**
 * Quicker, rougher location for where the map picker starts: it is only a starting view, so the
 * user does not wait for a precise fix.
 */
export const LOCATION_START_OPTIONS = Object.freeze({
  enableHighAccuracy: false,
  timeout: 5_000,
  maximumAge: 300_000,
});

/** Why the phone's location is missing: blocked by the user, or not found (no signal, no support). */
export const LOCATION_ERRORS = Object.freeze({ DENIED: 'denied', UNAVAILABLE: 'unavailable' });

/**
 * Map pictures: OpenStreetMap's standard tiles, free with no account or key. Their tile policy
 * (operations.osmfoundation.org/policies/tiles) asks for this exact address, a visible credit,
 * light use and no offline or bulk download, so the app never stores or pre-loads tiles.
 */
export const MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Page the map's credit links to, as the OpenStreetMap licence asks. */
export const MAP_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/** Closest zoom the standard tiles have. */
export const MAP_MAX_ZOOM = 19;

/** Zoom that shows one place (a fuel station and its street). */
export const MAP_PLACE_ZOOM = 17;

/** What the picker shows with no place to start from: the whole country. */
export const MAP_COUNTRY_VIEW = Object.freeze({ latitude: 48.38, longitude: 31.17, zoom: 6 });

import { LOCATION_FRACTION_DIGITS, MAP_PLACE_ZOOM } from '../../constants/location.js';
import { PLATFORMS } from '../pwa/platform.js';

/**
 * A link that hands a place to the phone's own maps app: Apple Maps on an iPhone or iPad, the
 * default maps app on Android (`geo:`), and the OpenStreetMap website elsewhere. Numbers are
 * written with a dot, whatever the language.
 * @param {import('./geolocation.js').GeoPoint} point
 * @param {'ios' | 'android' | 'other'} platform - one of `PLATFORMS`
 * @returns {string}
 */
export function mapsAppLink({ latitude, longitude }, platform) {
  const lat = latitude.toFixed(LOCATION_FRACTION_DIGITS);
  const lng = longitude.toFixed(LOCATION_FRACTION_DIGITS);
  if (platform === PLATFORMS.IOS) return `https://maps.apple.com/?ll=${lat},${lng}&q=${lat},${lng}`;
  if (platform === PLATFORMS.ANDROID) return `geo:${lat},${lng}?q=${lat},${lng}`;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${MAP_PLACE_ZOOM}/${lat}/${lng}`;
}

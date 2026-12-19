import { describe, expect, it } from 'vitest';

import { PLATFORMS } from '../pwa/platform.js';
import { mapsAppLink } from './mapsLink.js';

const POINT = { latitude: 10.5, longitude: -20.12345 };

describe('mapsAppLink', () => {
  it('opens Apple Maps on iOS', () => {
    expect(mapsAppLink(POINT, PLATFORMS.IOS)).toBe(
      'https://maps.apple.com/?ll=10.50000,-20.12345&q=10.50000,-20.12345',
    );
  });

  it('opens the default maps app on Android', () => {
    expect(mapsAppLink(POINT, PLATFORMS.ANDROID)).toBe(
      'geo:10.50000,-20.12345?q=10.50000,-20.12345',
    );
  });

  it('opens the OpenStreetMap website elsewhere', () => {
    expect(mapsAppLink(POINT, PLATFORMS.OTHER)).toBe(
      'https://www.openstreetmap.org/?mlat=10.50000&mlon=-20.12345#map=17/10.50000/-20.12345',
    );
  });
});

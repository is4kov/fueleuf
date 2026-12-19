import { describe, expect, it, vi } from 'vitest';

import { LOCATION_ERRORS } from '../../constants/location.js';
import {
  getCurrentPoint,
  isLocationAllowed,
  LocationError,
  roundCoordinate,
  toPoint,
} from './geolocation.js';

/** A fake `navigator.geolocation` that answers with a position or an error code. */
const fakeGeolocation = ({ coords, code }) => ({
  getCurrentPosition: vi.fn((onSuccess, onError) =>
    coords ? onSuccess({ coords }) : onError({ code }),
  ),
});

describe('roundCoordinate', () => {
  it('keeps five decimals', () => {
    expect(roundCoordinate(50.1234567)).toBe(50.12346);
    expect(roundCoordinate(-0.000004)).toBe(-0);
  });
});

describe('toPoint', () => {
  it('rounds both numbers', () => {
    expect(toPoint(10.1234567, 20.7654321)).toEqual({ latitude: 10.12346, longitude: 20.76543 });
  });

  it('brings a longitude past the date line back into range and caps the latitude', () => {
    expect(toPoint(95, 190)).toEqual({ latitude: 90, longitude: -170 });
    expect(toPoint(-95, -190)).toEqual({ latitude: -90, longitude: 170 });
  });
});

describe('getCurrentPoint', () => {
  it('answers with the rounded point', async () => {
    const geolocation = fakeGeolocation({ coords: { latitude: 1.1234567, longitude: 2.5 } });

    await expect(getCurrentPoint({}, geolocation)).resolves.toEqual({
      latitude: 1.12346,
      longitude: 2.5,
    });
    expect(geolocation.getCurrentPosition.mock.calls[0][2]).toMatchObject({
      enableHighAccuracy: true,
    });
  });

  it('takes rougher options for a quick answer', async () => {
    const geolocation = fakeGeolocation({ coords: { latitude: 1, longitude: 2 } });

    await getCurrentPoint({ enableHighAccuracy: false, timeout: 5 }, geolocation);

    expect(geolocation.getCurrentPosition.mock.calls[0][2]).toMatchObject({
      enableHighAccuracy: false,
      timeout: 5,
    });
  });

  it('tells a refusal from a location that was not found', async () => {
    const denied = getCurrentPoint({}, fakeGeolocation({ code: 1 }));
    const notFound = getCurrentPoint({}, fakeGeolocation({ code: 3 }));

    await expect(denied).rejects.toBeInstanceOf(LocationError);
    await expect(denied).rejects.toMatchObject({ reason: LOCATION_ERRORS.DENIED });
    await expect(notFound).rejects.toMatchObject({ reason: LOCATION_ERRORS.UNAVAILABLE });
  });

  it('reports a phone without location as not found', async () => {
    await expect(getCurrentPoint({}, null)).rejects.toMatchObject({
      reason: LOCATION_ERRORS.UNAVAILABLE,
    });
  });
});

describe('isLocationAllowed', () => {
  it('is true only when the permission is granted', async () => {
    const answer = (state) => ({ query: vi.fn().mockResolvedValue({ state }) });

    expect(await isLocationAllowed(answer('granted'))).toBe(true);
    expect(await isLocationAllowed(answer('prompt'))).toBe(false);
    expect(await isLocationAllowed(undefined)).toBe(false);
    expect(await isLocationAllowed({ query: vi.fn().mockRejectedValue(new Error('x')) })).toBe(
      false,
    );
  });
});

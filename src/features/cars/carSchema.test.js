import { describe, expect, it } from 'vitest';

import { carSchema, EMPTY_CAR_VALUES, toCarFormValues } from './carSchema.js';

const valid = { ...EMPTY_CAR_VALUES, name: 'car-a', fuelTypes: ['petrol', 'lpg'] };

/** The first error message of a field, or undefined. */
const errorOf = (values, field) =>
  carSchema.safeParse(values).error?.issues.find((issue) => issue.path[0] === field)?.message;

describe('carSchema', () => {
  it('needs only a name and one fuel; blanks become null and 0 km', () => {
    expect(carSchema.parse(valid)).toEqual({
      name: 'car-a',
      make: '',
      model: '',
      year: null,
      plate: '',
      initialOdometerKm: 0,
      fuelTypes: ['petrol', 'lpg'],
    });
  });

  it('trims text, capitalizes the plate and reads numbers with spaces', () => {
    const parsed = carSchema.parse({
      ...valid,
      name: '  car-a ',
      plate: ' aa 0000 aa ',
      year: ' 2015 ',
      initialOdometerKm: '120 000',
    });
    expect(parsed).toMatchObject({
      name: 'car-a',
      plate: 'AA 0000 AA',
      year: 2015,
      initialOdometerKm: 120000,
    });
  });

  it('requires a name and at least one fuel', () => {
    expect(errorOf({ ...valid, name: '   ' }, 'name')).toBe('form.nameRequired');
    expect(errorOf({ ...valid, fuelTypes: [] }, 'fuelTypes')).toBe('form.fuelRequired');
  });

  it('refuses too long text', () => {
    expect(errorOf({ ...valid, name: 'x'.repeat(51) }, 'name')).toBe('form.tooLong');
    expect(errorOf({ ...valid, plate: 'x'.repeat(21) }, 'plate')).toBe('form.tooLong');
  });

  it.each(['1899', '20x5', '2015.5', String(new Date().getFullYear() + 2)])(
    'refuses year %s',
    (year) => {
      expect(errorOf({ ...valid, year }, 'year')).toBe('form.yearInvalid');
    },
  );

  it('accepts next year', () => {
    const year = String(new Date().getFullYear() + 1);
    expect(errorOf({ ...valid, year }, 'year')).toBeUndefined();
  });

  it.each(['-5', '12,5', '10000000'])('refuses odometer %s', (initialOdometerKm) => {
    expect(errorOf({ ...valid, initialOdometerKm }, 'initialOdometerKm')).toBe(
      'form.odometerInvalid',
    );
  });
});

describe('toCarFormValues', () => {
  it('turns a car into form text', () => {
    expect(
      toCarFormValues({
        id: 'car-1',
        name: 'car-a',
        make: null,
        model: 'model-a',
        year: null,
        plate: null,
        initialOdometerKm: 500,
        isArchived: false,
        fuelTypes: ['diesel'],
      }),
    ).toEqual({
      name: 'car-a',
      make: '',
      model: 'model-a',
      year: '',
      plate: '',
      initialOdometerKm: '500',
      fuelTypes: ['diesel'],
    });
  });
});

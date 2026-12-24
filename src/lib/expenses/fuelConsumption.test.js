import { describe, expect, it } from 'vitest';

import { calculateConsumption } from './fuelConsumption.js';

/** A full, exact fill-up; `overrides` change it. */
const fill = (expenseDate, odometerKm, quantity, overrides = {}) => ({
  expenseDate,
  odometerKm,
  odometerIsApprox: false,
  fuelType: 'petrol',
  quantity,
  quantityIsApprox: false,
  isFullTank: true,
  ...overrides,
});
const PARTIAL = { isFullTank: false };

describe('calculateConsumption', () => {
  it('needs two full tanks', () => {
    expect(calculateConsumption([])).toBeNull();
    expect(calculateConsumption([fill('2026-01-01', 1000, 40)])).toBeNull();
    expect(
      calculateConsumption([
        fill('2026-01-01', 1000, 40),
        fill('2026-01-10', 1500, 20, PARTIAL),
        fill('2026-01-20', 1900, 20, PARTIAL),
      ]),
    ).toBeNull();
  });

  it('divides the fuel after the first full tank by the distance', () => {
    const { average, lastTank } = calculateConsumption([
      fill('2026-01-01', 1000, 45),
      fill('2026-01-10', 1500, 40),
      fill('2026-01-20', 2000, 30),
    ]);

    expect(average).toEqual({ per100Km: 7, isApprox: false });
    expect(lastTank).toEqual({ per100Km: 6, isApprox: false });
  });

  it('adds partial fill-ups between full tanks, and ignores those outside', () => {
    const { average, lastTank } = calculateConsumption([
      fill('2025-12-20', 800, 15, PARTIAL),
      fill('2026-01-01', 1000, 45),
      fill('2026-01-05', 1200, 10, PARTIAL),
      fill('2026-01-10', 1500, 30),
      fill('2026-01-15', 1700, 25, PARTIAL),
    ]);

    expect(average.per100Km).toBe(8);
    expect(lastTank.per100Km).toBe(8);
  });

  it('sorts by date, then by odometer within a day', () => {
    const fills = [
      fill('2026-01-01', 1000, 45),
      fill('2026-01-10', 1500, 40),
      fill('2026-01-10', 2000, 30),
    ];

    expect(calculateConsumption([...fills].reverse())).toEqual(calculateConsumption(fills));
    expect(calculateConsumption([...fills].reverse()).lastTank.per100Km).toBe(6);
  });

  it('is approximate when a counted quantity is rough', () => {
    const { average, lastTank } = calculateConsumption([
      fill('2026-01-01', 1000, 45),
      fill('2026-01-05', 1200, 10, { ...PARTIAL, quantityIsApprox: true }),
      fill('2026-01-10', 1500, 30),
      fill('2026-01-20', 2000, 30),
    ]);

    expect(average.isApprox).toBe(true);
    expect(lastTank.isApprox).toBe(false);
  });

  it('is approximate when the first or last odometer is rough, not one in between', () => {
    const rough = { odometerIsApprox: true };
    const fills = (first, middle, last) => [
      fill('2026-01-01', 1000, 45, first),
      fill('2026-01-10', 1500, 40, middle),
      fill('2026-01-20', 2000, 30, last),
    ];

    expect(calculateConsumption(fills(rough, {}, {})).average.isApprox).toBe(true);
    expect(calculateConsumption(fills(rough, {}, {})).lastTank.isApprox).toBe(false);
    expect(calculateConsumption(fills({}, {}, rough)).average.isApprox).toBe(true);

    const middle = calculateConsumption(fills({}, rough, {}));
    expect(middle.average.isApprox).toBe(false);
    expect(middle.lastTank.isApprox).toBe(true);
  });

  it('does not count the first full tank: neither its fuel nor a rough quantity', () => {
    const { average } = calculateConsumption([
      fill('2026-01-01', 1000, 45, { quantityIsApprox: true }),
      fill('2026-01-10', 1500, 40),
    ]);

    expect(average).toEqual({ per100Km: 8, isApprox: false });
  });

  it('carries the fuel over when a full tank has no distance since the previous one', () => {
    const sameReading = [fill('2026-01-01', 1000, 45), fill('2026-01-02', 1000, 5)];
    expect(calculateConsumption(sameReading)).toBeNull();

    const { average, lastTank } = calculateConsumption([
      ...sameReading,
      fill('2026-01-10', 1500, 35),
    ]);
    expect(average.per100Km).toBe(8);
    expect(lastTank.per100Km).toBe(8);
  });

  it.each([
    ['too high', 3000],
    ['too low', 500],
  ])('takes the fuel but not the distance of a rough reading that is %s', (_name, odometerKm) => {
    const { average, lastTank } = calculateConsumption([
      fill('2026-01-01', 1000, 45),
      fill('2026-01-05', odometerKm, 40, { odometerIsApprox: true }),
      fill('2026-01-10', 2000, 40),
      fill('2026-01-20', 2500, 40),
    ]);

    expect(average).toEqual({ per100Km: 8, isApprox: false });
    expect(lastTank).toEqual({ per100Km: 8, isApprox: false });
  });

  it('does not start from a rough reading above the next exact one', () => {
    const { average, lastTank } = calculateConsumption([
      fill('2026-01-01', 5000, 45, { odometerIsApprox: true }),
      fill('2026-01-10', 4500, 40),
      fill('2026-01-20', 5000, 40),
    ]);

    expect(average).toEqual({ per100Km: 8, isApprox: false });
    expect(lastTank).toEqual({ per100Km: 8, isApprox: false });
  });
});

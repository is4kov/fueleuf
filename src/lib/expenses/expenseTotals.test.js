import { describe, expect, it } from 'vitest';

import { summarizeTotals } from './expenseTotals.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';

const vehicles = [
  { id: 'sold', name: 'car-d', isArchived: true },
  { id: 'golf', name: 'car-g', isArchived: false },
  { id: 'idle', name: 'car-f', isArchived: false },
];
const categories = ['fuel', 'repair', 'wash'];
const row = (vehicleId, year, categoryKey, amountMinor, entryCount = 1, bonusMinor = 0) => ({
  vehicleId,
  year,
  categoryKey,
  currency: DEFAULT_CURRENCY,
  amountMinor,
  bonusMinor,
  entryCount,
});

describe('summarizeTotals', () => {
  const rows = [
    row('golf', 2025, 'wash', 30_000),
    row('golf', 2026, 'repair', 450_050),
    row('golf', 2026, 'fuel', 200_000, 2, 30_000),
    row('golf', 2025, 'fuel', 100_000),
    row('sold', 2024, 'repair', 70_000),
  ];

  it('adds up each car on its own, with years and categories, archived cars last', () => {
    expect(summarizeTotals(rows, vehicles, categories)).toEqual([
      {
        vehicle: vehicles[1],
        currency: DEFAULT_CURRENCY,
        amountMinor: 780_050,
        bonusMinor: 30_000,
        entryCount: 5,
        years: [
          { year: 2026, amountMinor: 650_050, entryCount: 3 },
          { year: 2025, amountMinor: 130_000, entryCount: 2 },
        ],
        categories: [
          { categoryKey: 'fuel', amountMinor: 300_000, entryCount: 3 },
          { categoryKey: 'repair', amountMinor: 450_050, entryCount: 1 },
          { categoryKey: 'wash', amountMinor: 30_000, entryCount: 1 },
        ],
      },
      {
        vehicle: vehicles[0],
        currency: DEFAULT_CURRENCY,
        amountMinor: 70_000,
        bonusMinor: 0,
        entryCount: 1,
        years: [{ year: 2024, amountMinor: 70_000, entryCount: 1 }],
        categories: [{ categoryKey: 'repair', amountMinor: 70_000, entryCount: 1 }],
      },
    ]);
  });

  it('leaves out cars without entries and gives nothing for no rows', () => {
    const cars = summarizeTotals(rows, vehicles, categories).map((car) => car.vehicle.id);

    expect(cars).not.toContain('idle');
    expect(summarizeTotals([], vehicles, categories)).toEqual([]);
  });

  it('puts an unknown category last', () => {
    const [car] = summarizeTotals(
      [row('golf', 2026, 'tolls', 1_000), row('golf', 2026, 'wash', 2_000)],
      vehicles,
      categories,
    );

    expect(car.categories.map((category) => category.categoryKey)).toEqual(['wash', 'tolls']);
  });
});

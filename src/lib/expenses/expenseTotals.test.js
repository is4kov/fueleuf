import { describe, expect, it } from 'vitest';

import { summarizeTotals } from './expenseTotals.js';

const vehicles = [
  { id: 'sold', name: 'Old car', isArchived: true },
  { id: 'golf', name: 'Golf', isArchived: false },
  { id: 'idle', name: 'Idle car', isArchived: false },
];
const categories = ['fuel', 'repair', 'wash'];
const row = (vehicleId, year, categoryKey, amountKop, entryCount = 1, bonusKop = 0) => ({
  vehicleId,
  year,
  categoryKey,
  currency: 'UAH',
  amountKop,
  bonusKop,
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
        currency: 'UAH',
        amountKop: 780_050,
        bonusKop: 30_000,
        entryCount: 5,
        years: [
          { year: 2026, amountKop: 650_050, entryCount: 3 },
          { year: 2025, amountKop: 130_000, entryCount: 2 },
        ],
        categories: [
          { categoryKey: 'fuel', amountKop: 300_000, entryCount: 3 },
          { categoryKey: 'repair', amountKop: 450_050, entryCount: 1 },
          { categoryKey: 'wash', amountKop: 30_000, entryCount: 1 },
        ],
      },
      {
        vehicle: vehicles[0],
        currency: 'UAH',
        amountKop: 70_000,
        bonusKop: 0,
        entryCount: 1,
        years: [{ year: 2024, amountKop: 70_000, entryCount: 1 }],
        categories: [{ categoryKey: 'repair', amountKop: 70_000, entryCount: 1 }],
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

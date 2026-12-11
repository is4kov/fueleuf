/**
 * @typedef {object} TotalsRow - one row of `expense_totals()`
 * @property {string} vehicleId
 * @property {number} year
 * @property {string} categoryKey
 * @property {string} currency
 * @property {number} amountMinor - money paid, in minor units
 * @property {number} bonusMinor - bonuses spent, in minor units (0 when none)
 * @property {number} entryCount - number of entries
 */

/**
 * @typedef {object} CarTotal - what one car cost in the chosen period
 * @property {import('../vehicles/vehicleApi.js').Vehicle} vehicle
 * @property {string} currency
 * @property {number} amountMinor - money paid for the car
 * @property {number} bonusMinor - bonuses spent on its fuel, shown apart (not part of `amountMinor`)
 * @property {number} entryCount - number of entries
 * @property {Array<{ year: number, amountMinor: number, entryCount: number }>} years - newest first
 * @property {Array<{ categoryKey: string, amountMinor: number, entryCount: number }>} categories -
 *   in the category order, only categories with entries
 */

/** Adds a row's sum and count to the entry of `key` in a Map, creating it first. */
function addTo(map, key, row, create) {
  const entry = map.get(key) ?? { ...create(), amountMinor: 0, entryCount: 0 };
  entry.amountMinor += row.amountMinor;
  entry.entryCount += row.entryCount;
  map.set(key, entry);
}

/**
 * Adds the totals up car by car: each car's total, its sum per year and per category. There is no
 * total across cars. Cars come in the family's order with archived ones last; cars without entries
 * in the period are left out.
 * @param {TotalsRow[]} rows - `expense_totals()` rows
 * @param {import('../vehicles/vehicleApi.js').Vehicle[]} vehicles - the family's cars, in order
 * @param {string[]} categoryOrder - category keys in display order
 * @returns {CarTotal[]}
 */
export function summarizeTotals(rows, vehicles, categoryOrder) {
  const ordered = [
    ...vehicles.filter((vehicle) => !vehicle.isArchived),
    ...vehicles.filter((vehicle) => vehicle.isArchived),
  ];
  return ordered.flatMap((vehicle) => {
    const own = rows.filter((row) => row.vehicleId === vehicle.id);
    if (own.length === 0) return [];
    const years = new Map();
    const categories = new Map();
    for (const row of own) {
      addTo(years, row.year, row, () => ({ year: row.year }));
      addTo(categories, row.categoryKey, row, () => ({ categoryKey: row.categoryKey }));
    }
    const rank = (key) => {
      const index = categoryOrder.indexOf(key);
      return index === -1 ? categoryOrder.length : index;
    };
    return [
      {
        vehicle,
        // One currency per car: the database accepts only one for now (check `expenses_currency_supported`).
        // A second currency must be grouped here first, or its sums would be added to the first one.
        currency: own[0].currency,
        amountMinor: own.reduce((sum, row) => sum + row.amountMinor, 0),
        bonusMinor: own.reduce((sum, row) => sum + (row.bonusMinor ?? 0), 0),
        entryCount: own.reduce((sum, row) => sum + row.entryCount, 0),
        years: [...years.values()].sort((a, b) => b.year - a.year),
        categories: [...categories.values()].sort(
          (a, b) => rank(a.categoryKey) - rank(b.categoryKey),
        ),
      },
    ];
  });
}

import { describe, expect, it } from 'vitest';

import { dueReminders, newerEntryThan, reminderClearedBy } from './dueReminders.js';

const SETTINGS = { leadDays: 7, leadKm: 500 };
const TODAY = '2026-12-18';

/** A reminder set on 10 January 2026 at 100,000 km, with the given overrides. */
const reminder = (overrides = {}) => ({
  expenseId: 'expense-1',
  vehicleId: 'car-1',
  vehicleName: 'car-a',
  categoryKey: 'maintenance',
  categorySortOrder: 20,
  expenseDate: '2026-01-10',
  odometerKm: 100_000,
  remindAfterMonths: null,
  remindAfterKm: null,
  currentOdometerKm: 100_000,
  ...overrides,
});
const due = (overrides, today = TODAY, settings = SETTINGS) =>
  dueReminders([reminder(overrides)], settings, today);

describe('dueReminders', () => {
  it('shows a date reminder from the set number of days before, then as overdue', () => {
    const inAYear = { remindAfterMonths: 12 };

    expect(due(inAYear, '2027-01-02')).toEqual([]);
    expect(due(inAYear, '2027-01-03')).toEqual([
      expect.objectContaining({ dueDate: '2027-01-10', daysLeft: 7, isOverdue: false }),
    ]);
    expect(due(inAYear, '2027-01-10')[0]).toMatchObject({ daysLeft: 0, isOverdue: false });
    expect(due(inAYear, '2027-01-11')[0]).toMatchObject({ daysLeft: -1, isOverdue: true });
  });

  it('shows a distance reminder from the set number of km before, then as overdue', () => {
    const at = (currentOdometerKm) => due({ remindAfterKm: 10_000, currentOdometerKm });

    expect(at(109_499)).toEqual([]);
    expect(at(109_500)[0]).toMatchObject({ dueKm: 110_000, kmLeft: 500, isOverdue: false });
    expect(at(110_000)[0]).toMatchObject({ kmLeft: 0, isOverdue: false });
    expect(at(110_001)[0]).toMatchObject({ kmLeft: -1, isOverdue: true });
  });

  it('with both, shows as soon as either is near', () => {
    const both = { remindAfterMonths: 12, remindAfterKm: 10_000 };

    expect(due({ ...both, currentOdometerKm: 105_000 })).toEqual([]);
    expect(due({ ...both, currentOdometerKm: 109_800 })).toHaveLength(1);
    expect(due({ ...both, currentOdometerKm: 105_000 }, '2027-01-05')).toHaveLength(1);
  });

  it('follows the family settings', () => {
    const settings = { leadDays: 30, leadKm: 50 };

    expect(due({ remindAfterMonths: 12 }, '2026-12-11', settings)).toHaveLength(1);
    expect(due({ remindAfterKm: 10_000, currentOdometerKm: 109_900 }, TODAY, settings)).toEqual([]);
  });

  it('ends on the last day of a shorter month', () => {
    const [found] = due({ expenseDate: '2026-08-31', remindAfterMonths: 6 }, '2027-02-27');

    expect(found).toMatchObject({ dueDate: '2027-02-28', daysLeft: 1 });
  });

  it("puts overdue ones first, then sorts by car name and the app's category order", () => {
    const soon = { remindAfterKm: 10_000, currentOdometerKm: 109_900 };
    const late = { ...soon, currentOdometerKm: 111_000 };
    const found = dueReminders(
      [
        reminder({ ...soon, expenseId: 'e-1', vehicleName: 'car-b' }),
        reminder({ ...soon, expenseId: 'e-2', categoryKey: 'insurance', categorySortOrder: 70 }),
        reminder({ ...soon, expenseId: 'e-3', categoryKey: 'repair', categorySortOrder: 30 }),
        reminder({ ...late, expenseId: 'e-4', vehicleName: 'car-c' }),
      ],
      SETTINGS,
      TODAY,
      'en-US',
    );

    expect(found.map((item) => item.expenseId)).toEqual(['e-4', 'e-3', 'e-2', 'e-1']);
  });
});

describe('reminderClearedBy', () => {
  const entry = { vehicleId: 'car-1', categoryKey: 'maintenance', expenseDate: '2026-12-18' };

  it('finds the reminder of the same car and category', () => {
    expect(reminderClearedBy([reminder()], entry)?.expenseId).toBe('expense-1');
  });

  it('ignores another car, another category and an entry dated before the reminder', () => {
    expect(reminderClearedBy([reminder()], { ...entry, vehicleId: 'car-2' })).toBeUndefined();
    expect(reminderClearedBy([reminder()], { ...entry, categoryKey: 'repair' })).toBeUndefined();
    expect(
      reminderClearedBy([reminder()], { ...entry, expenseDate: '2026-01-09' }),
    ).toBeUndefined();
  });
});

describe('newerEntryThan', () => {
  const latest = [
    { id: 'expense-9', categoryKey: 'maintenance', expenseDate: '2026-06-01' },
    { id: 'expense-8', categoryKey: 'repair', expenseDate: '2026-01-01' },
  ];
  const entry = { categoryKey: 'maintenance', expenseDate: '2026-05-01' };

  it('finds a newer entry of the same category', () => {
    expect(newerEntryThan(latest, entry)?.id).toBe('expense-9');
  });

  it('ignores another category, an older or same-day entry, and the entry itself', () => {
    expect(newerEntryThan(latest, { ...entry, categoryKey: 'repair' })).toBeUndefined();
    expect(newerEntryThan(latest, { ...entry, expenseDate: '2026-06-01' })).toBeUndefined();
    expect(newerEntryThan(latest, { ...entry, expenseId: 'expense-9' })).toBeUndefined();
  });
});

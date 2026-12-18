import { describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import {
  dismissReminder,
  fetchOpenReminders,
  fetchReminderSettings,
  updateReminderSettings,
} from './reminderApi.js';

/** A chainable stand-in for a supabase-js query; awaiting it gives `result`. */
function mockQuery(result) {
  const query = {};
  for (const method of ['select', 'update', 'eq', 'is', 'single']) {
    query[method] = vi.fn(() => query);
  }
  query.then = (resolve) => resolve(result);
  vi.spyOn(supabase, 'from').mockReturnValue(query);
  return query;
}

describe('fetchOpenReminders', () => {
  it('maps the rows of open_reminders()', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({
      data: [
        {
          expense_id: 'expense-1',
          vehicle_id: 'car-1',
          vehicle_name: 'car-a',
          category_key: 'maintenance',
          category_sort_order: 20,
          expense_date: '2026-01-10',
          odometer_km: 100_000,
          remind_after_months: 12,
          remind_after_km: 10_000,
          current_odometer_km: 105_000,
        },
      ],
      error: null,
    });

    await expect(fetchOpenReminders()).resolves.toEqual([
      {
        expenseId: 'expense-1',
        vehicleId: 'car-1',
        vehicleName: 'car-a',
        categoryKey: 'maintenance',
        categorySortOrder: 20,
        expenseDate: '2026-01-10',
        odometerKm: 100_000,
        remindAfterMonths: 12,
        remindAfterKm: 10_000,
        currentOdometerKm: 105_000,
      },
    ]);
    expect(supabase.rpc).toHaveBeenCalledWith('open_reminders');
  });
});

describe('dismissReminder', () => {
  it('calls dismiss_reminder() for the expense', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: null, error: null });

    await dismissReminder('expense-1');

    expect(supabase.rpc).toHaveBeenCalledWith('dismiss_reminder', { p_expense_id: 'expense-1' });
  });

  it('fails when the reminder is gone', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({
      data: null,
      error: { code: 'P0002', message: 'reminder not found' },
    });

    await expect(dismissReminder('expense-1')).rejects.toMatchObject({ code: 'P0002' });
  });
});

describe('reminder settings', () => {
  it('reads them from the family', async () => {
    const query = mockQuery({
      data: { reminder_lead_days: 7, reminder_lead_km: 500 },
      error: null,
    });

    await expect(fetchReminderSettings('family-1')).resolves.toEqual({ leadDays: 7, leadKm: 500 });
    expect(query.eq).toHaveBeenCalledWith('id', 'family-1');
  });

  it('saves them, and fails when the user may not', async () => {
    const query = mockQuery({ data: [{ id: 'family-1' }], error: null });
    await updateReminderSettings('family-1', { leadDays: 30, leadKm: 50 });
    expect(query.update).toHaveBeenCalledWith({ reminder_lead_days: 30, reminder_lead_km: 50 });

    mockQuery({ data: [], error: null });
    await expect(
      updateReminderSettings('family-1', { leadDays: 30, leadKm: 50 }),
    ).rejects.toMatchObject({ code: '42501' });
  });
});

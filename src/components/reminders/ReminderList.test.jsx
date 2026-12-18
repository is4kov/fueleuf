import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_LANGUAGE } from '../../constants/i18n.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatKm } from '../../lib/format/formatKm.js';
import {
  dismissReminder,
  fetchOpenReminders,
  fetchReminderSettings,
} from '../../lib/reminders/reminderApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { tt, ttPattern } from '../../test/i18n.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import ReminderList from './ReminderList.jsx';

vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(),
  fetchReminderSettings: vi.fn(),
}));

const km = (value) => formatKm(value, DEFAULT_LANGUAGE);
const category = (key) => tt(`common:expenseCategories.${key}`);

/** Due on 20 December 2026. */
const INSURANCE = {
  expenseId: 'expense-1',
  vehicleId: 'car-1',
  vehicleName: 'car-a',
  categoryKey: 'insurance',
  categorySortOrder: 70,
  expenseDate: '2025-12-20',
  odometerKm: null,
  remindAfterMonths: 12,
  remindAfterKm: null,
  currentOdometerKm: 110_200,
};
/** Due at 110,000 km, 200 km ago. */
const SERVICE = {
  ...INSURANCE,
  expenseId: 'expense-2',
  vehicleId: 'car-2',
  vehicleName: 'car-b',
  categoryKey: 'maintenance',
  categorySortOrder: 20,
  odometerKm: 100_000,
  remindAfterMonths: null,
  remindAfterKm: 10_000,
};
/** A year away. */
const LATER = { ...INSURANCE, expenseId: 'expense-3', categoryKey: 'tax', remindAfterMonths: 24 };

const renderList = (props) =>
  renderWithProviders({ ui: <ReminderList familyId="family-1" {...props} /> });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 18, 12, 0));
  fetchOpenReminders.mockResolvedValue([INSURANCE, SERVICE, LATER]);
  fetchReminderSettings.mockResolvedValue({ leadDays: 7, leadKm: 500 });
  dismissReminder.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ReminderList', () => {
  it('shows due reminders of every car, overdue ones first', async () => {
    const { container } = renderList();

    const [first, second, ...rest] = await screen.findAllByRole('listitem');
    expect(rest).toEqual([]);
    expect(within(first).getByText(tt('reminders:list.overdue'))).toBeInTheDocument();
    expect(
      within(first).getByText(tt('reminders:list.dueKmPassed', { km: km(110_000), over: km(200) })),
    ).toBeInTheDocument();
    expect(within(second).getByText(tt('reminders:list.soon'))).toBeInTheDocument();
    expect(
      within(second).getByText(
        tt('reminders:list.dueDate', { date: formatDate('2026-12-20', DEFAULT_LANGUAGE) }),
      ),
    ).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it("shows one car's reminders only", async () => {
    renderList({ vehicleId: 'car-1' });

    expect(await screen.findAllByRole('listitem')).toHaveLength(1);
    expect(
      screen.getByRole('button', {
        name: tt('reminders:dismiss.label', { name: category('insurance') }),
      }),
    ).toBeInTheDocument();
  });

  it('dismisses a reminder after asking, and moves the focus to the confirmation', async () => {
    const user = userEvent.setup();
    renderList({ vehicleId: 'car-1' });

    await user.click(
      await screen.findByRole('button', {
        name: tt('reminders:dismiss.label', { name: category('insurance') }),
      }),
    );
    expect(dismissReminder).not.toHaveBeenCalled();
    fetchOpenReminders.mockResolvedValue([]);
    await user.click(screen.getByRole('button', { name: tt('reminders:dismiss.confirm') }));

    await waitFor(() => expect(screen.queryByRole('listitem')).not.toBeInTheDocument());
    expect(dismissReminder.mock.calls[0][0]).toBe('expense-1');
    expect(screen.getByText(tt('reminders:dismiss.done'))).toHaveFocus();
  });

  it('puts the focus back on Dismiss after Cancel', async () => {
    const user = userEvent.setup();
    renderList({ vehicleId: 'car-1' });
    const dismissButton = () =>
      screen.findByRole('button', {
        name: tt('reminders:dismiss.label', { name: category('insurance') }),
      });

    await user.click(await dismissButton());
    expect(screen.getByText(tt('reminders:dismiss.question'))).toHaveFocus();
    await user.click(screen.getByRole('button', { name: tt('common:actions.cancel') }));

    expect(await dismissButton()).toHaveFocus();
    expect(dismissReminder).not.toHaveBeenCalled();
  });

  it('clears the "dismissed" message when the next dismissal starts', async () => {
    const user = userEvent.setup();
    renderList();
    const dismissButtons = () =>
      screen.getAllByRole('button', { name: ttPattern('reminders:dismiss.label') });

    await screen.findAllByRole('listitem');
    fetchOpenReminders.mockResolvedValue([SERVICE]);
    await user.click(
      screen.getByRole('button', {
        name: tt('reminders:dismiss.label', {
          name: tt('reminders:list.item', { car: 'car-a', category: category('insurance') }),
        }),
      }),
    );
    await user.click(screen.getByRole('button', { name: tt('reminders:dismiss.confirm') }));
    expect(await screen.findByText(tt('reminders:dismiss.done'))).toBeInTheDocument();

    await user.click(dismissButtons()[0]);
    expect(screen.queryByText(tt('reminders:dismiss.done'))).not.toBeInTheDocument();
  });

  it('keeps the reminder when dismissing fails', async () => {
    const user = userEvent.setup();
    dismissReminder.mockRejectedValue(new Error('offline'));
    renderList({ vehicleId: 'car-1' });

    await user.click(
      await screen.findByRole('button', {
        name: tt('reminders:dismiss.label', { name: category('insurance') }),
      }),
    );
    await user.click(screen.getByRole('button', { name: tt('reminders:dismiss.confirm') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('common:errors.saveFailed'));
    expect(screen.getByRole('listitem')).toBeInTheDocument();
  });

  it('shows nothing when none is due, and a message when loading failed', async () => {
    fetchOpenReminders.mockResolvedValue([LATER]);
    const { unmount } = renderList();
    await waitFor(() => expect(fetchReminderSettings).toHaveBeenCalled());
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    unmount();

    fetchOpenReminders.mockRejectedValue(new Error('offline'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent(tt('reminders:list.loadFailed'));
  });
});

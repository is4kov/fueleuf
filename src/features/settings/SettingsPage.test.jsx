import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { signOut } from '../../lib/auth/authApi.js';
import { fetchMembership } from '../../lib/family/familyApi.js';
import { REMINDER_LEAD_DAYS_OPTIONS, REMINDER_LEAD_KM_OPTIONS } from '../../constants/limits.js';
import { DEFAULT_LANGUAGE } from '../../constants/i18n.js';
import { formatKm } from '../../lib/format/formatKm.js';
import i18n from '../../lib/i18n/i18n.js';
import { fetchReminderSettings, updateReminderSettings } from '../../lib/reminders/reminderApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { shown, tt } from '../../test/i18n.js';

vi.mock('../../lib/family/familyApi.js', () => ({ fetchMembership: vi.fn() }));
vi.mock('../../lib/reminders/reminderApi.js', () => ({
  fetchReminderSettings: vi.fn(),
  updateReminderSettings: vi.fn(),
}));
vi.mock('../../lib/auth/authApi.js', () => ({ signOut: vi.fn() }));

const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };

/** Renders the real routes at /settings for a family member. */
async function renderSettings() {
  const result = renderWithProviders({ routes, path: '/settings', session: SESSION });
  await screen.findByRole('heading', { level: 1, name: tt('settings:title') });
  return result;
}

describe('SettingsPage', () => {
  beforeEach(() => {
    fetchMembership.mockResolvedValue({
      id: 'member-1',
      displayName: 'member-a',
      role: 'member',
      family: { id: 'family-1', name: 'family-a' },
    });
    signOut.mockResolvedValue(undefined);
    fetchReminderSettings.mockResolvedValue({ leadDays: 7, leadKm: 500 });
    updateReminderSettings.mockResolvedValue(undefined);
  });

  it('shows the name and email, and is the current tab', async () => {
    await renderSettings();

    expect(screen.getByText('member-a')).toBeInTheDocument();
    expect(screen.getByText('driver@example.com')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('common:nav.settings') })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('switches the language', async () => {
    const user = userEvent.setup();
    await renderSettings();

    await user.selectOptions(
      screen.getByRole('combobox', { name: tt('common:language.label') }),
      'en-US',
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: tt('settings:title', { lng: 'en-US' }),
      }),
    ).toBeInTheDocument();
    expect(i18n.resolvedLanguage).toBe('en-US');
  });

  it('signs out', async () => {
    const user = userEvent.setup();
    await renderSettings();

    await user.click(screen.getByRole('button', { name: tt('common:actions.signOut') }));

    await waitFor(() => expect(signOut).toHaveBeenCalled());
  });

  it('says so when signing out failed', async () => {
    signOut.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    await renderSettings();

    await user.click(screen.getByRole('button', { name: tt('common:actions.signOut') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('settings:signOut.failed'));
  });

  it('has no accessibility violations', async () => {
    const { container } = await renderSettings();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  describe('reminders', () => {
    const daysList = () =>
      screen.findByRole('combobox', { name: tt('reminders:settings.leadDays') });
    const kmList = () => screen.findByRole('combobox', { name: tt('reminders:settings.leadKm') });
    const asAdmin = () =>
      fetchMembership.mockResolvedValue({
        id: 'member-1',
        displayName: 'member-a',
        role: 'admin',
        family: { id: 'family-1', name: 'family-a' },
      });
    const optionTexts = (list) =>
      within(list)
        .getAllByRole('option')
        .map((option) => shown(option.textContent));

    it('the admin picks how early they show from two lists', async () => {
      asAdmin();
      const user = userEvent.setup();
      const { container } = await renderSettings();

      expect(await daysList()).toHaveValue('7');
      expect(await kmList()).toHaveValue('500');
      expect(optionTexts(await daysList())).toEqual(
        REMINDER_LEAD_DAYS_OPTIONS.map((days) => tt(`reminders:settings.days.${days}`)),
      );
      expect(optionTexts(await kmList())).toEqual(
        REMINDER_LEAD_KM_OPTIONS.map((value) => shown(formatKm(value, DEFAULT_LANGUAGE))),
      );

      await user.selectOptions(await daysList(), '30');
      expect(await screen.findByText(tt('reminders:settings.saved'))).toBeInTheDocument();
      expect(updateReminderSettings).toHaveBeenLastCalledWith('family-1', {
        leadDays: 30,
        leadKm: 500,
      });

      await user.selectOptions(await kmList(), '50');
      await waitFor(() =>
        expect(updateReminderSettings).toHaveBeenLastCalledWith('family-1', {
          leadDays: 30,
          leadKm: 50,
        }),
      );
      expect(await getA11yViolations(container)).toEqual([]);
    });

    it('keeps the focus on a list after a choice and saves quick changes in order', async () => {
      asAdmin();
      const pending = [];
      updateReminderSettings.mockImplementation(
        () =>
          new Promise((resolve) => {
            pending.push(resolve);
          }),
      );
      const user = userEvent.setup();
      await renderSettings();

      await user.selectOptions(await daysList(), '30');
      expect(await daysList()).toHaveFocus();
      expect(await daysList()).toBeEnabled();
      await user.selectOptions(await kmList(), '50');

      // The second save waits for the first one.
      expect(updateReminderSettings).toHaveBeenCalledTimes(1);
      pending[0]();
      await waitFor(() => expect(updateReminderSettings).toHaveBeenCalledTimes(2));
      expect(updateReminderSettings).toHaveBeenLastCalledWith('family-1', {
        leadDays: 30,
        leadKm: 50,
      });
      pending[1]();
      expect(await screen.findByText(tt('reminders:settings.saved'))).toBeInTheDocument();
    });

    it('goes back to the saved choice when saving fails', async () => {
      asAdmin();
      updateReminderSettings.mockRejectedValue(new Error('offline'));
      const user = userEvent.setup();
      await renderSettings();

      await user.selectOptions(await daysList(), '2');

      expect(await screen.findByRole('alert')).toHaveTextContent(tt('common:errors.saveFailed'));
      expect(await daysList()).toHaveValue('7');
    });

    it('a member sees the values but cannot change them', async () => {
      await renderSettings();

      expect(await screen.findByText(tt('reminders:settings.days.7'))).toBeInTheDocument();
      expect(screen.getByText(tt('reminders:settings.adminOnly'))).toBeInTheDocument();
      expect(
        screen.queryByRole('combobox', { name: tt('reminders:settings.leadDays') }),
      ).not.toBeInTheDocument();
    });
  });
});

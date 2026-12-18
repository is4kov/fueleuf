import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME } from '../../constants/app.js';
import { fetchMembership } from '../../lib/family/familyApi.js';
import { fetchOpenReminders } from '../../lib/reminders/reminderApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import HomePage from './HomePage.jsx';
import { tt } from '../../test/i18n.js';

vi.mock('../../lib/family/familyApi.js', () => ({ fetchMembership: vi.fn() }));
vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(async () => []),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));

const renderHome = () =>
  renderWithProviders({ ui: <HomePage />, session: { user: { id: 'user-1' } } });

describe('HomePage', () => {
  beforeEach(() => {
    fetchMembership.mockResolvedValue({
      id: 'member-1',
      displayName: 'member-a',
      role: 'member',
      family: { id: 'family-1', name: 'family-a' },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the app name and a translated placeholder', () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1, name: APP_NAME })).toBeInTheDocument();
    expect(screen.getByText(tt('home:placeholder'))).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderHome();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('links to the install guide in a browser tab', () => {
    renderHome();
    expect(screen.getByRole('link', { name: tt('install:homeLink') })).toHaveAttribute(
      'href',
      '/install',
    );
  });

  it('hides the install link when the app runs installed', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    renderHome();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows due reminders with the car name', async () => {
    fetchOpenReminders.mockResolvedValue([
      {
        expenseId: 'expense-1',
        vehicleId: 'car-1',
        vehicleName: 'car-a',
        categoryKey: 'insurance',
        expenseDate: '2020-01-10',
        odometerKm: null,
        remindAfterMonths: 12,
        remindAfterKm: null,
        currentOdometerKm: null,
      },
    ]);
    renderHome();

    const name = tt('reminders:list.item', {
      car: 'car-a',
      category: tt('common:expenseCategories.insurance'),
    });
    expect(
      await screen.findByRole('button', { name: tt('reminders:dismiss.label', { name }) }),
    ).toBeInTheDocument();
  });
});

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME } from '../../constants/app.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';
import { DEFAULT_LANGUAGE } from '../../constants/i18n.js';
import { HISTORY_RECENT_DAYS, HOME_LATEST_EXPENSES } from '../../constants/limits.js';
import { todayIsoDate } from '../../lib/date/isoDate.js';
import { fetchExpenseHistory, fetchExpenseTotals } from '../../lib/expenses/expenseApi.js';
import { fetchMemberDirectory, fetchMembership } from '../../lib/family/familyApi.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import { fetchOpenReminders } from '../../lib/reminders/reminderApi.js';
import { fetchFuelTypes, fetchVehicles } from '../../lib/vehicles/vehicleApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { shown, tt } from '../../test/i18n.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import HomePage from './HomePage.jsx';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchMemberDirectory: vi.fn(),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(),
  fetchVehicles: vi.fn(),
}));
vi.mock('../../lib/expenses/expenseApi.js', () => ({
  fetchExpenseHistory: vi.fn(),
  fetchExpenseTotals: vi.fn(),
}));
vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));

const membership = (role) => ({
  id: 'member-1',
  displayName: 'member-a',
  role,
  family: { id: 'family-1', name: 'family-a' },
});
const car = (id, name, isArchived = false) => ({ id, name, isArchived, fuelTypes: ['petrol'] });
const CARS = [car('car-1', 'car-a'), car('car-2', 'car-b'), car('car-3', 'car-c', true)];
const totalsRow = (vehicleId, amountMinor, bonusMinor = 0) => ({
  vehicleId,
  year: 2026,
  categoryKey: 'fuel',
  currency: DEFAULT_CURRENCY,
  amountMinor,
  bonusMinor,
  entryCount: 2,
});
const expense = (id) => ({
  id,
  vehicleId: 'car-1',
  categoryKey: 'wash',
  expenseDate: '2026-12-05',
  amountMinor: 35_000,
  bonusMinor: null,
  isFree: false,
  currency: DEFAULT_CURRENCY,
  odometerKm: null,
  fuelType: null,
  quantity: null,
  description: null,
  driverName: 'member-a',
  isDriverActive: true,
  createdAt: '2026-12-05T10:00:00Z',
  createdBy: 'user-1',
  updatedAt: '2026-12-05T10:00:00Z',
  updatedBy: 'user-1',
  photoCount: 0,
  latitude: null,
  longitude: null,
});

const money = (amountMinor) => shown(formatMoney(amountMinor, DEFAULT_CURRENCY, DEFAULT_LANGUAGE));
const renderHome = () =>
  renderWithProviders({ ui: <HomePage />, session: { user: { id: 'user-1' } } });
/** Waits for the car section and returns the link of one car. */
const findCar = async (name) => {
  const section = await screen.findByRole('region', { name: tt('home:cars.title') });
  return within(section).getByText(name).closest('a');
};
const findEntries = () => screen.findByRole('region', { name: tt('home:entries.title') });

describe('HomePage', () => {
  beforeEach(() => {
    fetchMembership.mockResolvedValue(membership('member'));
    fetchMemberDirectory.mockResolvedValue(
      new Map([['user-1', { displayName: 'member-a', isActive: true }]]),
    );
    fetchVehicles.mockResolvedValue(CARS);
    fetchFuelTypes.mockResolvedValue([{ key: 'petrol', unit: 'l' }]);
    fetchOpenReminders.mockResolvedValue([]);
    fetchExpenseTotals.mockReset().mockResolvedValue([totalsRow('car-1', 648_050)]);
    fetchExpenseHistory.mockReset().mockResolvedValue({
      expenses: ['e-1', 'e-2', 'e-3', 'e-4', 'e-5'].map(expense),
      hasMore: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('has the app name as its heading and a link to add an expense', () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1, name: APP_NAME })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('expenses:new.title') })).toHaveAttribute(
      'href',
      '/expenses/new',
    );
  });

  it('has no accessibility violations', async () => {
    const { container } = renderHome();
    await findEntries();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('shows what each active car cost lately and links to its expenses', async () => {
    renderHome();

    const carA = await findCar('car-a');
    expect(carA).toHaveTextContent(money(648_050));
    expect(carA).toHaveTextContent(tt('expenses:history.totals.entries', { count: 2 }));
    expect(carA).toHaveAttribute('href', '/expenses?car=car-1');
    // No entries in the period: the car is still listed. Archived cars are not.
    expect(await findCar('car-b')).toHaveTextContent(tt('home:cars.none'));
    expect(screen.queryByText('car-c')).not.toBeInTheDocument();
  });

  it('asks for the totals of the last days, today included', async () => {
    renderHome();
    await findEntries();

    const [{ vehicleId, from, to }] = fetchExpenseTotals.mock.calls[0];
    expect(vehicleId).toBeNull();
    expect(to).toBe(todayIsoDate());
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBe(HISTORY_RECENT_DAYS - 1);
  });

  it('shows bonuses on their own line', async () => {
    fetchExpenseTotals.mockResolvedValue([totalsRow('car-1', 100_000, 15_000)]);
    renderHome();

    expect(await findCar('car-a')).toHaveTextContent(
      shown(
        tt('expenses:history.totals.bonus', {
          amount: formatMoney(15_000, DEFAULT_CURRENCY, DEFAULT_LANGUAGE),
        }),
      ),
    );
  });

  it('shows the newest entries, which open in place, and a link to all', async () => {
    renderHome();

    const entries = await findEntries();
    const items = within(entries).getAllByRole('listitem');
    expect(items).toHaveLength(HOME_LATEST_EXPENSES);
    const summary = within(items[0]).getByText(tt('common:expenseCategories.wash'));
    await userEvent.click(summary);
    expect(summary.closest('details')).toHaveProperty('open', true);
    expect(within(entries).getByRole('link', { name: tt('home:entries.all') })).toHaveAttribute(
      'href',
      '/expenses',
    );
  });

  it('says when there are no expenses yet', async () => {
    fetchExpenseTotals.mockResolvedValue([]);
    fetchExpenseHistory.mockResolvedValue({ expenses: [], hasMore: false });
    renderHome();

    expect(
      within(await findEntries()).getByText(tt('expenses:history.empty.none')),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: tt('home:entries.all') })).not.toBeInTheDocument();
  });

  it('offers the admin of a family without cars to add one, instead of an expense', async () => {
    fetchMembership.mockResolvedValue(membership('admin'));
    fetchVehicles.mockResolvedValue([]);
    fetchExpenseHistory.mockResolvedValue({ expenses: [], hasMore: false });
    renderHome();

    expect(await screen.findByText(tt('cars:list.emptyAdmin'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('cars:list.add') })).toHaveAttribute(
      'href',
      '/cars/new',
    );
    expect(screen.queryByRole('link', { name: tt('expenses:new.title') })).not.toBeInTheDocument();
  });

  it('tells a member of a family without cars that the admin adds them', async () => {
    fetchVehicles.mockResolvedValue([]);
    fetchExpenseHistory.mockResolvedValue({ expenses: [], hasMore: false });
    renderHome();

    expect(await screen.findByText(tt('cars:list.emptyMember'))).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: tt('cars:list.add') })).not.toBeInTheDocument();
  });

  it.each(['admin', 'member'])(
    'keeps the entries when all cars are archived, without saying there are no cars (%s)',
    async (role) => {
      fetchMembership.mockResolvedValue(membership(role));
      fetchVehicles.mockResolvedValue([car('car-1', 'car-a', true)]);
      renderHome();

      expect(within(await findEntries()).getAllByText('car-a')).toHaveLength(HOME_LATEST_EXPENSES);
      expect(screen.queryByText(tt('cars:list.emptyAdmin'))).not.toBeInTheDocument();
      expect(screen.queryByText(tt('cars:list.emptyMember'))).not.toBeInTheDocument();
      expect(screen.queryAllByRole('link', { name: tt('cars:list.add') })).toHaveLength(
        role === 'admin' ? 1 : 0,
      );
    },
  );

  it('offers to try again when the summary does not load', async () => {
    fetchExpenseTotals.mockRejectedValueOnce(new Error('offline'));
    renderHome();

    expect(await screen.findByText(tt('expenses:history.loadFailed'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('expenses:new.title') })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: tt('expenses:history.retry') }));
    expect(await findCar('car-a')).toHaveTextContent(money(648_050));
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
    expect(screen.queryByRole('link', { name: tt('install:homeLink') })).not.toBeInTheDocument();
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

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { STORAGE_KEYS } from '../../constants/storage.js';
import {
  createExpense,
  deleteExpense,
  fetchExpense,
  fetchExpenseCategories,
  fetchLatestExpenses,
  fetchOdometerNeighbors,
  updateExpense,
} from '../../lib/expenses/expenseApi.js';
import { fetchFamilyMembers, fetchMembership } from '../../lib/family/familyApi.js';
import { fetchFuelTypes, fetchVehicles } from '../../lib/vehicles/vehicleApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { SIGN } from '../../test/money.js';
import { tt } from '../../test/i18n.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchFamilyMembers: vi.fn(),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(),
  fetchVehicles: vi.fn(),
}));
vi.mock('../../lib/expenses/expenseApi.js', () => ({
  createExpense: vi.fn(),
  deleteExpense: vi.fn(),
  fetchExpense: vi.fn(),
  fetchExpenseCategories: vi.fn(),
  fetchLatestExpenses: vi.fn(),
  fetchOdometerNeighbors: vi.fn(),
  updateExpense: vi.fn(),
}));

/** Field labels, read from the locale files when a test runs (they are loaded in the test setup). */
const amountLabel = () => tt('expenses:form.amount', { currency: SIGN });
const litersLabel = () => tt('expenses:form.quantity', { unit: tt('common:fuelUnits.l') });

const FAMILY = { id: 'family-1', name: 'family-a' };
const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };
const GREY = {
  id: 'car-1',
  name: 'car-a',
  make: null,
  model: null,
  year: null,
  plate: null,
  initialOdometerKm: 0,
  isArchived: false,
  fuelTypes: ['petrol', 'lpg'],
};
const BLUE = { ...GREY, id: 'car-2', name: 'car-e', fuelTypes: ['diesel'] };
const OLD = { ...GREY, id: 'car-3', name: 'car-d', isArchived: true, fuelTypes: ['petrol'] };
const REPAIR = {
  id: 'expense-1',
  vehicleId: 'car-1',
  categoryKey: 'repair',
  expenseDate: '2026-12-05',
  amountMinor: 350_000,
  currency: DEFAULT_CURRENCY,
  odometerKm: 120_500,
  fuelType: null,
  quantity: null,
  pricePerUnitMinor: null,
  isFullTank: null,
  description: 'note-a',
  driverMemberId: 'member-2',
  driverName: 'member-b',
  isDriverActive: true,
};

/**
 * Renders the real routes at `path` for a member (or the admin).
 * @param {string | { pathname: string, state?: object }} path
 * @param {{ role?: 'admin' | 'member' }} [options]
 */
async function renderAt(path, { role = 'member' } = {}) {
  fetchMembership.mockResolvedValue({
    id: 'member-1',
    displayName: 'member-a',
    role,
    family: FAMILY,
  });
  const result = renderWithProviders({ routes, path, session: SESSION });
  await screen.findByRole('heading', { level: 1 });
  return result;
}

beforeEach(() => {
  fetchFamilyMembers.mockResolvedValue([
    { id: 'member-1', userId: 'user-1', displayName: 'member-a', role: 'admin' },
    { id: 'member-2', userId: 'user-2', displayName: 'member-b', role: 'member' },
  ]);
  fetchVehicles.mockResolvedValue([GREY, BLUE, OLD]);
  fetchFuelTypes.mockResolvedValue([
    { key: 'petrol', unit: 'l' },
    { key: 'diesel', unit: 'l' },
    { key: 'lpg', unit: 'l' },
  ]);
  fetchExpenseCategories.mockResolvedValue(['fuel', 'repair', 'other']);
  fetchLatestExpenses.mockResolvedValue([]);
  fetchOdometerNeighbors.mockResolvedValue({ previous: null, next: null });
  fetchExpense.mockResolvedValue(REPAIR);
  createExpense.mockResolvedValue('expense-9');
  updateExpense.mockResolvedValue(undefined);
  deleteExpense.mockResolvedValue(undefined);
});

describe('NewExpensePage', () => {
  it('is the Add tab; saves for the car in the link and goes back with a notice', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt({
      pathname: '/expenses/new',
      search: '?car=car-2',
      state: { returnTo: '/cars/car-2' },
    });

    expect(screen.getByRole('link', { name: tt('common:nav.add') })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const car = await screen.findByLabelText(tt('expenses:form.car'));
    expect(car).toHaveValue('car-2');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).not.toContain(
      'car-d',
    );
    expect(screen.getByLabelText(tt('expenses:form.driver'))).toHaveValue('member-1');
    expect(await getA11yViolations(container)).toEqual([]);

    await user.selectOptions(screen.getByLabelText(tt('expenses:form.category')), 'fuel');
    await user.type(screen.getByLabelText(amountLabel()), '1999,90');
    await user.type(screen.getByLabelText(litersLabel()), '38');
    await user.type(screen.getByLabelText(tt('expenses:form.odometer')), '50 000');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-2'));
    expect(createExpense).toHaveBeenCalledWith(
      'family-1',
      expect.objectContaining({
        vehicleId: 'car-2',
        categoryKey: 'fuel',
        fuelType: 'diesel',
        amountMinor: 199_990,
        quantity: 38,
        odometerKm: 50_000,
        driverMemberId: 'member-1',
      }),
    );
    expect(await screen.findByText(tt('expenses:notices.saved'))).toHaveAttribute('role', 'status');
    expect(localStorage.getItem(STORAGE_KEYS.LAST_CAR)).toBe('car-2');
  });

  it('pre-fills a draft passed in the navigation state', async () => {
    await renderAt({
      pathname: '/expenses/new',
      state: {
        draft: { vehicleId: 'car-1', categoryKey: 'fuel', amountMinor: 125_050, quantity: 25.5 },
      },
    });

    expect(await screen.findByLabelText(amountLabel())).toHaveValue('1250,50');
    expect(screen.getByLabelText(tt('expenses:form.car'))).toHaveValue('car-1');
    expect(screen.getByLabelText(litersLabel())).toHaveValue('25,5');
  });

  it('explains a car archived while the form was open', async () => {
    createExpense.mockRejectedValue({ code: '22023', hint: 'vehicle_archived' });
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.selectOptions(await screen.findByLabelText(tt('expenses:form.category')), 'other');
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('expenses:errors.carArchived'));
  });

  it('asks the admin to add a car first when there is no active car', async () => {
    fetchVehicles.mockResolvedValue([OLD]);
    await renderAt('/expenses/new', { role: 'admin' });

    expect(await screen.findByText(tt('expenses:new.noCarsAdmin'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('expenses:new.addCar') })).toHaveAttribute(
      'href',
      '/cars/new',
    );
    expect(screen.queryByLabelText(tt('expenses:form.car'))).not.toBeInTheDocument();
  });
});

describe('EditExpensePage', () => {
  it('saves changes and goes back to the car with a notice', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt('/expenses/expense-1/edit');

    const amount = await screen.findByLabelText(amountLabel());
    expect(amount).toHaveValue('3500');
    expect(screen.getByLabelText(tt('expenses:form.driver'))).toHaveValue('member-2');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.clear(amount);
    await user.type(amount, '3600');
    await user.click(screen.getByRole('button', { name: tt('expenses:edit.submit') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(updateExpense).toHaveBeenCalledWith(
      'expense-1',
      expect.objectContaining({ amountMinor: 360_000, description: 'note-a' }),
    );
    expect(fetchOdometerNeighbors).toHaveBeenCalledWith('car-1', '2026-12-05', 'expense-1');
    expect(await screen.findByText(tt('expenses:notices.saved'))).toHaveAttribute('role', 'status');
  });

  it('deletes after a confirmation', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/expenses/expense-1/edit');

    await user.click(await screen.findByRole('button', { name: tt('expenses:delete.action') }));
    expect(screen.getByText(tt('expenses:delete.question'))).toHaveFocus();
    await user.click(screen.getByRole('button', { name: tt('expenses:delete.confirm') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(deleteExpense).toHaveBeenCalledWith('expense-1');
    expect(await screen.findByText(tt('expenses:notices.deleted'))).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('keeps a former driver and an archived car of an old entry', async () => {
    fetchExpense.mockResolvedValue({
      ...REPAIR,
      vehicleId: 'car-3',
      driverMemberId: 'member-0',
      driverName: 'member-f',
    });
    await renderAt('/expenses/expense-1/edit');

    expect(await screen.findByLabelText(tt('expenses:form.car'))).toHaveValue('car-3');
    expect(screen.getByText(tt('expenses:edit.archivedCar'))).toBeInTheDocument();
    expect(screen.getByLabelText(tt('expenses:form.driver'))).toHaveValue('member-0');
    expect(
      screen.getByRole('option', { name: tt('expenses:form.formerMember', { name: 'member-f' }) }),
    ).toBeInTheDocument();
  });

  it('explains a missing or deleted expense', async () => {
    fetchExpense.mockResolvedValue(null);
    await renderAt('/expenses/gone/edit');

    expect(await screen.findByText(tt('expenses:notFound'))).toBeInTheDocument();
  });
});

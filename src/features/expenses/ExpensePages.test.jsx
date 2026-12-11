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

const FAMILY = { id: 'family-1', name: 'Test family' };
const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };
const GREY = {
  id: 'car-1',
  name: 'Сіра',
  make: null,
  model: null,
  year: null,
  plate: null,
  initialOdometerKm: 0,
  isArchived: false,
  fuelTypes: ['petrol', 'lpg'],
};
const BLUE = { ...GREY, id: 'car-2', name: 'Синя', fuelTypes: ['diesel'] };
const OLD = { ...GREY, id: 'car-3', name: 'Стара', isArchived: true, fuelTypes: ['petrol'] };
const REPAIR = {
  id: 'expense-1',
  vehicleId: 'car-1',
  categoryKey: 'repair',
  expenseDate: '2026-12-05',
  amountMinor: 350_000,
  currency: 'UAH',
  odometerKm: 120_500,
  fuelType: null,
  quantity: null,
  pricePerUnitMinor: null,
  isFullTank: null,
  description: 'Колодки',
  driverMemberId: 'member-2',
  driverName: 'Водій Два',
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
    displayName: 'Водій Один',
    role,
    family: FAMILY,
  });
  const result = renderWithProviders({ routes, path, session: SESSION });
  await screen.findByRole('heading', { level: 1 });
  return result;
}

beforeEach(() => {
  fetchFamilyMembers.mockResolvedValue([
    { id: 'member-1', userId: 'user-1', displayName: 'Водій Один', role: 'admin' },
    { id: 'member-2', userId: 'user-2', displayName: 'Водій Два', role: 'member' },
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

    expect(screen.getByRole('link', { name: 'Додати' })).toHaveAttribute('aria-current', 'page');
    const car = await screen.findByLabelText('Авто');
    expect(car).toHaveValue('car-2');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).not.toContain(
      'Стара',
    );
    expect(screen.getByLabelText('Водій')).toHaveValue('member-1');
    expect(await getA11yViolations(container)).toEqual([]);

    await user.selectOptions(screen.getByLabelText('Категорія'), 'fuel');
    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '1999,90');
    await user.type(screen.getByLabelText('Кількість, л'), '38');
    await user.type(screen.getByLabelText('Пробіг, км'), '50 000');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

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
    expect(await screen.findByText('Витрату збережено.')).toHaveAttribute('role', 'status');
    expect(localStorage.getItem(STORAGE_KEYS.LAST_CAR)).toBe('car-2');
  });

  it('pre-fills a draft passed in the navigation state', async () => {
    await renderAt({
      pathname: '/expenses/new',
      state: {
        draft: { vehicleId: 'car-1', categoryKey: 'fuel', amountMinor: 125_050, quantity: 25.5 },
      },
    });

    expect(await screen.findByLabelText(`Сплачено всього, ${SIGN}`)).toHaveValue('1250,50');
    expect(screen.getByLabelText('Авто')).toHaveValue('car-1');
    expect(screen.getByLabelText('Кількість, л')).toHaveValue('25,5');
  });

  it('explains a car archived while the form was open', async () => {
    createExpense.mockRejectedValue({ code: '22023', hint: 'vehicle_archived' });
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.selectOptions(await screen.findByLabelText('Категорія'), 'other');
    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Це авто перенесли в архів. Оберіть інше авто.',
    );
  });

  it('asks the admin to add a car first when there is no active car', async () => {
    fetchVehicles.mockResolvedValue([OLD]);
    await renderAt('/expenses/new', { role: 'admin' });

    expect(
      await screen.findByText('Ще немає жодного авто. Спершу додайте авто.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Додати авто' })).toHaveAttribute('href', '/cars/new');
    expect(screen.queryByLabelText('Авто')).not.toBeInTheDocument();
  });
});

describe('EditExpensePage', () => {
  it('saves changes and goes back to the car with a notice', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt('/expenses/expense-1/edit');

    const amount = await screen.findByLabelText(`Сплачено всього, ${SIGN}`);
    expect(amount).toHaveValue('3500');
    expect(screen.getByLabelText('Водій')).toHaveValue('member-2');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.clear(amount);
    await user.type(amount, '3600');
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(updateExpense).toHaveBeenCalledWith(
      'expense-1',
      expect.objectContaining({ amountMinor: 360_000, description: 'Колодки' }),
    );
    expect(fetchOdometerNeighbors).toHaveBeenCalledWith('car-1', '2026-12-05', 'expense-1');
    expect(await screen.findByText('Витрату збережено.')).toHaveAttribute('role', 'status');
  });

  it('deletes after a confirmation', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/expenses/expense-1/edit');

    await user.click(await screen.findByRole('button', { name: 'Видалити витрату' }));
    expect(screen.getByText(/Видалити цю витрату\?/)).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Видалити' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(deleteExpense).toHaveBeenCalledWith('expense-1');
    expect(await screen.findByText('Витрату видалено.')).toHaveAttribute('role', 'status');
  });

  it('keeps a former driver and an archived car of an old entry', async () => {
    fetchExpense.mockResolvedValue({
      ...REPAIR,
      vehicleId: 'car-3',
      driverMemberId: 'member-0',
      driverName: 'Колишній',
    });
    await renderAt('/expenses/expense-1/edit');

    expect(await screen.findByLabelText('Авто')).toHaveValue('car-3');
    expect(screen.getByText(/Це авто в архіві/)).toBeInTheDocument();
    expect(screen.getByLabelText('Водій')).toHaveValue('member-0');
    expect(screen.getByRole('option', { name: 'Колишній (колишній учасник)' })).toBeInTheDocument();
  });

  it('explains a missing or deleted expense', async () => {
    fetchExpense.mockResolvedValue(null);
    await renderAt('/expenses/gone/edit');

    expect(await screen.findByText('Такої витрати немає, або її видалили.')).toBeInTheDocument();
  });
});

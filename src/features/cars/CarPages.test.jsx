import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { fetchExpenseCategories, fetchLatestExpenses } from '../../lib/expenses/expenseApi.js';
import { fetchMembership } from '../../lib/family/familyApi.js';
import {
  createVehicle,
  fetchFuelTypes,
  fetchVehicles,
  setVehicleArchived,
  updateVehicle,
} from '../../lib/vehicles/vehicleApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { SIGN } from '../../test/money.js';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchFamilyMembers: vi.fn(async () => []),
}));
vi.mock('../../lib/family/inviteApi.js', () => ({
  createInvite: vi.fn(),
  fetchActiveInvites: vi.fn(async () => []),
  revokeInvite: vi.fn(),
}));
vi.mock('../../lib/expenses/expenseApi.js', () => ({
  fetchExpenseCategories: vi.fn(),
  fetchLatestExpenses: vi.fn(),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(),
  fetchVehicles: vi.fn(),
  createVehicle: vi.fn(),
  updateVehicle: vi.fn(),
  setVehicleArchived: vi.fn(),
}));

const FAMILY = { id: 'family-1', name: 'Test family' };
const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };
const FUEL_TYPES = [
  { key: 'petrol', unit: 'l' },
  { key: 'diesel', unit: 'l' },
  { key: 'lpg', unit: 'l' },
  { key: 'cng', unit: 'm3' },
  { key: 'electric', unit: 'kwh' },
];
const GREY = {
  id: 'car-1',
  name: 'Сіра',
  make: 'Make',
  model: 'Model',
  year: 2015,
  plate: 'AA0000AA',
  initialOdometerKm: 120000,
  isArchived: false,
  fuelTypes: ['petrol', 'lpg'],
};
const OLD = {
  ...GREY,
  id: 'car-2',
  name: 'Стара',
  plate: null,
  isArchived: true,
  fuelTypes: ['diesel'],
};

/**
 * Renders the real routes at `path` for an admin or a member.
 * @param {string | { pathname: string, state?: object }} path
 * @param {{ role?: 'admin' | 'member' }} [options]
 */
async function renderAt(path, { role = 'admin' } = {}) {
  fetchMembership.mockResolvedValue({ id: 'member-1', displayName: 'Alex', role, family: FAMILY });
  const result = renderWithProviders({ routes, path, session: SESSION });
  await screen.findByRole('heading', { level: 1 });
  return result;
}

beforeEach(() => {
  fetchExpenseCategories.mockResolvedValue(['fuel', 'repair', 'other']);
  fetchLatestExpenses.mockResolvedValue([]);
  fetchFuelTypes.mockResolvedValue(FUEL_TYPES);
  fetchVehicles.mockResolvedValue([GREY, OLD]);
  createVehicle.mockResolvedValue('car-3');
  updateVehicle.mockResolvedValue(undefined);
  setVehicleArchived.mockResolvedValue(undefined);
});

describe('CarsPage', () => {
  it('lists active cars and keeps archived ones in a collapsed section', async () => {
    const { container } = await renderAt('/cars');

    const link = await screen.findByRole('link', { name: /Сіра/ });
    expect(link).toHaveAttribute('href', '/cars/car-1');
    expect(within(link).getByText('Make · Model · AA0000AA')).toBeInTheDocument();
    expect(within(link).getByText('Газ (LPG)')).toBeInTheDocument();
    expect(screen.getByText('Архів (1)').closest('details')).not.toHaveAttribute('open');
    expect(screen.getByRole('link', { name: 'Додати авто' })).toHaveAttribute('href', '/cars/new');
    expect(screen.getByRole('link', { name: 'Авто' })).toHaveAttribute('aria-current', 'page');
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('tells a member that the admin adds cars, without an add button', async () => {
    fetchVehicles.mockResolvedValue([]);
    await renderAt('/cars', { role: 'member' });

    expect(await screen.findByText(/Їх додає адміністратор/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Додати авто' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Архів/)).not.toBeInTheDocument();
  });
});

describe('CarPage', () => {
  it('shows the details and fuels, with Edit for the admin', async () => {
    const { container } = await renderAt('/cars/car-1');

    expect(screen.getByRole('heading', { level: 1, name: 'Сіра' })).toBeInTheDocument();
    expect(screen.getByText('Бензин')).toBeInTheDocument();
    expect(screen.getByText('2015')).toBeInTheDocument();
    expect(screen.getByText(/120\s000\sкм/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Редагувати' })).toHaveAttribute(
      'href',
      '/cars/car-1/edit',
    );
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('has no Edit for a member and leaves out empty fields', async () => {
    await renderAt('/cars/car-2', { role: 'member' });

    expect(screen.getByText(/Це авто в архіві/)).toBeInTheDocument();
    expect(screen.queryByText('Номер')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Редагувати' })).not.toBeInTheDocument();
  });

  it('lists the newest entry of each category, for reading only', async () => {
    fetchLatestExpenses.mockResolvedValue([
      {
        id: 'expense-2',
        categoryKey: 'repair',
        expenseDate: '2026-11-20',
        odometerKm: null,
        amountMinor: 0,
        bonusMinor: null,
        isFree: true,
        currency: 'UAH',
      },
      {
        id: 'expense-1',
        categoryKey: 'fuel',
        expenseDate: '2026-12-05',
        odometerKm: 120_500,
        odometerIsApprox: true,
        amountMinor: 200_050,
        bonusMinor: 30_000,
        currency: 'UAH',
      },
    ]);
    const { container } = await renderAt('/cars/car-1', { role: 'member' });

    const section = screen.getByRole('region', { name: 'Останні за категоріями' });
    const entries = await within(section).findAllByRole('listitem');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveTextContent(
      new RegExp(
        `Пальне.*≈\\s120\\s500\\sкм.*2\\s000,50\\s${SIGN}\\+\\s300,00\\s${SIGN}\\sбонусами`,
      ),
    );
    expect(entries[1]).toHaveTextContent(/Ремонт/);
    expect(entries[1]).not.toHaveTextContent(/бонусами/);
    expect(entries[1]).toHaveTextContent(/Ремонт.*Безкоштовно/);
    expect(
      within(section)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/expenses/new?car=car-1']);
    expect(fetchLatestExpenses).toHaveBeenCalledWith('car-1');
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('offers no new expense for an archived car', async () => {
    await renderAt('/cars/car-2');

    expect(await screen.findByText('Ще немає жодної витрати.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Додати витрату' })).not.toBeInTheDocument();
  });

  it('explains an unknown car', async () => {
    await renderAt('/cars/nope');
    expect(await screen.findByText("Такого авто немає у вашій сім'ї.")).toBeInTheDocument();
  });
});

describe('NewCarPage', () => {
  it('adds a bi-fuel car and goes back to the list', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/cars/new');

    await user.type(await screen.findByLabelText('Назва'), 'Нова');
    await user.click(screen.getByRole('checkbox', { name: 'Бензин' }));
    await user.click(screen.getByRole('checkbox', { name: 'Газ (LPG)' }));
    await user.click(screen.getByRole('button', { name: 'Додати авто' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars'));
    expect(createVehicle).toHaveBeenCalledWith(
      'family-1',
      expect.objectContaining({ name: 'Нова', fuelTypes: ['petrol', 'lpg'] }),
    );
  });

  it('is the skippable first-car step in onboarding, then goes on to invites', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt({
      pathname: '/cars/new',
      state: { fromOnboarding: true },
    });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Додайте перше авто' }),
    ).toBeInTheDocument();
    await screen.findByLabelText('Назва');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('link', { name: 'Пропустити' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/family/invite'));
    expect(router.state.location.state).toEqual({ fromOnboarding: true });
  });

  it('is for the admin only', async () => {
    await renderAt('/cars/new', { role: 'member' });
    expect(screen.getByRole('heading', { level: 1, name: 'Немає доступу' })).toBeInTheDocument();
  });
});

describe('EditCarPage', () => {
  it('saves changes and goes back to the car', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt('/cars/car-1/edit');

    const name = await screen.findByLabelText('Назва');
    expect(name).toHaveValue('Сіра');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.clear(name);
    await user.type(name, 'Сіра 2');
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(updateVehicle).toHaveBeenCalledWith(
      'car-1',
      expect.objectContaining({ name: 'Сіра 2', fuelTypes: ['petrol', 'lpg'] }),
    );
  });

  it('explains when a fuel in use cannot be removed', async () => {
    updateVehicle.mockRejectedValue(Object.assign(new Error('fk'), { code: '23503' }));
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    await user.click(await screen.findByRole('checkbox', { name: 'Газ (LPG)' }));
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Це пальне вже є в записах цього авто, тому його не можна прибрати.',
    );
  });

  it('archives a car after confirmation and goes to the list', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/cars/car-1/edit');

    await user.click(await screen.findByRole('button', { name: 'Перенести в архів' }));
    expect(screen.getByText(/Перенести Сіра в архів\?/)).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'В архів' }));

    expect(setVehicleArchived).toHaveBeenCalledWith('car-1', true);
    await waitFor(() => expect(router.state.location.pathname).toBe('/cars'));
  });

  it('holds archiving back while the form has unsaved changes', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    await user.type(await screen.findByLabelText('Назва'), ' 2');

    const archive = screen.getByRole('button', { name: 'Перенести в архів' });
    expect(archive).toBeDisabled();
    expect(archive).toHaveAccessibleDescription('Спершу збережіть зміни вище.');
  });

  it('cancels archiving', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    await user.click(await screen.findByRole('button', { name: 'Перенести в архів' }));
    await user.click(screen.getByRole('button', { name: 'Скасувати' }));

    expect(setVehicleArchived).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Перенести в архів' })).toBeInTheDocument();
  });

  it('restores an archived car', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-2/edit');

    await user.click(await screen.findByRole('button', { name: 'Повернути з архіву' }));
    expect(setVehicleArchived).toHaveBeenCalledWith('car-2', false);
  });
});

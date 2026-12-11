import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import {
  fetchExpenseCategories,
  fetchExpenseHistory,
  fetchExpenseTotals,
} from '../../lib/expenses/expenseApi.js';
import { fetchMemberDirectory, fetchMembership } from '../../lib/family/familyApi.js';
import { fetchFuelTypes, fetchVehicles } from '../../lib/vehicles/vehicleApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { SIGN } from '../../test/money.js';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchMemberDirectory: vi.fn(),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(),
  fetchVehicles: vi.fn(),
}));
vi.mock('../../lib/expenses/expenseApi.js', () => ({
  fetchExpenseCategories: vi.fn(),
  fetchExpenseHistory: vi.fn(),
  fetchExpenseTotals: vi.fn(),
}));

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
const OLD = { ...GREY, id: 'car-3', name: 'Стара', isArchived: true, fuelTypes: ['petrol'] };
const totalsRow = (vehicleId, year, categoryKey, amountMinor, entryCount = 1, bonusMinor = 0) => ({
  vehicleId,
  year,
  categoryKey,
  currency: 'UAH',
  amountMinor,
  bonusMinor,
  entryCount,
});
const expense = (id, overrides = {}) => ({
  id,
  vehicleId: 'car-1',
  categoryKey: 'repair',
  expenseDate: '2026-12-05',
  amountMinor: 350_000,
  bonusMinor: null,
  isFree: false,
  currency: 'UAH',
  odometerKm: 120_500,
  odometerIsApprox: false,
  fuelType: null,
  quantity: null,
  quantityIsApprox: false,
  pricePerUnitMinor: null,
  isFullTank: null,
  description: 'Колодки',
  driverMemberId: 'member-2',
  driverName: 'Водій Два',
  isDriverActive: true,
  createdAt: '2026-12-05T10:00:00Z',
  createdBy: 'user-2',
  updatedAt: '2026-12-05T10:00:00Z',
  updatedBy: 'user-2',
  ...overrides,
});

/** Renders the real routes at `path` (the Expenses tab with a query) for a member. */
async function renderAt(path = '/expenses') {
  const result = renderWithProviders({ routes, path, session: SESSION });
  // The first test pays for loading the lazy page module, which can take over a second on CI.
  await screen.findByRole('heading', { level: 1, name: 'Витрати' }, { timeout: 5000 });
  return result;
}

/** Normalizes the narrow no-break spaces Intl puts in numbers, for text matching. */
const plain = (text) => text.replace(/[\u00a0\u202f]/g, ' ');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 11, 12, 0));
  fetchMembership.mockResolvedValue({
    id: 'member-1',
    displayName: 'Водій Один',
    role: 'member',
    family: { id: 'family-1', name: 'Test family' },
  });
  fetchMemberDirectory.mockResolvedValue(
    new Map([
      ['user-1', { displayName: 'Водій Один', isActive: true }],
      ['user-2', { displayName: 'Водій Два', isActive: true }],
      ['user-4', { displayName: 'Сусід', isActive: false }],
    ]),
  );
  fetchFuelTypes.mockResolvedValue([
    { key: 'petrol', unit: 'l' },
    { key: 'lpg', unit: 'l' },
  ]);
  fetchVehicles.mockResolvedValue([GREY, OLD]);
  fetchExpenseCategories.mockResolvedValue(['fuel', 'repair', 'wash']);
  fetchExpenseTotals.mockResolvedValue([
    totalsRow('car-1', 2026, 'repair', 350_000),
    totalsRow('car-1', 2026, 'fuel', 150_000, 2, 50_000),
    totalsRow('car-3', 2026, 'wash', 20_000),
  ]);
  fetchExpenseHistory.mockResolvedValue({ expenses: [expense('e-1')], hasMore: false });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ExpensesPage', () => {
  it('is the Expenses tab: the last 30 days, car by car, archived cars marked', async () => {
    const { container } = await renderAt();
    const totals = await screen.findByRole('region', { name: 'Витрачено' });

    expect(screen.getByRole('link', { name: 'Витрати' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByLabelText('Авто')).toHaveValue('');
    expect(screen.getByLabelText('Період')).toHaveValue('last30');
    expect(fetchExpenseTotals).toHaveBeenCalledWith({
      vehicleId: null,
      from: '2026-11-12',
      to: '2026-12-11',
    });
    const cars = within(totals).getAllByRole('listitem');
    expect(cars).toHaveLength(2);
    expect(plain(cars[0].textContent)).toContain('Сіра');
    expect(plain(cars[0].textContent)).toContain(`5 000,00 ${SIGN}`);
    expect(plain(cars[0].textContent)).toContain('3 записи');
    expect(plain(cars[0].textContent)).toContain(`Оплачено бонусами: 500,00 ${SIGN}`);
    expect(plain(cars[1].textContent)).not.toContain('бонусами');
    expect(within(cars[1]).getByText('В архіві')).toBeInTheDocument();
    expect(plain(cars[1].textContent)).toContain(`200,00 ${SIGN}`);
    expect(plain(totals.textContent)).not.toContain('5 200,00');
    expect(within(screen.getByRole('region', { name: 'Записи' })).getByText('Водій: Водій Два'));
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('shows the sum per category on request, and per year when the period spans years', async () => {
    const user = userEvent.setup();
    fetchExpenseTotals.mockResolvedValue([
      totalsRow('car-1', 2026, 'repair', 350_000),
      totalsRow('car-1', 2025, 'fuel', 100_000),
    ]);
    await renderAt('/expenses?period=all');
    const totals = await screen.findByRole('region', { name: 'Витрачено' });

    expect(fetchExpenseTotals).toHaveBeenCalledWith({ vehicleId: null, from: null, to: null });
    const byYear = within(totals).getByLabelText('За роками');
    expect(plain(byYear.textContent)).toBe(`20263 500,00 ${SIGN}20251 000,00 ${SIGN}`);
    expect(within(totals).queryByText('Ремонт')).not.toBeInTheDocument();

    const toggle = within(totals).getByRole('button', { name: 'Показати за категоріями' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Сховати категорії');
    expect(within(totals).getByText('Пальне')).toBeInTheDocument();
    expect(within(totals).getByText('Ремонт')).toBeInTheDocument();
  });

  it('filters by car and keeps the choice in the link', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt();

    await user.selectOptions(screen.getByLabelText('Авто'), 'car-3');

    expect(router.state.location.search).toBe('?car=car-3');
    expect(fetchExpenseHistory).toHaveBeenLastCalledWith(
      { vehicleId: 'car-3', from: '2026-11-12', to: '2026-12-11' },
      0,
    );
  });

  it('marks the previous results as outdated while a new car loads', async () => {
    const user = userEvent.setup();
    await renderAt();
    const totals = await screen.findByRole('region', { name: 'Витрачено' });
    expect(totals.parentElement).toHaveAttribute('aria-busy', 'false');

    fetchExpenseTotals.mockReturnValue(new Promise(() => {}));
    await user.selectOptions(screen.getByLabelText('Авто'), 'car-3');

    expect(screen.getByRole('region', { name: 'Витрачено' }).parentElement).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('takes custom dates and refuses them in the wrong order', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/expenses?period=month');

    await user.selectOptions(screen.getByLabelText('Період'), 'custom');

    expect(screen.getByLabelText('З')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('По')).toHaveValue('2026-12-11');
    expect(router.state.location.search).toBe('?period=custom&from=2026-12-01&to=2026-12-11');

    fetchExpenseTotals.mockClear();
    await user.clear(screen.getByLabelText('По'));
    await user.type(screen.getByLabelText('По'), '2026-11-30');

    expect(screen.getByLabelText('По')).toHaveAccessibleDescription(
      'Дата початку пізніша за дату кінця.',
    );
    expect(screen.queryByRole('region', { name: 'Витрачено' })).not.toBeInTheDocument();
    expect(fetchExpenseTotals).not.toHaveBeenCalledWith(
      expect.objectContaining({ to: '2026-11-30' }),
    );
  });

  it('loads 10 more entries with "Show more"', async () => {
    const user = userEvent.setup();
    fetchExpenseHistory
      .mockResolvedValueOnce({ expenses: [expense('e-1')], hasMore: true })
      .mockResolvedValueOnce({
        expenses: [expense('e-2', { driverName: 'Водій Три' })],
        hasMore: false,
      });
    await renderAt();

    await user.click(await screen.findByRole('button', { name: 'Показати ще' }));

    const added = await screen.findByText('Водій: Водій Три');
    // Focus moves to the first new entry, as the button goes away.
    expect(added.closest('summary')).toHaveFocus();
    expect(fetchExpenseHistory).toHaveBeenLastCalledWith(expect.any(Object), 1);
    expect(screen.queryByRole('button', { name: 'Показати ще' })).not.toBeInTheDocument();
  });

  it('offers to show everything when the car and period have no entries', async () => {
    const user = userEvent.setup();
    fetchExpenseTotals.mockResolvedValue([]);
    fetchExpenseHistory.mockResolvedValue({ expenses: [], hasMore: false });
    const { router } = await renderAt('/expenses?car=car-1');

    expect(await screen.findByText('Немає витрат для цього авто й періоду.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Показати все' }));

    expect(router.state.location.search).toBe('?period=all');
    expect(await screen.findByText('Витрат ще немає.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Додати витрату' })).toHaveAttribute(
      'href',
      '/expenses/new',
    );
  });

  it('explains a failed load and tries again', async () => {
    const user = userEvent.setup();
    fetchExpenseTotals.mockRejectedValueOnce(new Error('offline'));
    await renderAt();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Не вдалося завантажити витрати. Перевірте з'єднання і спробуйте ще раз.",
    );
    await user.click(screen.getByRole('button', { name: 'Спробувати ще' }));

    expect(await screen.findByRole('region', { name: 'Витрачено' })).toBeInTheDocument();
  });

  it('shows all cars when the link names a car the family does not have', async () => {
    await renderAt('/expenses?car=gone');

    expect(await screen.findByRole('region', { name: 'Витрачено' })).toBeInTheDocument();
    expect(screen.getByLabelText('Авто')).toHaveValue('');
    expect(fetchExpenseTotals).toHaveBeenLastCalledWith(
      expect.objectContaining({ vehicleId: null }),
    );
  });

  it('opens an entry in place with every detail, who added and edited it, and Edit', async () => {
    const user = userEvent.setup();
    fetchExpenseHistory.mockResolvedValue({
      expenses: [
        expense('e-1', {
          categoryKey: 'fuel',
          amountMinor: 200_000,
          bonusMinor: 40_000,
          fuelType: 'lpg',
          quantity: 40,
          quantityIsApprox: true,
          odometerIsApprox: true,
          pricePerUnitMinor: 5_299,
          isFullTank: true,
          description: null,
          createdBy: 'user-4',
          updatedAt: '2026-12-06T08:30:00Z',
          updatedBy: 'user-1',
        }),
        expense('e-2', { createdBy: null, isDriverActive: false, amountMinor: 0, isFree: true }),
      ],
      hasMore: false,
    });
    const { container, router } = await renderAt('/expenses?car=car-1');
    const [fuel, repair] = within(
      await screen.findByRole('region', { name: 'Записи' }),
    ).getAllByRole('listitem');
    const fuelDetails = fuel.querySelector('details');

    expect(fuelDetails).not.toHaveAttribute('open');
    await user.click(fuel.querySelector('summary'));

    expect(fuelDetails).toHaveAttribute('open');
    const text = plain(fuel.textContent);
    expect(text).toContain('Газ (LPG)');
    expect(text).toContain('≈ 40 л');
    expect(text).toContain('Одометр≈ 120 500 км');
    expect(text).toContain(`+ 400,00 ${SIGN} бонусами`);
    expect(text).toContain(`Оплачено бонусами400,00 ${SIGN}`);
    // Money + bonuses per liter: (2 000 + 400) / 40.
    expect(text).toContain(`Сплачено за л≈ 60,00 ${SIGN}`);
    expect(text).toContain(`Ціна на колонці за л52,99 ${SIGN}`);
    expect(text).toContain('Повний бакТак');
    expect(text).toContain('Додано: Сусід (колишній учасник)');
    expect(text).toContain('Змінено: Водій Один');
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(repair.querySelector('summary'));
    expect(plain(repair.textContent)).toContain('Водій: Водій Два (колишній учасник)');
    expect(plain(repair.textContent)).toContain('Додано: Колишній учасник');
    expect(plain(repair.textContent)).not.toContain('Змінено');
    expect(plain(repair.textContent)).not.toContain('бонусами');
    expect(plain(repair.textContent)).not.toContain('≈');
    expect(plain(repair.textContent)).toContain('Безкоштовно');
    expect(plain(repair.textContent)).not.toContain(`0,00 ${SIGN}`);

    await user.click(within(fuel).getByRole('link', { name: 'Змінити' }));
    // The edit page loads lazily: the location changes once it has loaded.
    await waitFor(() => expect(router.state.location.pathname).toBe('/expenses/e-1/edit'));
    expect(router.state.location.state).toEqual({ returnTo: '/expenses?car=car-1' });
  });
});

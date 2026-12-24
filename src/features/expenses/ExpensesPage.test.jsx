import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import {
  fetchExpenseCategories,
  fetchExpenseHistory,
  fetchExpenseTotals,
} from '../../lib/expenses/expenseApi.js';
import { DEFAULT_LANGUAGE } from '../../constants/i18n.js';
import { fetchMemberDirectory, fetchMembership } from '../../lib/family/familyApi.js';
import { formatDateTime } from '../../lib/format/formatDateTime.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import { fetchExpensePhotos } from '../../lib/photos/expensePhotoApi.js';
import { fetchFuelTypes, fetchVehicles } from '../../lib/vehicles/vehicleApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { shown, tt, ttPattern } from '../../test/i18n.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchMemberDirectory: vi.fn(),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(),
  fetchVehicles: vi.fn(),
}));
vi.mock('../../lib/photos/expensePhotoApi.js', () => ({
  fetchExpensePhotos: vi.fn(),
}));
vi.mock('../../components/map/MapView.jsx', () => ({
  // Leaflet cannot draw in jsdom: a stand-in map with the same name.
  default: ({ labels }) => <div role="region" aria-label={labels.map} />,
}));
vi.mock('../../lib/expenses/expenseApi.js', () => ({
  fetchExpenseCategories: vi.fn(),
  fetchExpenseHistory: vi.fn(),
  fetchExpenseTotals: vi.fn(),
}));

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
const OLD = { ...GREY, id: 'car-3', name: 'car-d', isArchived: true, fuelTypes: ['petrol'] };
const totalsRow = (vehicleId, year, categoryKey, amountMinor, entryCount = 1, bonusMinor = 0) => ({
  vehicleId,
  year,
  categoryKey,
  currency: DEFAULT_CURRENCY,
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
  currency: DEFAULT_CURRENCY,
  odometerKm: 120_500,
  odometerIsApprox: false,
  fuelType: null,
  quantity: null,
  quantityIsApprox: false,
  pricePerUnitMinor: null,
  isFullTank: null,
  description: 'note-a',
  driverMemberId: 'member-2',
  driverName: 'member-b',
  isDriverActive: true,
  createdAt: '2026-12-05T10:00:00Z',
  createdBy: 'user-2',
  updatedAt: '2026-12-05T10:00:00Z',
  updatedBy: 'user-2',
  photoCount: 0,
  latitude: null,
  longitude: null,
  ...overrides,
});

/** Renders the real routes at `path` (the Expenses tab with a query) for a member. */
async function renderAt(path = '/expenses') {
  const result = renderWithProviders({ routes, path, session: SESSION });
  // The first test pays for loading the lazy page module, which can take over a second on CI.
  await screen.findByRole(
    'heading',
    { level: 1, name: tt('expenses:history.title') },
    { timeout: 5000 },
  );
  return result;
}

const lng = DEFAULT_LANGUAGE;
/** An amount in the default currency, as the app shows it. */
const money = (amountMinor) => shown(formatMoney(amountMinor, DEFAULT_CURRENCY, lng));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 11, 12, 0));
  fetchMembership.mockResolvedValue({
    id: 'member-1',
    displayName: 'member-a',
    role: 'member',
    family: { id: 'family-1', name: 'family-a' },
  });
  fetchMemberDirectory.mockResolvedValue(
    new Map([
      ['user-1', { displayName: 'member-a', isActive: true }],
      ['user-2', { displayName: 'member-b', isActive: true }],
      ['user-4', { displayName: 'member-e', isActive: false }],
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
    const totals = await screen.findByRole('region', { name: tt('expenses:history.totals.title') });

    expect(screen.getByRole('link', { name: tt('common:nav.expenses') })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByLabelText(tt('expenses:history.filters.car'))).toHaveValue('');
    expect(screen.getByLabelText(tt('expenses:history.filters.period'))).toHaveValue('last30');
    expect(fetchExpenseTotals).toHaveBeenCalledWith({
      vehicleId: null,
      from: '2026-11-12',
      to: '2026-12-11',
    });
    const cars = within(totals).getAllByRole('listitem');
    expect(cars).toHaveLength(2);
    expect(shown(cars[0].textContent)).toContain('car-a');
    expect(shown(cars[0].textContent)).toContain(money(500_000));
    expect(shown(cars[0].textContent)).toContain(
      tt('expenses:history.totals.entries', { count: 3 }),
    );
    expect(shown(cars[0].textContent)).toContain(
      tt('expenses:history.totals.bonus', { amount: money(50_000) }),
    );
    expect(cars[1].textContent).not.toMatch(ttPattern('expenses:history.totals.bonus'));
    expect(within(cars[1]).getByText(tt('expenses:history.totals.archived'))).toBeInTheDocument();
    expect(shown(cars[1].textContent)).toContain(money(20_000));
    expect(shown(totals.textContent)).not.toContain(money(520_000));
    expect(
      within(screen.getByRole('region', { name: tt('expenses:history.list.title') })).getByText(
        tt('expenses:history.item.driver', { name: 'member-b' }),
      ),
    ).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('shows the sum per category on request, and per year when the period spans years', async () => {
    const user = userEvent.setup();
    fetchExpenseTotals.mockResolvedValue([
      totalsRow('car-1', 2026, 'repair', 350_000),
      totalsRow('car-1', 2025, 'fuel', 100_000),
    ]);
    await renderAt('/expenses?period=all');
    const totals = await screen.findByRole('region', { name: tt('expenses:history.totals.title') });

    expect(fetchExpenseTotals).toHaveBeenCalledWith({ vehicleId: null, from: null, to: null });
    const byYear = within(totals).getByLabelText(tt('expenses:history.totals.byYear'));
    expect(shown(byYear.textContent)).toBe(`2026${money(350_000)}2025${money(100_000)}`);
    expect(
      within(totals).queryByText(tt('common:expenseCategories.repair')),
    ).not.toBeInTheDocument();

    const toggle = within(totals).getByRole('button', {
      name: tt('expenses:history.totals.showCategories'),
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent(tt('expenses:history.totals.hideCategories'));
    expect(within(totals).getByText(tt('common:expenseCategories.fuel'))).toBeInTheDocument();
    expect(within(totals).getByText(tt('common:expenseCategories.repair'))).toBeInTheDocument();
  });

  it('filters by car and keeps the choice in the link', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt();

    await user.selectOptions(screen.getByLabelText(tt('expenses:history.filters.car')), 'car-3');

    expect(router.state.location.search).toBe('?car=car-3');
    expect(fetchExpenseHistory).toHaveBeenLastCalledWith(
      { vehicleId: 'car-3', from: '2026-11-12', to: '2026-12-11' },
      0,
    );
  });

  it('marks the previous results as outdated while a new car loads', async () => {
    const user = userEvent.setup();
    await renderAt();
    const totals = await screen.findByRole('region', { name: tt('expenses:history.totals.title') });
    expect(totals.parentElement).toHaveAttribute('aria-busy', 'false');

    fetchExpenseTotals.mockReturnValue(new Promise(() => {}));
    await user.selectOptions(screen.getByLabelText(tt('expenses:history.filters.car')), 'car-3');

    expect(
      screen.getByRole('region', { name: tt('expenses:history.totals.title') }).parentElement,
    ).toHaveAttribute('aria-busy', 'true');
  });

  it('takes custom dates and refuses them in the wrong order', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/expenses?period=month');

    await user.selectOptions(
      screen.getByLabelText(tt('expenses:history.filters.period')),
      'custom',
    );

    expect(screen.getByLabelText(tt('expenses:history.filters.from'))).toHaveValue('2026-12-01');
    expect(screen.getByLabelText(tt('expenses:history.filters.to'))).toHaveValue('2026-12-11');
    expect(router.state.location.search).toBe('?period=custom&from=2026-12-01&to=2026-12-11');

    fetchExpenseTotals.mockClear();
    await user.clear(screen.getByLabelText(tt('expenses:history.filters.to')));
    await user.type(screen.getByLabelText(tt('expenses:history.filters.to')), '2026-11-30');

    expect(screen.getByLabelText(tt('expenses:history.filters.to'))).toHaveAccessibleDescription(
      tt('expenses:history.filters.rangeReversed'),
    );
    expect(
      screen.queryByRole('region', { name: tt('expenses:history.totals.title') }),
    ).not.toBeInTheDocument();
    expect(fetchExpenseTotals).not.toHaveBeenCalledWith(
      expect.objectContaining({ to: '2026-11-30' }),
    );
  });

  it('loads 10 more entries with "Show more"', async () => {
    const user = userEvent.setup();
    fetchExpenseHistory
      .mockResolvedValueOnce({ expenses: [expense('e-1')], hasMore: true })
      .mockResolvedValueOnce({
        expenses: [expense('e-2', { driverName: 'member-c' })],
        hasMore: false,
      });
    await renderAt();

    await user.click(
      await screen.findByRole('button', { name: tt('expenses:history.list.showMore') }),
    );

    const added = await screen.findByText(tt('expenses:history.item.driver', { name: 'member-c' }));
    // Focus moves to the first new entry, as the button goes away.
    expect(added.closest('summary')).toHaveFocus();
    expect(fetchExpenseHistory).toHaveBeenLastCalledWith(expect.any(Object), 1);
    expect(
      screen.queryByRole('button', { name: tt('expenses:history.list.showMore') }),
    ).not.toBeInTheDocument();
  });

  it('offers to show everything when the car and period have no entries', async () => {
    const user = userEvent.setup();
    fetchExpenseTotals.mockResolvedValue([]);
    fetchExpenseHistory.mockResolvedValue({ expenses: [], hasMore: false });
    const { router } = await renderAt('/expenses?car=car-1');

    expect(await screen.findByText(tt('expenses:history.empty.filtered'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: tt('expenses:history.empty.showAll') }));

    expect(router.state.location.search).toBe('?period=all');
    expect(await screen.findByText(tt('expenses:history.empty.none'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('expenses:history.empty.add') })).toHaveAttribute(
      'href',
      '/expenses/new',
    );
  });

  it('explains a failed load and tries again', async () => {
    const user = userEvent.setup();
    fetchExpenseTotals.mockRejectedValueOnce(new Error('offline'));
    await renderAt();

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('expenses:history.loadFailed'));
    await user.click(screen.getByRole('button', { name: tt('expenses:history.retry') }));

    expect(
      await screen.findByRole('region', { name: tt('expenses:history.totals.title') }),
    ).toBeInTheDocument();
  });

  it('shows all cars when the link names a car the family does not have', async () => {
    await renderAt('/expenses?car=gone');

    expect(
      await screen.findByRole('region', { name: tt('expenses:history.totals.title') }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(tt('expenses:history.filters.car'))).toHaveValue('');
    expect(fetchExpenseTotals).toHaveBeenLastCalledWith(
      expect.objectContaining({ vehicleId: null }),
    );
  });

  it('marks an entry with photos and shows them, full size on tap, once it is opened', async () => {
    // jsdom has no modal dialogs: open and close them as a browser would.
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
    const photo = (id) => ({
      id,
      storagePath: `family-1/e-1/${id}.jpg`,
      width: 20,
      height: 10,
      url: `https://example.com/${id}.jpg`,
    });
    fetchExpensePhotos.mockResolvedValue([photo('photo-1'), photo('photo-2')]);
    fetchExpenseHistory.mockResolvedValue({
      expenses: [expense('e-1', { photoCount: 2 })],
      hasMore: false,
    });
    const user = userEvent.setup();
    const { container } = await renderAt('/expenses?car=car-1');
    const [entry] = within(
      await screen.findByRole('region', { name: tt('expenses:history.list.title') }),
    ).getAllByRole('listitem');

    expect(
      within(entry).getByText(tt('expenses:history.item.hasPhotos', { count: 2 })),
    ).toBeInTheDocument();
    expect(fetchExpensePhotos).not.toHaveBeenCalled();
    await user.click(entry.querySelector('summary'));
    await user.click(
      await within(entry).findByRole('button', { name: tt('expenses:photos.open', { number: 2 }) }),
    );

    const viewer = screen.getByRole('dialog', {
      name: tt('expenses:photos.viewer.title', { number: 2, total: 2 }),
    });
    expect(within(viewer).getByRole('img')).toHaveAttribute(
      'src',
      'https://example.com/photo-2.jpg',
    );
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(
      within(viewer).getByRole('button', { name: tt('expenses:photos.viewer.previous') }),
    );
    expect(
      screen.getByRole('dialog', {
        name: tt('expenses:photos.viewer.title', { number: 1, total: 2 }),
      }),
    ).toBeInTheDocument();
    await user.click(
      within(viewer).getByRole('button', { name: tt('expenses:photos.viewer.close') }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchExpensePhotos).toHaveBeenCalledWith('e-1');
  });

  it('offers Edit to a member only on their own entries added within 24 hours', async () => {
    fetchExpenseHistory.mockResolvedValue({
      expenses: [
        expense('e-1', { createdBy: 'user-1', createdAt: '2026-12-11T08:00:00Z' }),
        expense('e-2', { createdBy: 'user-1', createdAt: '2026-12-05T10:00:00Z' }),
        expense('e-3', { createdBy: 'user-2', createdAt: '2026-12-11T08:00:00Z' }),
      ],
      hasMore: false,
    });
    await renderAt('/expenses?car=car-1');
    const items = within(
      await screen.findByRole('region', { name: tt('expenses:history.list.title') }),
    ).getAllByRole('listitem');
    const hasEdit = (item) =>
      within(item).queryByRole('link', { name: tt('expenses:history.item.edit'), hidden: true }) !==
      null;

    expect(items.map(hasEdit)).toEqual([true, false, false]);
  });

  it('opens an entry in place with every detail, who added and edited it, and Edit', async () => {
    const user = userEvent.setup();
    // The admin may change any entry (#39).
    fetchMembership.mockResolvedValue({
      id: 'member-1',
      displayName: 'member-a',
      role: 'admin',
      family: { id: 'family-1', name: 'family-a' },
    });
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
      await screen.findByRole('region', { name: tt('expenses:history.list.title') }),
    ).getAllByRole('listitem');
    const fuelDetails = fuel.querySelector('details');

    expect(fuelDetails).not.toHaveAttribute('open');
    await user.click(fuel.querySelector('summary'));

    expect(fuelDetails).toHaveAttribute('open');
    const text = shown(fuel.textContent);
    const liter = tt('common:fuelUnits.l');
    const approx = (value) => tt('common:approx', { value });
    expect(text).toContain(tt('common:fuelTypes.lpg'));
    expect(text).toContain(approx(`40 ${liter}`));
    expect(text).toContain(
      tt('expenses:history.item.odometer') + approx(shown(formatKm(120_500, lng))),
    );
    expect(text).toContain(tt('expenses:history.item.bonusLine', { amount: money(40_000) }));
    expect(text).toContain(tt('expenses:history.item.bonus') + money(40_000));
    // Money + bonuses per liter: (2 000 + 400) / 40.
    expect(text).toContain(
      tt('expenses:history.item.paidPerUnit', { unit: liter }) + approx(money(6_000)),
    );
    expect(text).toContain(tt('expenses:history.item.pumpPrice', { unit: liter }) + money(5_299));
    expect(text).toContain(tt('expenses:history.item.fullTank') + tt('expenses:history.item.yes'));
    expect(text).toContain(
      tt('expenses:history.item.addedBy', {
        name: tt('expenses:history.item.formerMember', { name: 'member-e' }),
        date: formatDateTime('2026-12-05T10:00:00Z', lng),
      }),
    );
    expect(text).toContain(
      tt('expenses:history.item.editedBy', {
        name: 'member-a',
        date: formatDateTime('2026-12-06T08:30:00Z', lng),
      }),
    );
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(repair.querySelector('summary'));
    const repairText = shown(repair.textContent);
    expect(repairText).toContain(
      tt('expenses:history.item.driver', {
        name: tt('expenses:history.item.formerMember', { name: 'member-b' }),
      }),
    );
    expect(repairText).toContain(
      tt('expenses:history.item.addedBy', {
        name: tt('expenses:history.item.unknownMember'),
        date: formatDateTime('2026-12-05T10:00:00Z', lng),
      }),
    );
    expect(repairText).not.toMatch(ttPattern('expenses:history.item.editedBy'));
    expect(repairText).not.toMatch(ttPattern('expenses:history.item.bonusLine'));
    expect(repairText).not.toMatch(ttPattern('common:approx'));
    expect(repairText).toContain(tt('expenses:history.item.free'));
    expect(repairText).not.toContain(money(0));

    await user.click(within(fuel).getByRole('link', { name: tt('expenses:history.item.edit') }));
    // The edit page loads lazily: the location changes once it has loaded.
    await waitFor(() => expect(router.state.location.pathname).toBe('/expenses/e-1/edit'));
    expect(router.state.location.state).toEqual({ returnTo: '/expenses?car=car-1' });
  });

  it('speaks of a full charge in the details of a charge', async () => {
    fetchExpenseHistory.mockResolvedValue({
      expenses: [
        expense('e-1', {
          categoryKey: 'fuel',
          fuelType: 'electric',
          quantity: 45,
          isFullTank: true,
        }),
      ],
      hasMore: false,
    });
    await renderAt('/expenses?car=car-1');
    const [charge] = within(
      await screen.findByRole('region', { name: tt('expenses:history.list.title') }),
    ).getAllByRole('listitem');

    const text = shown(charge.textContent);
    expect(text).toContain(
      tt('expenses:history.item.fullCharge') + tt('expenses:history.item.yes'),
    );
    expect(text).not.toContain(tt('expenses:history.item.fullTank'));
  });

  it('shows a saved location in the details, on the map or in the maps app', async () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
    fetchExpenseHistory.mockResolvedValue({
      expenses: [expense('e-1', { latitude: 10.5, longitude: 20.25 }), expense('e-2')],
      hasMore: false,
    });
    const user = userEvent.setup();
    const { container } = await renderAt('/expenses?car=car-1');
    const [withPlace, without] = within(
      await screen.findByRole('region', { name: tt('expenses:history.list.title') }),
    ).getAllByRole('listitem');

    await user.click(without.querySelector('summary'));
    expect(shown(without.textContent)).not.toContain(tt('expenses:location.legend'));

    await user.click(withPlace.querySelector('summary'));
    expect(shown(withPlace.textContent)).toContain(tt('expenses:location.legend'));
    expect(
      within(withPlace).getByRole('link', { name: tt('expenses:location.openInMaps') }),
    ).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/?mlat=10.50000&mlon=20.25000#map=17/10.50000/20.25000',
    );
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(within(withPlace).getByRole('button', { name: tt('expenses:location.show') }));
    const dialog = screen.getByRole('dialog', { name: tt('expenses:location.map.viewTitle') });
    expect(
      await within(dialog).findByRole('region', { name: tt('expenses:location.map.label') }),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: tt('expenses:location.map.close') }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

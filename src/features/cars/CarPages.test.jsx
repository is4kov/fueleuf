import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import {
  fetchExpenseCategories,
  fetchFuelFills,
  fetchLatestExpenses,
} from '../../lib/expenses/expenseApi.js';
import { DEFAULT_LANGUAGE } from '../../constants/i18n.js';
import { fetchFamilyMembers, fetchMembership } from '../../lib/family/familyApi.js';
import { formatConsumption } from '../../lib/format/formatConsumption.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import {
  createVehicle,
  fetchFuelTypes,
  fetchVehicles,
  setVehicleArchived,
  updateVehicle,
} from '../../lib/vehicles/vehicleApi.js';
import { fetchOpenReminders } from '../../lib/reminders/reminderApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { shown, tt } from '../../test/i18n.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';

vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(async () => []),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));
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
  fetchFuelFills: vi.fn(),
  fetchLatestExpenses: vi.fn(),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(),
  fetchVehicles: vi.fn(),
  createVehicle: vi.fn(),
  updateVehicle: vi.fn(),
  setVehicleArchived: vi.fn(),
}));

const FAMILY = { id: 'family-1', name: 'family-a' };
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
  name: 'car-a',
  make: 'make-a',
  model: 'model-a',
  year: 2015,
  plate: 'AA0000AA',
  initialOdometerKm: 120000,
  isArchived: false,
  fuelTypes: ['petrol', 'lpg'],
  driverMemberIds: ['member-1', 'member-2'],
};
const MEMBERS = [
  { id: 'member-1', userId: 'user-1', displayName: 'member-c', role: 'admin' },
  { id: 'member-2', userId: 'user-2', displayName: 'member-d', role: 'member' },
];
const OLD = {
  ...GREY,
  id: 'car-2',
  name: 'car-d',
  plate: null,
  isArchived: true,
  fuelTypes: ['diesel'],
  driverMemberIds: [],
};

/**
 * Renders the real routes at `path` for an admin or a member.
 * @param {string | { pathname: string, state?: object }} path
 * @param {{ role?: 'admin' | 'member' }} [options]
 */
async function renderAt(path, { role = 'admin' } = {}) {
  fetchMembership.mockResolvedValue({
    id: 'member-1',
    displayName: 'member-c',
    role,
    family: FAMILY,
  });
  const result = renderWithProviders({ routes, path, session: SESSION });
  // The first test pays for loading the lazy page module, which can take over a second on CI.
  await screen.findByRole('heading', { level: 1 }, { timeout: 5000 });
  return result;
}

beforeEach(() => {
  fetchExpenseCategories.mockResolvedValue(['fuel', 'repair', 'other']);
  fetchLatestExpenses.mockResolvedValue([]);
  fetchFuelFills.mockResolvedValue([]);
  fetchFuelTypes.mockResolvedValue(FUEL_TYPES);
  fetchFamilyMembers.mockResolvedValue(MEMBERS);
  fetchVehicles.mockResolvedValue([GREY, OLD]);
  createVehicle.mockResolvedValue('car-3');
  updateVehicle.mockResolvedValue(undefined);
  setVehicleArchived.mockResolvedValue(undefined);
});

describe('CarsPage', () => {
  it('lists active cars and keeps archived ones in a collapsed section', async () => {
    const { container } = await renderAt('/cars');

    const link = await screen.findByRole('link', { name: /car-a/ });
    expect(link).toHaveAttribute('href', '/cars/car-1');
    expect(within(link).getByText('make-a · model-a · AA0000AA')).toBeInTheDocument();
    expect(within(link).getByText(tt('common:fuelTypes.lpg'))).toBeInTheDocument();
    expect(
      screen.getByText(tt('cars:list.archived', { count: 1 })).closest('details'),
    ).not.toHaveAttribute('open');
    expect(screen.getByRole('link', { name: tt('cars:list.add') })).toHaveAttribute(
      'href',
      '/cars/new',
    );
    expect(screen.getByRole('link', { name: tt('common:nav.cars') })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('tells a member that the admin adds cars, without an add button', async () => {
    fetchVehicles.mockResolvedValue([]);
    await renderAt('/cars', { role: 'member' });

    expect(await screen.findByText(tt('cars:list.emptyMember'))).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: tt('cars:list.add') })).not.toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });
});

describe('CarPage', () => {
  it("shows the car's own due reminders", async () => {
    const reminder = {
      expenseId: 'expense-1',
      vehicleId: 'car-1',
      vehicleName: 'car-a',
      categoryKey: 'repair',
      expenseDate: '2020-01-10',
      odometerKm: null,
      remindAfterMonths: 12,
      remindAfterKm: null,
      currentOdometerKm: null,
    };
    fetchOpenReminders.mockResolvedValue([
      reminder,
      { ...reminder, expenseId: 'expense-2', vehicleId: 'car-9' },
    ]);
    await renderAt('/cars/car-1');

    const name = tt('common:expenseCategories.repair');
    expect(
      await screen.findAllByRole('button', { name: tt('reminders:dismiss.label', { name }) }),
    ).toHaveLength(1);
  });

  it('shows the details and fuels, with Edit for the admin', async () => {
    const { container } = await renderAt('/cars/car-1');

    expect(screen.getByRole('heading', { level: 1, name: 'car-a' })).toBeInTheDocument();
    const fuels = screen.getByRole('region', { name: tt('cars:details.fuelTypes') });
    expect(within(fuels).getByText(tt('common:fuelTypes.petrol'))).toBeInTheDocument();
    expect(screen.getByText('2015')).toBeInTheDocument();
    expect(screen.getByText(shown(formatKm(120_000, DEFAULT_LANGUAGE)))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('cars:details.edit') })).toHaveAttribute(
      'href',
      '/cars/car-1/edit',
    );
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('has no Edit for a member and leaves out empty fields', async () => {
    await renderAt('/cars/car-2', { role: 'member' });

    expect(screen.getByText(tt('cars:details.archived'))).toBeInTheDocument();
    expect(screen.queryByText(tt('cars:details.plate'))).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: tt('cars:details.edit') })).not.toBeInTheDocument();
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
        currency: DEFAULT_CURRENCY,
      },
      {
        id: 'expense-1',
        categoryKey: 'fuel',
        expenseDate: '2026-12-05',
        odometerKm: 120_500,
        odometerIsApprox: true,
        amountMinor: 200_050,
        bonusMinor: 30_000,
        currency: DEFAULT_CURRENCY,
      },
    ]);
    const { container } = await renderAt('/cars/car-1', { role: 'member' });

    const section = screen.getByRole('region', { name: tt('cars:latest.title') });
    const entries = await within(section).findAllByRole('listitem');
    expect(entries).toHaveLength(2);
    const lng = DEFAULT_LANGUAGE;
    expect(shown(entries[0].textContent)).toBe(
      [
        tt('common:expenseCategories.fuel'),
        formatDate('2026-12-05', lng),
        tt('common:approx', { value: formatKm(120_500, lng) }),
        formatMoney(200_050, DEFAULT_CURRENCY, lng),
        tt('expenses:history.item.bonusLine', {
          amount: formatMoney(30_000, DEFAULT_CURRENCY, lng),
        }),
      ]
        .map(shown)
        .join(''),
    );
    // A free entry shows "free" instead of an amount, and no bonus line.
    expect(shown(entries[1].textContent)).toBe(
      [
        tt('common:expenseCategories.repair'),
        formatDate('2026-11-20', lng),
        tt('expenses:history.item.free'),
      ]
        .map(shown)
        .join(''),
    );
    expect(
      within(section)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/expenses/new?car=car-1']);
    expect(fetchLatestExpenses).toHaveBeenCalledWith('car-1');
    expect(await getA11yViolations(container)).toEqual([]);
  });

  describe('fuel consumption', () => {
    const fill = (expenseDate, odometerKm, quantity, fuelType, overrides = {}) => ({
      expenseDate,
      odometerKm,
      odometerIsApprox: false,
      fuelType,
      quantity,
      quantityIsApprox: false,
      isFullTank: true,
      ...overrides,
    });
    const figure = (per100Km, unit = 'l') =>
      tt('cars:consumption.value', {
        amount: formatConsumption(per100Km, DEFAULT_LANGUAGE),
        unit: tt(`common:fuelUnits.${unit}`),
      });
    const rough = (value) => tt('common:approx', { value });
    const section = (titleKey = 'title') =>
      screen.findByRole('region', { name: tt(`cars:consumption.${titleKey}`) });
    const figures = (element) =>
      within(element)
        .getAllByRole('definition')
        .map((item) => shown(item.textContent));

    it('shows the average and the last tank of a car with one fuel', async () => {
      fetchFuelFills.mockResolvedValue([
        fill('2026-11-01', 1000, 45, 'diesel'),
        fill('2026-11-10', 1500, 40, 'diesel', { quantityIsApprox: true }),
        fill('2026-11-20', 2000, 30, 'diesel'),
      ]);
      const { container } = await renderAt('/cars/car-2');

      const consumption = await section();
      await within(consumption).findByText(tt('cars:consumption.average'));
      expect(figures(consumption)).toEqual([rough(figure(7)), figure(6)]);
      expect(within(consumption).queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
      expect(
        within(consumption).queryByText(tt('cars:consumption.severalFuels')),
      ).not.toBeInTheDocument();
      expect(fetchFuelFills).toHaveBeenCalledWith('car-2');
      expect(await getA11yViolations(container)).toEqual([]);
    });

    it.each([
      ['petrol', 'l'],
      ['lpg', 'l'],
      ['cng', 'm3'],
    ])('uses the unit of the fuel: %s', async (fuelType, unit) => {
      fetchVehicles.mockResolvedValue([{ ...OLD, fuelTypes: [fuelType] }]);
      fetchFuelFills.mockResolvedValue([
        fill('2026-11-01', 1000, 45, fuelType),
        fill('2026-11-10', 1500, 40, fuelType),
      ]);
      await renderAt('/cars/car-2');

      const consumption = await section();
      await within(consumption).findByText(tt('cars:consumption.lastTank'));
      expect(figures(consumption)).toEqual([figure(8, unit), figure(8, unit)]);
    });

    it('speaks of charges and energy for an electric car', async () => {
      fetchVehicles.mockResolvedValue([{ ...OLD, fuelTypes: ['electric'] }]);
      fetchFuelFills.mockResolvedValue([
        fill('2026-11-01', 1000, 45, 'electric'),
        fill('2026-11-10', 1500, 90, 'electric'),
      ]);
      const { container } = await renderAt('/cars/car-2');

      const consumption = await section('titleEnergy');
      await within(consumption).findByText(tt('cars:consumption.lastCharge'));
      expect(
        within(consumption).queryByText(tt('cars:consumption.lastTank')),
      ).not.toBeInTheDocument();
      expect(figures(consumption)).toEqual([figure(18, 'kwh'), figure(18, 'kwh')]);
      expect(await getA11yViolations(container)).toEqual([]);
    });

    it('shows petrol and electricity separately, each with its own words', async () => {
      fetchVehicles.mockResolvedValue([{ ...OLD, fuelTypes: ['petrol', 'electric'] }]);
      fetchFuelFills.mockResolvedValue([
        fill('2026-11-01', 1000, 30, 'petrol'),
        fill('2026-11-10', 1500, 20, 'petrol'),
      ]);
      await renderAt('/cars/car-2');

      const consumption = await section('titleEnergy');
      await within(consumption).findByText(tt('cars:consumption.lastTank'));
      expect(figures(consumption)).toEqual([rough(figure(4)), rough(figure(4))]);
      expect(
        within(consumption).getByText(tt('cars:consumption.notEnoughCharge')),
      ).toBeInTheDocument();
      expect(
        within(consumption).getByText(tt('cars:consumption.severalFuels')),
      ).toBeInTheDocument();
    });

    it('shows each fuel of a petrol and LPG car as approximate, and says why', async () => {
      fetchFuelFills.mockResolvedValue([
        fill('2026-11-01', 121_000, 45, 'lpg'),
        fill('2026-11-05', 121_200, 20, 'petrol'),
        fill('2026-11-10', 121_500, 50, 'lpg'),
      ]);
      const { container } = await renderAt('/cars/car-1');

      const consumption = await section();
      await within(consumption).findByText(tt('cars:consumption.average'));
      expect(
        within(consumption)
          .getAllByRole('heading', { level: 3 })
          .map((heading) => heading.textContent),
      ).toEqual([tt('common:fuelTypes.petrol'), tt('common:fuelTypes.lpg')]);
      expect(figures(consumption)).toEqual([rough(figure(10)), rough(figure(10))]);
      expect(within(consumption).getAllByText(tt('cars:consumption.notEnough'))).toHaveLength(1);
      expect(
        within(consumption).getByText(tt('cars:consumption.severalFuels')),
      ).toBeInTheDocument();
      expect(await getA11yViolations(container)).toEqual([]);
    });

    it('says for each fuel what is missing, without the note on approximate figures', async () => {
      await renderAt('/cars/car-1');

      const consumption = await section();
      expect(
        await within(consumption).findAllByText(tt('cars:consumption.notEnough')),
      ).toHaveLength(2);
      expect(
        within(consumption).queryByText(tt('cars:consumption.severalFuels')),
      ).not.toBeInTheDocument();
      expect(within(consumption).queryByRole('definition')).not.toBeInTheDocument();
    });
  });

  it('offers no new expense for an archived car', async () => {
    await renderAt('/cars/car-2');

    expect(await screen.findByText(tt('cars:latest.empty'))).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: tt('cars:latest.add') })).not.toBeInTheDocument();
  });

  it('explains an unknown car', async () => {
    await renderAt('/cars/nope');
    expect(await screen.findByText(tt('cars:details.notFound'))).toBeInTheDocument();
  });
});

describe('NewCarPage', () => {
  it('adds a bi-fuel car and goes back to the list', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/cars/new');

    await user.type(await screen.findByLabelText(tt('cars:form.name')), 'car-c');
    await user.click(screen.getByRole('checkbox', { name: tt('common:fuelTypes.petrol') }));
    await user.click(screen.getByRole('checkbox', { name: tt('common:fuelTypes.lpg') }));
    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars'));
    expect(createVehicle).toHaveBeenCalledWith(
      'family-1',
      expect.objectContaining({ name: 'car-c', fuelTypes: ['petrol', 'lpg'] }),
    );
    // Untouched ticks are left out, so the database gives the car every active member.
    expect(createVehicle.mock.calls[0][1]).not.toHaveProperty('driverMemberIds');
  });

  it('ticks every member as a driver and saves the ones left ticked', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/new');

    const drivers = await screen.findByRole('group', { name: tt('cars:form.drivers') });
    expect(within(drivers).getByRole('checkbox', { name: 'member-c' })).toBeChecked();
    await user.click(within(drivers).getByRole('checkbox', { name: 'member-c' }));
    await user.type(screen.getByLabelText(tt('cars:form.name')), 'car-c');
    await user.click(screen.getByRole('checkbox', { name: tt('common:fuelTypes.petrol') }));
    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));

    await waitFor(() =>
      expect(createVehicle).toHaveBeenCalledWith(
        'family-1',
        expect.objectContaining({ driverMemberIds: ['member-2'] }),
      ),
    );
  });

  it('refuses a car without a driver', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/new');

    const drivers = await screen.findByRole('group', { name: tt('cars:form.drivers') });
    for (const box of within(drivers).getAllByRole('checkbox')) await user.click(box);
    await user.type(screen.getByLabelText(tt('cars:form.name')), 'car-c');
    await user.click(screen.getByRole('checkbox', { name: tt('common:fuelTypes.petrol') }));
    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));

    expect(await within(drivers).findByText(tt('cars:form.driverRequired'))).toBeInTheDocument();
    expect(createVehicle).not.toHaveBeenCalled();
  });

  it('leaves the drivers to the database for the first car', async () => {
    fetchFamilyMembers.mockResolvedValue([MEMBERS[0]]);
    const user = userEvent.setup();
    await renderAt({ pathname: '/cars/new', state: { fromOnboarding: true } });

    await user.type(await screen.findByLabelText(tt('cars:form.name')), 'car-c');
    await user.click(screen.getByRole('checkbox', { name: tt('common:fuelTypes.petrol') }));
    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));

    await waitFor(() => expect(createVehicle).toHaveBeenCalled());
    expect(createVehicle.mock.calls[0][1]).not.toHaveProperty('driverMemberIds');
  });

  it('is the skippable first-car step in onboarding, then goes on to invites', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt({
      pathname: '/cars/new',
      state: { fromOnboarding: true },
    });

    expect(
      screen.getByRole('heading', { level: 1, name: tt('cars:onboarding.title') }),
    ).toBeInTheDocument();
    await screen.findByLabelText(tt('cars:form.name'));
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('link', { name: tt('cars:onboarding.skip') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/family/invite'));
    expect(router.state.location.state).toEqual({ fromOnboarding: true });
  });

  it('is for the admin only', async () => {
    await renderAt('/cars/new', { role: 'member' });
    expect(
      screen.getByRole('heading', { level: 1, name: tt('common:noAccess.title') }),
    ).toBeInTheDocument();
  });
});

describe('EditCarPage', () => {
  it('saves changes and goes back to the car', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt('/cars/car-1/edit');

    const name = await screen.findByLabelText(tt('cars:form.name'));
    expect(name).toHaveValue('car-a');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.clear(name);
    await user.type(name, 'car-a 2');
    await user.click(screen.getByRole('button', { name: tt('cars:edit.submit') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(updateVehicle).toHaveBeenCalledWith(
      'car-1',
      expect.objectContaining({ name: 'car-a 2', fuelTypes: ['petrol', 'lpg'] }),
    );
    // Unchanged drivers are not sent, so a member who joined meanwhile is not unticked.
    expect(updateVehicle.mock.calls[0][1]).not.toHaveProperty('driverMemberIds');
  });

  it("shows the car's drivers and saves a changed list", async () => {
    fetchVehicles.mockResolvedValue([{ ...GREY, driverMemberIds: ['member-2'] }, OLD]);
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    const drivers = await screen.findByRole('group', { name: tt('cars:form.drivers') });
    expect(within(drivers).getByRole('checkbox', { name: 'member-c' })).not.toBeChecked();
    expect(within(drivers).getByRole('checkbox', { name: 'member-d' })).toBeChecked();
    await user.click(within(drivers).getByRole('checkbox', { name: 'member-c' }));
    await user.click(screen.getByRole('button', { name: tt('cars:edit.submit') }));

    await waitFor(() =>
      expect(updateVehicle).toHaveBeenCalledWith(
        'car-1',
        expect.objectContaining({ driverMemberIds: ['member-1', 'member-2'] }),
      ),
    );
  });

  it('explains when a ticked driver left the family meanwhile', async () => {
    updateVehicle.mockRejectedValue(
      Object.assign(new Error('driver'), { code: '22023', hint: 'unknown_driver' }),
    );
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    const drivers = await screen.findByRole('group', { name: tt('cars:form.drivers') });
    fetchFamilyMembers.mockClear();
    await user.click(within(drivers).getByRole('checkbox', { name: 'member-d' }));
    await user.click(screen.getByRole('button', { name: tt('cars:edit.submit') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(tt('cars:errors.driverListChanged'));
    await waitFor(() => expect(fetchFamilyMembers).toHaveBeenCalledWith('family-1'));
  });

  it('shows the drivers section with the drivers once an archived car is restored', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-2/edit');
    const restore = await screen.findByRole('button', { name: tt('cars:archive.restore') });
    expect(screen.queryByRole('group', { name: tt('cars:form.drivers') })).not.toBeInTheDocument();

    // The page reads the cars again after restoring; the database gave the car its drivers.
    fetchVehicles.mockResolvedValue([
      GREY,
      { ...OLD, isArchived: false, driverMemberIds: ['member-1', 'member-2'] },
    ]);
    await user.click(restore);
    const drivers = await screen.findByRole('group', { name: tt('cars:form.drivers') });
    expect(within(drivers).getByRole('checkbox', { name: 'member-c' })).toBeChecked();
    expect(within(drivers).getByRole('checkbox', { name: 'member-d' })).toBeChecked();
  });

  it('has no drivers section for an archived car and keeps its drivers', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-2/edit');

    await screen.findByLabelText(tt('cars:form.name'));
    expect(screen.queryByRole('group', { name: tt('cars:form.drivers') })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: tt('cars:edit.submit') }));

    await waitFor(() => expect(updateVehicle).toHaveBeenCalled());
    expect(updateVehicle.mock.calls[0][1]).not.toHaveProperty('driverMemberIds');
  });

  it('explains when a fuel in use cannot be removed', async () => {
    updateVehicle.mockRejectedValue(Object.assign(new Error('fk'), { code: '23503' }));
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    await user.click(await screen.findByRole('checkbox', { name: tt('common:fuelTypes.lpg') }));
    await user.click(screen.getByRole('button', { name: tt('cars:edit.submit') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('cars:errors.fuelInUse'));
  });

  it('archives a car after confirmation and goes to the list', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/cars/car-1/edit');

    await user.click(await screen.findByRole('button', { name: tt('cars:archive.action') }));
    expect(screen.getByText(tt('cars:archive.question', { name: 'car-a' }))).toHaveFocus();
    await user.click(screen.getByRole('button', { name: tt('cars:archive.confirm') }));

    expect(setVehicleArchived).toHaveBeenCalledWith('car-1', true);
    await waitFor(() => expect(router.state.location.pathname).toBe('/cars'));
  });

  it('holds archiving back while the form has unsaved changes', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    await user.type(await screen.findByLabelText(tt('cars:form.name')), ' 2');

    const archive = screen.getByRole('button', { name: tt('cars:archive.action') });
    expect(archive).toBeDisabled();
    expect(archive).toHaveAccessibleDescription(tt('cars:archive.saveFirst'));
  });

  it('cancels archiving', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-1/edit');

    await user.click(await screen.findByRole('button', { name: tt('cars:archive.action') }));
    await user.click(screen.getByRole('button', { name: tt('common:actions.cancel') }));

    expect(setVehicleArchived).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: tt('cars:archive.action') })).toBeInTheDocument();
  });

  it('restores an archived car', async () => {
    const user = userEvent.setup();
    await renderAt('/cars/car-2/edit');

    await user.click(await screen.findByRole('button', { name: tt('cars:archive.restore') }));
    expect(setVehicleArchived).toHaveBeenCalledWith('car-2', false);
  });
});

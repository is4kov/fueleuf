import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_LANGUAGE } from '../../constants/i18n.js';
import { fetchLatestExpenses, fetchOdometerNeighbors } from '../../lib/expenses/expenseApi.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import ExpenseForm from './ExpenseForm.jsx';
import { EMPTY_EXPENSE_VALUES } from './expenseSchema.js';
import { SIGN } from '../../test/money.js';
import { tt, ttPattern } from '../../test/i18n.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';
import { getCurrentPoint } from '../../lib/location/geolocation.js';

vi.mock('../../lib/location/geolocation.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCurrentPoint: vi.fn(),
}));

vi.mock('../../lib/expenses/expenseApi.js', () => ({
  fetchLatestExpenses: vi.fn(),
  fetchOdometerNeighbors: vi.fn(),
}));

/** Field labels, read from the locale files when a test runs (they are loaded in the test setup). */
const amountLabel = () => tt('expenses:form.amount', { currency: SIGN });
const bonusLabel = () => tt('expenses:form.bonus', { currency: SIGN });
const litersLabel = () => tt('expenses:form.quantity', { unit: tt('common:fuelUnits.l') });

const FUEL_TYPES = [
  { key: 'petrol', unit: 'l' },
  { key: 'lpg', unit: 'l' },
  { key: 'electric', unit: 'kwh' },
];
const GREY = {
  id: 'car-1',
  name: 'car-a',
  isArchived: false,
  fuelTypes: ['petrol', 'lpg'],
  driverMemberIds: ['member-1', 'member-2'],
};
/** A car that member-1, who fills in the form, does not drive. */
const VOLT = {
  id: 'car-2',
  name: 'car-b',
  isArchived: false,
  fuelTypes: ['electric'],
  driverMemberIds: ['member-2', 'member-3'],
};
const NEW_CAR = {
  id: 'car-3',
  name: 'car-c',
  isArchived: false,
  initialOdometerKm: 80_000,
  fuelTypes: ['petrol'],
  driverMemberIds: ['member-1'],
};
/** A car that member-1 and member-3 drive. */
const SHARED = {
  id: 'car-4',
  name: 'car-d',
  isArchived: false,
  fuelTypes: ['petrol'],
  driverMemberIds: ['member-1', 'member-3'],
};
const MEMBERS = [
  { value: 'member-1', label: 'member-a' },
  { value: 'member-2', label: 'member-b' },
  { value: 'member-3', label: 'member-c' },
];
const PREVIOUS = { expenseDate: '2026-12-01', odometerKm: 120_000 };

/** Renders the form with a submit spy and the given starting values. */
async function renderForm(values = {}, props = {}) {
  const onSubmit = vi.fn();
  const result = renderWithProviders({
    ui: (
      <ExpenseForm
        familyId="family-1"
        vehicles={[GREY, VOLT, NEW_CAR]}
        categories={['fuel', 'repair', 'other']}
        fuelTypes={FUEL_TYPES}
        members={MEMBERS}
        memberId="member-1"
        defaultValues={{
          ...EMPTY_EXPENSE_VALUES,
          expenseDate: '2026-12-05',
          driverMemberId: 'member-1',
          ...values,
        }}
        submitLabel={tt('expenses:new.submit')}
        pendingLabel={tt('expenses:new.saving')}
        isPending={false}
        onSubmit={onSubmit}
        {...props}
      />
    ),
  });
  await screen.findByLabelText(tt('expenses:form.car'));
  return { ...result, onSubmit };
}

const lng = DEFAULT_LANGUAGE;
const km = (value) => formatKm(value, lng);
const money = (amountMinor) => formatMoney(amountMinor, DEFAULT_CURRENCY, lng);
const date = (isoDate) => formatDate(isoDate, lng);
const approx = (value) => tt('common:approx', { value });
const liter = () => tt('common:fuelUnits.l');
const priceLabel = () => tt('expenses:form.pricePerUnit', { unit: liter(), currency: SIGN });

beforeEach(() => {
  fetchOdometerNeighbors.mockResolvedValue({ previous: PREVIOUS, next: null });
  fetchLatestExpenses.mockResolvedValue([]);
});

describe('ExpenseForm reminder', () => {
  const REPAIR = { vehicleId: 'car-1', categoryKey: 'repair', amount: '3500' };
  const save = (user) =>
    user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
  const remindBox = () => screen.getByRole('checkbox', { name: tt('expenses:form.remind') });
  const monthsField = () => screen.getByLabelText(tt('expenses:form.remindAfterMonths'));
  const kmField = () => screen.getByLabelText(tt('expenses:form.remindAfterKm'));

  it('saves a reminder by months and km', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ ...REPAIR, odometerKm: '120500' });

    await user.click(remindBox());
    await user.type(monthsField(), '12');
    await user.type(kmField(), '10 000');
    expect(await getA11yViolations(container)).toEqual([]);
    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      remindAfterMonths: 12,
      remindAfterKm: 10_000,
    });
  });

  it('asks for months or km, and for the odometer when km are set', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm(REPAIR);

    await user.click(remindBox());
    await save(user);
    expect(
      await screen.findByText(tt('expenses:form.errors.reminderRequired')),
    ).toBeInTheDocument();

    await user.type(kmField(), '10000');
    await save(user);
    expect(
      await screen.findByText(tt('expenses:form.errors.reminderNeedsOdometer')),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers no reminder on fuel', async () => {
    await renderForm({ vehicleId: 'car-1', categoryKey: 'fuel' });

    expect(
      screen.queryByRole('checkbox', { name: tt('expenses:form.remind') }),
    ).not.toBeInTheDocument();
  });

  it('says when the entry clears a reminder of the same car and category', async () => {
    const user = userEvent.setup();
    const openReminders = [
      { vehicleId: 'car-1', categoryKey: 'repair', expenseDate: '2026-01-10' },
    ];
    await renderForm(REPAIR, { openReminders });
    const note = () =>
      screen.queryByText(
        tt('expenses:form.clearsReminder', {
          category: tt('common:expenseCategories.repair'),
          date: date('2026-01-10'),
        }),
      );

    expect(note()).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(tt('expenses:form.category')), 'other');
    expect(note()).not.toBeInTheDocument();
  });

  it('says when a newer entry of the same category keeps the reminder from showing', async () => {
    const user = userEvent.setup();
    fetchLatestExpenses.mockResolvedValue([
      { id: 'expense-9', categoryKey: 'repair', expenseDate: '2026-12-10' },
    ]);
    await renderForm(REPAIR);
    const note = () =>
      screen.queryByText(
        tt('expenses:form.reminderHidden', {
          category: tt('common:expenseCategories.repair'),
          date: date('2026-12-10'),
        }),
      );

    expect(note()).not.toBeInTheDocument();
    await user.click(remindBox());
    await waitFor(() => expect(note()).toBeInTheDocument());
    expect(fetchLatestExpenses).toHaveBeenCalledWith('car-1');
  });
});

describe('ExpenseForm', () => {
  it('saves an LPG fill-up of a bi-fuel car and shows the price really paid', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1' });

    await user.selectOptions(screen.getByLabelText(tt('expenses:form.category')), 'fuel');
    await user.click(screen.getByRole('radio', { name: tt('common:fuelTypes.lpg') }));
    await user.type(screen.getByLabelText(amountLabel()), '2000,50');
    await user.type(screen.getByLabelText(litersLabel()), '45,5');
    expect(
      screen.getByText(tt('expenses:form.paidPerUnit', { price: money(4_397), unit: liter() })),
    ).toHaveAttribute('role', 'status');
    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.fullTank') }));
    await user.type(screen.getByLabelText(tt('expenses:form.odometer')), '120 500');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({
      vehicleId: 'car-1',
      categoryKey: 'fuel',
      expenseDate: '2026-12-05',
      amountMinor: 200_050,
      bonusMinor: null,
      isFree: false,
      odometerKm: 120_500,
      odometerIsApprox: false,
      fuelType: 'lpg',
      quantity: 45.5,
      quantityIsApprox: false,
      pricePerUnitMinor: null,
      isFullTank: true,
      description: null,
      driverMemberId: 'member-1',
      remindAfterMonths: null,
      remindAfterKm: null,
      latitude: null,
      longitude: null,
    });
    expect(fetchOdometerNeighbors).toHaveBeenCalledWith('car-1', '2026-12-05', undefined);
  });

  it('saves a fill-up paid fully with bonuses, with the price per liter from the bonuses', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'fuel' });

    expect(screen.queryByLabelText(bonusLabel())).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: tt('common:fuelTypes.petrol') }));
    await user.type(screen.getByLabelText(amountLabel()), '0');
    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.paidWithBonuses') }));
    expect(
      screen.getByLabelText(tt('expenses:form.amountWithBonuses', { currency: SIGN })),
    ).toHaveAccessibleDescription(tt('expenses:form.amountWithBonusesHint'));
    await user.type(screen.getByLabelText(bonusLabel()), '1000');
    await user.type(screen.getByLabelText(litersLabel()), '20');
    expect(
      screen.getByText(tt('expenses:form.paidPerUnit', { price: money(5_000), unit: liter() })),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(tt('expenses:form.odometer')), '120 500');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ amountMinor: 0, bonusMinor: 100_000 });
  });

  it('asks to tick bonuses for 0 money, and for the bonuses once ticked', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({
      vehicleId: 'car-1',
      categoryKey: 'fuel',
      fuelType: 'petrol',
      quantity: '20',
      odometerKm: '120500',
    });

    await user.type(screen.getByLabelText(amountLabel()), '0');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
    expect(await screen.findByText(tt('expenses:form.errors.amountZero'))).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.paidWithBonuses') }));
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
    expect(await screen.findByText(tt('expenses:form.errors.bonusRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves a free entry without an amount, and brings the amount back when unticked', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(amountLabel()), '500');
    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.free') }));
    expect(screen.queryByLabelText(amountLabel())).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: tt('expenses:form.free') }),
    ).toHaveAccessibleDescription(tt('expenses:form.freeHint'));
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      amountMinor: 0,
      bonusMinor: null,
      isFree: true,
    });

    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.free') }));
    expect(screen.getByLabelText(amountLabel())).toHaveValue('');
  });

  it('hides the bonuses and pump price on a free fill-up, and clears them', async () => {
    const user = userEvent.setup();
    await renderForm({ vehicleId: 'car-1', categoryKey: 'fuel' });
    const bonusBox = () =>
      screen.getByRole('checkbox', { name: tt('expenses:form.paidWithBonuses') });

    await user.click(bonusBox());
    await user.type(screen.getByLabelText(bonusLabel()), '300');
    await user.type(screen.getByLabelText(priceLabel()), '52');
    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.free') }));

    expect(
      screen.queryByRole('checkbox', { name: tt('expenses:form.paidWithBonuses') }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(ttPattern('expenses:form.pricePerUnit')),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.free') }));
    expect(bonusBox()).not.toBeChecked();
    expect(screen.queryByLabelText(bonusLabel())).not.toBeInTheDocument();
    expect(screen.getByLabelText(priceLabel())).toHaveValue('');
  });

  it('offers bonuses only for fuel', async () => {
    await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    expect(
      screen.queryByRole('checkbox', { name: tt('expenses:form.paidWithBonuses') }),
    ).not.toBeInTheDocument();
  });

  it('marks every missing required field and passes axe', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ categoryKey: 'fuel' });

    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(await screen.findByText(tt('expenses:form.errors.carRequired'))).toBeInTheDocument();
    expect(screen.getByLabelText(tt('expenses:form.car'))).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(amountLabel())).toHaveAccessibleDescription(
      `${tt('expenses:form.amountHint')} ${tt('expenses:form.errors.amountRequired')}`,
    );
    expect(screen.getByText(tt('expenses:form.fuelPickCarFirst'))).toBeInTheDocument();
    expect(screen.getByText(tt('expenses:form.errors.quantityRequired'))).toBeInTheDocument();
    expect(screen.getByText(tt('expenses:form.errors.odometerRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('asks for a car before offering fuels', async () => {
    await renderForm({ categoryKey: 'fuel' });

    expect(screen.getByText(tt('expenses:form.fuelPickCarFirst'))).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it("compares the car's first entry with its starting odometer", async () => {
    fetchOdometerNeighbors.mockResolvedValue({ previous: null, next: null });
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-3', categoryKey: 'repair' });

    expect(
      screen.getByText(tt('expenses:form.odometerStart', { km: km(80_000) })),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '79 000');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
    expect(
      await screen.findByText(tt('expenses:form.errors.odometerBelowStart', { km: km(80_000) })),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText(tt('expenses:form.odometerOptional')));
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '95 000');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
    expect(
      await screen.findByText(tt('expenses:jump.questionFromStart', { distance: km(15_000) })),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('picks the only fuel of a car and uses its unit', async () => {
    await renderForm({ vehicleId: 'car-2', categoryKey: 'fuel' });

    expect(
      await screen.findByRole('radio', { name: tt('common:fuelTypes.electric') }),
    ).toBeChecked();
    expect(
      screen.getByLabelText(tt('expenses:form.quantity', { unit: tt('common:fuelUnits.kwh') })),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: tt('expenses:form.fullCharge') }),
    ).toHaveAccessibleDescription(tt('expenses:form.fullChargeHint'));
    expect(
      screen.queryByRole('checkbox', { name: tt('expenses:form.fullTank') }),
    ).not.toBeInTheDocument();
  });

  it('keeps fuel fields away from other categories and the odometer optional', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    expect(screen.queryByLabelText(ttPattern('expenses:form.quantity'))).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(amountLabel()), '3500');
    await user.type(screen.getByLabelText(tt('expenses:form.description')), 'note-a');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      categoryKey: 'repair',
      amountMinor: 350_000,
      odometerKm: null,
      fuelType: null,
      description: 'note-a',
    });
  });

  it('shows the previous reading and blocks a lower one', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    expect(
      await screen.findByText(
        tt('expenses:form.odometerPrevious', { km: km(120_000), date: date(PREVIOUS.expenseDate) }),
      ),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '119 000');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(
      await screen.findByText(
        tt('expenses:form.errors.odometerBelowPrevious', {
          km: km(120_000),
          date: date(PREVIOUS.expenseDate),
        }),
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(tt('expenses:form.odometerOptional'))).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks instead of blocking when the new reading is approximate, and saves the mark', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '119 000');
    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.odometerApprox') }));
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    const question = await screen.findByText(
      tt('expenses:jump.approxBelow', { km: km(120_000), date: date(PREVIOUS.expenseDate) }),
    );
    expect(question).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: tt('expenses:jump.confirm') }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      odometerKm: 119_000,
      odometerIsApprox: true,
    });
  });

  it('offers the odometer mark only once a reading is typed, and shows a rough previous one with ≈', async () => {
    fetchOdometerNeighbors.mockResolvedValue({
      previous: { ...PREVIOUS, isApprox: true },
      next: null,
    });
    const user = userEvent.setup();
    await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    expect(
      await screen.findByText(
        tt('expenses:form.odometerPrevious', {
          km: approx(km(120_000)),
          date: date(PREVIOUS.expenseDate),
        }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: tt('expenses:form.odometerApprox') }),
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '1');
    expect(
      screen.getByRole('checkbox', { name: tt('expenses:form.odometerApprox') }),
    ).toBeInTheDocument();
  });

  it('asks instead of blocking when the later entry is approximate', async () => {
    fetchOdometerNeighbors.mockResolvedValue({
      previous: null,
      next: { expenseDate: '2026-12-10', odometerKm: 121_000, isApprox: true },
    });
    const user = userEvent.setup();
    await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '121 001');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(
      await screen.findByText(
        tt('expenses:jump.approxAbove', { km: approx(km(121_000)), date: date('2026-12-10') }),
      ),
    ).toBeInTheDocument();
  });

  it('marks the price per liter as approximate when the liters are', async () => {
    const user = userEvent.setup();
    await renderForm({ vehicleId: 'car-1', categoryKey: 'fuel' });

    await user.type(screen.getByLabelText(amountLabel()), '2000');
    await user.type(screen.getByLabelText(litersLabel()), '40');
    await user.click(screen.getByRole('checkbox', { name: tt('expenses:form.quantityApprox') }));

    expect(
      screen.getByText(
        tt('expenses:form.paidPerUnitApprox', { price: money(5_000), unit: liter() }),
      ),
    ).toBeInTheDocument();
  });

  it('blocks a reading higher than a later entry', async () => {
    fetchOdometerNeighbors.mockResolvedValue({
      previous: null,
      next: { expenseDate: '2026-12-10', odometerKm: 121_000 },
    });
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '121 001');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(
      await screen.findByText(
        tt('expenses:form.errors.odometerAboveNext', { km: km(121_000), date: date('2026-12-10') }),
      ),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks before saving a jump over 2,000 km, and saves when confirmed', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '122 340');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    const question = await screen.findByText(
      tt('expenses:jump.question', { distance: km(2_340), date: date(PREVIOUS.expenseDate) }),
    );
    expect(question).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: tt('expenses:jump.confirm') }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ odometerKm: 122_340 });
  });

  it('goes back to the odometer when the jump is a mistake', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.type(screen.getByLabelText(tt('expenses:form.odometerOptional')), '122 340');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
    await user.click(await screen.findByRole('button', { name: tt('expenses:jump.fix') }));

    expect(screen.getByLabelText(tt('expenses:form.odometerOptional'))).toHaveFocus();
    expect(screen.getByRole('button', { name: tt('expenses:new.submit') })).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('ExpenseForm driver (#57)', () => {
  const REPAIR = { categoryKey: 'repair', amount: '500' };
  const save = (user) =>
    user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
  const otherBox = () => screen.queryByRole('checkbox', { name: tt('expenses:form.otherDriver') });
  const driverField = () => screen.queryByRole('combobox', { name: tt('expenses:form.driver') });

  it('saves the person adding it as the driver while the box is not ticked', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ ...REPAIR, vehicleId: 'car-1' });

    expect(otherBox()).not.toBeChecked();
    expect(driverField()).not.toBeInTheDocument();
    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ driverMemberId: 'member-1' });
  });

  it("offers only the car's other drivers once ticked, and asks to pick one", async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ ...REPAIR, vehicleId: 'car-1' });

    await user.click(otherBox());
    const options = [...driverField().querySelectorAll('option')].map((option) => option.value);
    expect(options).toEqual(['', 'member-2']);
    await save(user);
    expect(await screen.findByText(tt('expenses:form.errors.driverRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.selectOptions(driverField(), 'member-2');
    expect(await getA11yViolations(container)).toEqual([]);
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ driverMemberId: 'member-2' });
  });

  it('hides the box on a car nobody else drives', async () => {
    await renderForm({ ...REPAIR, vehicleId: 'car-3' });

    expect(otherBox()).not.toBeInTheDocument();
    expect(driverField()).not.toBeInTheDocument();
  });

  it('asks someone who does not drive the car to pick one of its drivers', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ ...REPAIR, vehicleId: 'car-2' });

    expect(otherBox()).not.toBeInTheDocument();
    expect(driverField()).toHaveAccessibleDescription(tt('expenses:form.driverNotYourCar'));
    const options = [...driverField().querySelectorAll('option')].map((option) => option.value);
    expect(options).toEqual(['', 'member-2', 'member-3']);
    await save(user);
    expect(await screen.findByText(tt('expenses:form.errors.driverRequired'))).toBeInTheDocument();

    await user.selectOptions(driverField(), 'member-3');
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ driverMemberId: 'member-3' });
  });

  it('clears a picked driver who does not drive the newly chosen car', async () => {
    const user = userEvent.setup();
    await renderForm(
      { ...REPAIR, vehicleId: 'car-1' },
      { vehicles: [GREY, VOLT, NEW_CAR, SHARED] },
    );

    await user.click(otherBox());
    await user.selectOptions(driverField(), 'member-2');
    await user.selectOptions(screen.getByLabelText(tt('expenses:form.car')), SHARED.id);

    expect(otherBox()).toBeChecked();
    expect(driverField()).toHaveValue('');
  });

  it('falls back to the person adding it on a car nobody else drives, even when ticked', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ ...REPAIR, vehicleId: 'car-1' });

    await user.click(otherBox());
    await user.selectOptions(driverField(), 'member-2');
    await user.selectOptions(screen.getByLabelText(tt('expenses:form.car')), 'car-3');

    expect(otherBox()).not.toBeInTheDocument();
    expect(driverField()).not.toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ driverMemberId: 'member-1' });
  });

  it("brings an edited entry's driver back when its own car is chosen again", async () => {
    const user = userEvent.setup();
    await renderForm(
      { ...REPAIR, vehicleId: 'car-1', driverMemberId: 'member-3' },
      { expenseId: 'expense-1' },
    );
    const car = screen.getByLabelText(tt('expenses:form.car'));

    await user.selectOptions(car, 'car-3');
    await user.selectOptions(car, 'car-1');

    expect(otherBox()).toBeChecked();
    expect(driverField()).toHaveValue('member-3');
  });

  it("keeps an edited entry's driver who no longer drives the car while the car stays", async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm(
      { ...REPAIR, vehicleId: 'car-1', driverMemberId: 'member-3' },
      { expenseId: 'expense-1' },
    );

    expect(otherBox()).toBeChecked();
    expect(driverField()).toHaveValue('member-3');
    await save(user);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ driverMemberId: 'member-3' });
  });
});

describe('ExpenseForm location', () => {
  const REPAIR = { vehicleId: 'car-1', categoryKey: 'repair', amount: '3500' };
  const POINT = { latitude: 10.12345, longitude: 20.54321 };
  const save = (user) =>
    user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

  it('saves no location by default', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm(REPAIR);

    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ latitude: null, longitude: null });
  });

  it('saves the phone location when asked', async () => {
    const user = userEvent.setup();
    getCurrentPoint.mockResolvedValue(POINT);
    const { onSubmit } = await renderForm(REPAIR);

    await user.click(screen.getByRole('button', { name: tt('expenses:location.useMine') }));
    await screen.findByText(tt('expenses:location.added'));
    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject(POINT);
  });

  it('drops a saved location when removed', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ ...REPAIR, location: POINT });

    await user.click(screen.getByRole('button', { name: tt('expenses:location.remove') }));
    await save(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ latitude: null, longitude: null });
  });
});

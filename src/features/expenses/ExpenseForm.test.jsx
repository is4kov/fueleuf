import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchOdometerNeighbors } from '../../lib/expenses/expenseApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import ExpenseForm from './ExpenseForm.jsx';
import { EMPTY_EXPENSE_VALUES } from './expenseSchema.js';
import { SIGN } from '../../test/money.js';

vi.mock('../../lib/expenses/expenseApi.js', () => ({ fetchOdometerNeighbors: vi.fn() }));

const FUEL_TYPES = [
  { key: 'petrol', unit: 'l' },
  { key: 'lpg', unit: 'l' },
  { key: 'electric', unit: 'kwh' },
];
const GREY = { id: 'car-1', name: 'Сіра', isArchived: false, fuelTypes: ['petrol', 'lpg'] };
const VOLT = { id: 'car-2', name: 'Струм', isArchived: false, fuelTypes: ['electric'] };
const NEW_CAR = {
  id: 'car-3',
  name: 'Нова',
  isArchived: false,
  initialOdometerKm: 80_000,
  fuelTypes: ['petrol'],
};
const DRIVERS = [
  { value: 'member-1', label: 'Водій Один' },
  { value: 'member-2', label: 'Водій Два' },
];
const PREVIOUS = { expenseDate: '2026-12-01', odometerKm: 120_000 };

/** Renders the form with a submit spy and the given starting values. */
async function renderForm(values = {}) {
  const onSubmit = vi.fn();
  const result = renderWithProviders({
    ui: (
      <ExpenseForm
        familyId="family-1"
        vehicles={[GREY, VOLT, NEW_CAR]}
        categories={['fuel', 'repair', 'other']}
        fuelTypes={FUEL_TYPES}
        drivers={DRIVERS}
        defaultValues={{
          ...EMPTY_EXPENSE_VALUES,
          expenseDate: '2026-12-05',
          driverMemberId: 'member-1',
          ...values,
        }}
        submitLabel="Зберегти витрату"
        pendingLabel="Зберігаємо…"
        isPending={false}
        onSubmit={onSubmit}
      />
    ),
  });
  await screen.findByLabelText('Авто');
  return { ...result, onSubmit };
}

/** Space-insensitive matcher: Intl puts no-break spaces into numbers. */
const text = (value) => new RegExp(value.replace(/ /g, '\\s'));

beforeEach(() => {
  fetchOdometerNeighbors.mockResolvedValue({ previous: PREVIOUS, next: null });
});

describe('ExpenseForm', () => {
  it('saves an LPG fill-up of a bi-fuel car and shows the price really paid', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1' });

    await user.selectOptions(screen.getByLabelText('Категорія'), 'fuel');
    await user.click(screen.getByRole('radio', { name: 'Газ (LPG)' }));
    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '2000,50');
    await user.type(screen.getByLabelText('Кількість, л'), '45,5');
    expect(screen.getByText(text(`Ви заплатили 43,97 ${SIGN} за л.`))).toHaveAttribute(
      'role',
      'status',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Повний бак' }));
    await user.type(screen.getByLabelText('Пробіг, км'), '120 500');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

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
    });
    expect(fetchOdometerNeighbors).toHaveBeenCalledWith('car-1', '2026-12-05', undefined);
  });

  it('saves a fill-up paid fully with bonuses, with the price per liter from the bonuses', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'fuel' });

    expect(screen.queryByLabelText(`Оплачено бонусами, ${SIGN}`)).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Бензин' }));
    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '0');
    await user.click(
      screen.getByRole('checkbox', { name: 'Частково або повністю оплачено бонусами' }),
    );
    expect(screen.getByLabelText(`Сплачено грошима, ${SIGN}`)).toHaveAccessibleDescription(
      'Скільки сплатили грошима, без бонусів. Може бути 0.',
    );
    await user.type(screen.getByLabelText(`Оплачено бонусами, ${SIGN}`), '1000');
    await user.type(screen.getByLabelText('Кількість, л'), '20');
    expect(screen.getByText(text(`Ви заплатили 50,00 ${SIGN} за л.`))).toBeInTheDocument();
    await user.type(screen.getByLabelText('Пробіг, км'), '120 500');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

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

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '0');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));
    expect(
      await screen.findByText(
        'Введіть сплачену суму. Якщо все оплатили бонусами, позначте «Частково або повністю оплачено бонусами». Якщо це було безкоштовно, позначте «Безкоштовно».',
      ),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('checkbox', { name: 'Частково або повністю оплачено бонусами' }),
    );
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));
    expect(
      await screen.findByText('Введіть, скільки оплатили бонусами, або зніміть позначку.'),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves a free entry without an amount, and brings the amount back when unticked', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '500');
    await user.click(screen.getByRole('checkbox', { name: 'Безкоштовно' }));
    expect(screen.queryByLabelText(`Сплачено всього, ${SIGN}`)).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Безкоштовно' })).toHaveAccessibleDescription(
      'Наприклад, гарантійне обслуговування.',
    );
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      amountMinor: 0,
      bonusMinor: null,
      isFree: true,
    });

    await user.click(screen.getByRole('checkbox', { name: 'Безкоштовно' }));
    expect(screen.getByLabelText(`Сплачено всього, ${SIGN}`)).toHaveValue('');
  });

  it('hides the bonuses and pump price on a free fill-up, and clears them', async () => {
    const user = userEvent.setup();
    await renderForm({ vehicleId: 'car-1', categoryKey: 'fuel' });
    const bonusBox = () =>
      screen.getByRole('checkbox', { name: 'Частково або повністю оплачено бонусами' });

    await user.click(bonusBox());
    await user.type(screen.getByLabelText(`Оплачено бонусами, ${SIGN}`), '300');
    await user.type(screen.getByLabelText(/Ціна на колонці/), '52');
    await user.click(screen.getByRole('checkbox', { name: 'Безкоштовно' }));

    expect(screen.queryByRole('checkbox', { name: /бонусами/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Ціна на колонці/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Безкоштовно' }));
    expect(bonusBox()).not.toBeChecked();
    expect(screen.queryByLabelText(`Оплачено бонусами, ${SIGN}`)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Ціна на колонці/)).toHaveValue('');
  });

  it('offers bonuses only for fuel', async () => {
    await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    expect(screen.queryByRole('checkbox', { name: /бонусами/ })).not.toBeInTheDocument();
  });

  it('marks every missing required field and passes axe', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ categoryKey: 'fuel' });

    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    expect(await screen.findByText('Оберіть авто.')).toBeInTheDocument();
    expect(screen.getByLabelText('Авто')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/Сплачено всього/)).toHaveAccessibleDescription(
      /Введіть сплачену суму\.$/,
    );
    expect(screen.getByText('Спершу оберіть авто.')).toBeInTheDocument();
    expect(screen.getByText('Введіть, скільки пального купили.')).toBeInTheDocument();
    expect(screen.getByText('Введіть пробіг.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('asks for a car before offering fuels', async () => {
    await renderForm({ categoryKey: 'fuel' });

    expect(screen.getByText('Спершу оберіть авто.')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it("compares the car's first entry with its starting odometer", async () => {
    fetchOdometerNeighbors.mockResolvedValue({ previous: null, next: null });
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-3', categoryKey: 'repair' });

    expect(screen.getByText(/Початковий пробіг авто: 80\s000\sкм/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.type(screen.getByLabelText(/Пробіг/), '79 000');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));
    expect(
      await screen.findByText(
        text('Пробіг не може бути меншим за 80 000 км, початковий пробіг авто.'),
      ),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/Пробіг/));
    await user.type(screen.getByLabelText(/Пробіг/), '95 000');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));
    expect(
      await screen.findByText(text('Це на 15 000 км більше за початковий пробіг авто.')),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('picks the only fuel of a car and uses its unit', async () => {
    await renderForm({ vehicleId: 'car-2', categoryKey: 'fuel' });

    expect(await screen.findByRole('radio', { name: 'Електрика' })).toBeChecked();
    expect(screen.getByLabelText('Кількість, кВт·год')).toBeInTheDocument();
  });

  it('keeps fuel fields away from other categories and the odometer optional', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    expect(screen.queryByLabelText(/Кількість/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '3500');
    await user.type(screen.getByLabelText("Що зроблено (необов'язково)"), 'Колодки');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      categoryKey: 'repair',
      amountMinor: 350_000,
      odometerKm: null,
      fuelType: null,
      description: 'Колодки',
    });
  });

  it('shows the previous reading and blocks a lower one', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    expect(await screen.findByText(/Попередній запис: 120\s000\sкм/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.type(screen.getByLabelText(/Пробіг/), '119 000');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    expect(
      await screen.findByText(text('Пробіг не може бути меншим за 120 000 км')),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Пробіг/)).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks instead of blocking when the new reading is approximate, and saves the mark', async () => {
    const user = userEvent.setup();
    const { container, onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.type(screen.getByLabelText(/Пробіг/), '119 000');
    await user.click(screen.getByRole('checkbox', { name: 'Приблизно (пробіг)' }));
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    const question = await screen.findByText(
      /^Пробіг менший за 120\s000\sкм \(запис від .+\), але одне зі значень приблизне\. Зберегти так\?$/,
    );
    expect(question).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Так, зберегти' }));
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

    expect(await screen.findByText(/Попередній запис: ≈ 120\s000\sкм/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Приблизно (пробіг)' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Пробіг/), '1');
    expect(screen.getByRole('checkbox', { name: 'Приблизно (пробіг)' })).toBeInTheDocument();
  });

  it('asks instead of blocking when the later entry is approximate', async () => {
    fetchOdometerNeighbors.mockResolvedValue({
      previous: null,
      next: { expenseDate: '2026-12-10', odometerKm: 121_000, isApprox: true },
    });
    const user = userEvent.setup();
    await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.type(screen.getByLabelText(/Пробіг/), '121 001');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    expect(
      await screen.findByText(/^Пробіг більший за ≈ 121\s000\sкм .*приблизне/),
    ).toBeInTheDocument();
  });

  it('marks the price per liter as approximate when the liters are', async () => {
    const user = userEvent.setup();
    await renderForm({ vehicleId: 'car-1', categoryKey: 'fuel' });

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '2000');
    await user.type(screen.getByLabelText('Кількість, л'), '40');
    await user.click(screen.getByRole('checkbox', { name: 'Приблизно (кількість)' }));

    expect(screen.getByText(text(`Ви заплатили ≈ 50,00 ${SIGN} за л.`))).toBeInTheDocument();
  });

  it('blocks a reading higher than a later entry', async () => {
    fetchOdometerNeighbors.mockResolvedValue({
      previous: null,
      next: { expenseDate: '2026-12-10', odometerKm: 121_000 },
    });
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.type(screen.getByLabelText(/Пробіг/), '121 001');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    expect(
      await screen.findByText(text('Пробіг не може бути більшим за 121 000 км')),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks before saving a jump over 2,000 km, and saves when confirmed', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.type(screen.getByLabelText(/Пробіг/), '122 340');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));

    const question = await screen.findByText(text('Це 2 340 км від попереднього запису'));
    expect(question).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Так, зберегти' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ odometerKm: 122_340 });
  });

  it('goes back to the odometer when the jump is a mistake', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm({ vehicleId: 'car-1', categoryKey: 'repair' });

    await user.type(screen.getByLabelText(`Сплачено всього, ${SIGN}`), '100');
    await user.type(screen.getByLabelText(/Пробіг/), '122 340');
    await user.click(screen.getByRole('button', { name: 'Зберегти витрату' }));
    await user.click(await screen.findByRole('button', { name: 'Ні, виправлю' }));

    expect(screen.getByLabelText(/Пробіг/)).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Зберегти витрату' })).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import CarForm from './CarForm.jsx';

const FUEL_TYPES = [
  { key: 'petrol', unit: 'l' },
  { key: 'diesel', unit: 'l' },
  { key: 'lpg', unit: 'l' },
  { key: 'cng', unit: 'm3' },
  { key: 'electric', unit: 'kwh' },
];

/** Renders the form with a submit spy. */
async function renderForm(props = {}) {
  const onSubmit = vi.fn();
  const result = renderWithProviders({
    ui: (
      <CarForm
        fuelTypes={FUEL_TYPES}
        submitLabel="Додати авто"
        pendingLabel="Додаємо…"
        isPending={false}
        onSubmit={onSubmit}
        {...props}
      />
    ),
  });
  await screen.findByLabelText('Назва');
  return { ...result, onSubmit };
}

describe('CarForm', () => {
  it('submits a bi-fuel petrol + LPG car', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm();

    await user.type(screen.getByLabelText('Назва'), 'Сіра');
    await user.click(screen.getByRole('checkbox', { name: 'Бензин' }));
    await user.click(screen.getByRole('checkbox', { name: 'Газ (LPG)' }));
    await user.type(screen.getByLabelText("Рік випуску (необов'язково)"), '2015');
    await user.type(screen.getByLabelText("Номер (необов'язково)"), 'aa0000aa');
    await user.type(screen.getByLabelText(/Початковий пробіг/), '120 000');
    await user.click(screen.getByRole('button', { name: 'Додати авто' }));

    expect(onSubmit).toHaveBeenCalledWith(
      {
        name: 'Сіра',
        make: '',
        model: '',
        year: 2015,
        plate: 'AA0000AA',
        initialOdometerKm: 120000,
        fuelTypes: ['petrol', 'lpg'],
      },
      expect.anything(),
    );
  });

  it('asks for a name and a fuel, and marks the fields', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm();

    await user.click(screen.getByRole('button', { name: 'Додати авто' }));

    expect(await screen.findByText('Введіть назву.')).toBeInTheDocument();
    expect(screen.getByLabelText('Назва')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('group', { name: 'Пальне' })).toHaveAccessibleDescription(
      /Позначте хоча б один вид пального\.$/,
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a wrong year and odometer', async () => {
    const user = userEvent.setup();
    await renderForm();

    await user.type(screen.getByLabelText("Рік випуску (необов'язково)"), '1800');
    await user.type(screen.getByLabelText(/Початковий пробіг/), '12,5');
    await user.click(screen.getByRole('button', { name: 'Додати авто' }));

    expect(await screen.findByText(/Рік має бути від 1900/)).toBeInTheDocument();
    expect(screen.getByText(/Введіть ціле число кілометрів/)).toBeInTheDocument();
  });

  it('starts from an existing car', async () => {
    await renderForm({
      defaultValues: {
        name: 'Сіра',
        make: '',
        model: '',
        year: '',
        plate: '',
        initialOdometerKm: '500',
        fuelTypes: ['diesel'],
      },
    });

    expect(screen.getByLabelText('Назва')).toHaveValue('Сіра');
    expect(screen.getByRole('checkbox', { name: 'Дизель' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Бензин' })).not.toBeChecked();
  });

  it('shows the server error and the saving state', async () => {
    await renderForm({ isPending: true, error: 'Не вдалося зберегти.' });

    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося зберегти.');
    expect(screen.getByRole('button', { name: 'Додаємо…' })).toBeDisabled();
  });

  it('has no accessibility violations', async () => {
    const user = userEvent.setup();
    const { container } = await renderForm();
    await user.click(screen.getByRole('button', { name: 'Додати авто' }));
    await screen.findByText('Введіть назву.');

    expect(await getA11yViolations(container)).toEqual([]);
  });
});
